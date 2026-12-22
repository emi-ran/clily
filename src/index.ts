#!/usr/bin/env node

import { createRequire } from "node:module";
import { Command } from "commander";
import {
  addSafetyPattern,
  configExists,
  inspectConfigDoctor,
  loadConfig,
  removeSafetyPattern,
  requireConfig,
  updateConfigValue
} from "./config/store.js";
import { getConfigPath } from "./config/paths.js";
import { detectOsLabel, detectShell } from "./lib/detect.js";
import { formatConfig, formatConfigDoctor, formatSafetyList } from "./lib/format.js";
import { loadHistoryContext, saveCommandHistory } from "./lib/history.js";
import { generateCommand } from "./lib/provider.js";
import {
  chooseCommandAction,
  copyCommandToClipboard,
  printCommandPreview,
  runCommand
} from "./lib/runner.js";
import { evaluateSafety } from "./lib/safety.js";
import { loadScreenContextAsync } from "./lib/screen.js";
import { loadConversation, loadSessionRecord, saveConversationOutput, saveConversationTurn, saveLastExecution } from "./lib/session.js";
import { formatAnswer, formatNotice, startSpinner } from "./lib/ui.js";
import { maybePrintUpdateNotification, refreshUpdateStateInBackground } from "./lib/update.js";
import { getLanguage, getLocale, setLanguage, translate } from "./lib/i18n.js";
import { runSettings, tryHandleLocalClilyRequest } from "./settings.js";
import { runSetup } from "./setup.js";
import type { ClilyConfig } from "./types.js";

let initialLang: "en" | "tr" = "en";
try {
  if (await configExists()) {
    const config = await loadConfig();
    initialLang = config.lang || "en";
  }
} catch {
  initialLang = "en";
}
setLanguage(initialLang);
const t = getLocale();

const { version } = createRequire(import.meta.url)("../package.json") as { version: string };
const program = new Command();
const configCommand = program.command("config");
const safetyCommand = program.command("safety");

program
  .name("clily")
  .version(version, "-v, --version", t.cli.versionOption)
  .description(t.cli.description)
  .addHelpText("after", t.cli.helpAfter)
  .showHelpAfterError();

program
  .command("setup")
  .description(t.cli.setupDescription)
  .action(async () => {
    await runSetup();
  });

program
  .command("settings")
  .description(t.cli.settingsDescription)
  .action(async () => {
    await runSettings();
  });

configCommand
  .description(t.cli.configDescription)
  .addHelpText("after", t.cli.configHelpAfter)
  .action(async () => {
    await runSettings();
  });

configCommand
  .command("doctor")
  .description(t.cli.doctorDescription)
  .action(async () => {
    console.log(formatConfigDoctor(await inspectConfigDoctor()));
  });

configCommand
  .command("show")
  .description(t.cli.showDescription)
  .action(async () => {
    console.log(formatConfig(await requireConfig()));
  });

configCommand
  .command("path")
  .description(t.cli.pathDescription)
  .action(() => {
    console.log(formatNotice("info", getConfigPath()));
  });

configCommand
  .command("set")
  .description(t.cli.setDescription)
  .argument("<path>", t.cli.configPathArgument)
  .argument("<value>", t.cli.configValueArgument)
  .addHelpText("after", t.cli.setHelpAfter)
  .action(async (path: string, value: string) => {
    const previousLanguage = getLanguage();
    const config = await updateConfigValue(path, value);
    if (config.lang !== previousLanguage) {
      setLanguage(config.lang);
      const newT = getLocale();
      console.log(formatNotice("success", translate(newT.cli.langRestored, { lang: config.lang })));
    } else {
      console.log(formatNotice("success", translate(t.cli.successUpdate, { path })));
    }
    console.log(formatConfig(config));
  });

safetyCommand
  .description(t.cli.safetyDescription)
  .addHelpText("after", t.cli.safetyHelpAfter);

addSafetyCommands(safetyCommand, "allow", "allowlist");
addSafetyCommands(safetyCommand, "warn", "warnlist");
addSafetyCommands(safetyCommand, "deny", "denylist");

program
  .argument("[request...]", t.cli.requestArgument)
  .option("--setup", t.cli.setupOption)
  .option("--show-config", t.cli.showConfigOption)
  .option("--run", t.cli.runOption)
  .action(async (requestParts: string[], options: { setup?: boolean; showConfig?: boolean; run?: boolean }) => {
    if (options.showConfig) {
      console.log(formatNotice("info", getConfigPath()));
      return;
    }

    if (options.setup || !(await configExists())) {
      await runSetup();
      return;
    }

    const request = requestParts.join(" ").trim();
    if (!request) {
      program.outputHelp();
      return;
    }

    if (await tryHandleLocalClilyRequest(request)) {
      return;
    }

    await handlePrompt(request, options.run ?? false);
  });

configureLocalizedHelp(program);

await maybePrintUpdateNotification();
refreshUpdateStateInBackground();

program.parseAsync(process.argv).catch((error: unknown) => {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (message.includes("sigint") || message.includes("force closed the prompt")) {
      process.exitCode = 130;
      return;
    }
  }

  console.error(formatNotice("error", error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
});

async function handlePrompt(request: string, forceRun: boolean): Promise<void> {
  const config = await loadConfig();
  const detectedShell = detectShell();
  config.shell = detectedShell === "unknown" ? config.shell : detectedShell;
  // Read before the spinner starts drawing on the screen, in parallel with local context loads.
  const [history, session, conversation, screen] = await Promise.all([
    loadHistoryContext(config),
    loadSessionRecord(config),
    loadConversation(config),
    loadScreenContextAsync(config)
  ]);
  const t = getLocale();

  const stopSpinner = startSpinner();
  let result = await generateCommand(config, {
    request,
    os: detectOsLabel(),
    shell: config.shell,
    history,
    session: session ?? undefined,
    conversation,
    screen,
    lang: config.lang || "en"
  }).finally(stopSpinner);

  if (!result.command && result.answer) {
    console.log(formatAnswer(result.answer, process.stdout.isTTY));
    await saveConversationTurn(config, request, result.answer);
    return;
  }

  // Saved before the confirmation so a cancelled suggestion can still be referred to.
  await saveConversationTurn(config, request, result.command ? `Suggested command: ${result.command}` : result.reason);

  const shell = config.shell;
  while (true) {
    const safety = evaluateSafety(config, result);
    printCommandPreview(result, safety);

    if (safety.blocked) {
      console.log(formatNotice("error", translate(t.safety.errorBlocked, { reason: safety.reason })));
      return;
    }

    const action = await chooseCommandAction({
      forceRun,
      shell,
      result,
      safety
    });

    if (action.type === "cancel") {
      console.log(formatNotice("warning", t.cli.cancelled));
      return;
    }

    if (action.type === "copy") {
      try {
        await copyCommandToClipboard(result.command);
        console.log(formatNotice("success", t.runner.copiedNotice));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.log(formatNotice("error", translate(t.runner.clipboardError, { error: message })));
        process.exitCode = 1;
      }
      return;
    }

    if (action.type === "edit") {
      result = {
        ...result,
        command: action.command,
        requiresConfirmation: true,
        riskLevel: "high",
        reason: t.runner.editedReason
      };
      continue;
    }

    break;
  }

  const execution = await runCommand(result.command, shell);
  await saveCommandHistory(config, result.command);
  await saveLastExecution(config, execution);
  await saveConversationOutput(config, execution);

  if (execution.exitCode !== 0) {
    process.exitCode = execution.exitCode;
  }
}

function addSafetyCommands(parent: Command, name: "allow" | "warn" | "deny", key: keyof ClilyConfig["safety"]): void {
  const t = getLocale();
  const safetyCommand = parent.command(name).description(translate(t.cli[`${name}Description` as keyof typeof t.cli] || "", { key }));

  safetyCommand
    .command("list")
    .description(translate(t.cli.listDescription, { key }))
    .action(async () => {
      const config = await requireConfig();
      console.log(formatSafetyList(key, config.safety[key]));
    });

  safetyCommand
    .command("add")
    .description(translate(t.cli.addDescription, { key }))
    .argument("<pattern>", t.cli.patternArgument)
    .action(async (pattern: string) => {
      const config = await addSafetyPattern(key, pattern);
      console.log(formatNotice("success", translate(t.cli.addedTo, { key, pattern })));
      console.log(formatSafetyList(key, config.safety[key]));
    });

  safetyCommand
    .command("remove")
    .description(translate(t.cli.removeDescription, { key }))
    .argument("<pattern>", t.cli.patternArgument)
    .action(async (pattern: string) => {
      const config = await removeSafetyPattern(key, pattern);
      console.log(formatNotice("success", translate(t.cli.removedFrom, { key, pattern })));
      console.log(formatSafetyList(key, config.safety[key]));
    });
}

function configureLocalizedHelp(command: Command): void {
  const headings: Record<string, string> = {
    "Usage:": t.cli.usageHeading,
    "Arguments:": t.cli.argumentsHeading,
    "Options:": t.cli.optionsHeading,
    "Commands:": t.cli.commandsHeading,
    "Global Options:": t.cli.globalOptionsHeading
  };

  command
    .helpOption("-h, --help", t.cli.helpOption)
    .configureHelp({
      styleTitle(title: string) {
        return headings[title] ?? title;
      }
    });

  for (const child of command.commands) {
    configureLocalizedHelp(child);
  }
}
