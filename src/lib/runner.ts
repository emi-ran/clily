import { input, select } from "@inquirer/prompts";
import { spawn, spawnSync } from "node:child_process";
import pc from "picocolors";
import { getLocale, translate } from "./i18n.js";
import type { CommandExecutionRecord, GenerateCommandResult, SafetyEvaluation, ShellName } from "../types.js";
import { formatIndentedBlock, formatKeyValue, formatPanel, formatWrappedValue } from "./ui.js";

export type CommandAction =
  | { type: "run" }
  | { type: "edit"; command: string }
  | { type: "copy" }
  | { type: "cancel" };

export function printCommandPreview(result: GenerateCommandResult, safety: SafetyEvaluation): void {
  const t = getLocale();
  const lines = [
    pc.dim(t.runner.commandLabel),
    ...formatIndentedBlock(result.command).map((line) => pc.bold(line)),
    "",
    formatKeyValue(t.runner.shellLabel, pc.white(result.shell)),
    formatKeyValue(t.runner.riskLabel, formatRiskLevel(result.riskLevel)),
    formatKeyValue(t.runner.safetyLabel, formatSafetyMatch(safety.match)),
    ...formatWrappedValue(t.runner.whyLabel, result.reason)
  ];

  if (result.warnings.length > 0) {
    lines.push(...formatWrappedValue(t.runner.notesLabel, result.warnings.join(" | "), pc.yellow));
  }

  console.log("");
  console.log(formatPanel(t.runner.previewTitle, lines));
}

export async function chooseCommandAction(options: {
  forceRun: boolean;
  shell: ShellName;
  result: GenerateCommandResult;
  safety: SafetyEvaluation;
}): Promise<CommandAction> {
  const { forceRun, result, safety } = options;
  const t = getLocale();

  if (safety.blocked) {
    return { type: "cancel" };
  }

  if (canSkipConfirmationWithForceRun(forceRun, result, safety)) {
    return { type: "run" };
  }

  const promptMessage = translate(t.runner.runPrompt, { shell: options.shell });
  const action = await select<CommandAction["type"]>({
    message: pc.bold(promptMessage),
    choices: [
      { name: pc.green(t.runner.runOption), value: "run" },
      { name: t.runner.editOption, value: "edit" },
      { name: t.runner.copyOption, value: "copy" },
      { name: pc.red(t.runner.cancelOption), value: "cancel" }
    ],
    default: safety.shouldConfirm || result.riskLevel !== "low" ? "cancel" : "run"
  });

  if (action !== "edit") {
    return { type: action };
  }

  const command = await input({
    message: t.runner.editPrompt,
    default: result.command,
    validate(value: string) {
      return value.trim().length > 0;
    }
  });

  return {
    type: "edit",
    command: command.trim()
  };
}

export function canSkipConfirmationWithForceRun(
  forceRun: boolean,
  result: GenerateCommandResult,
  safety: SafetyEvaluation
): boolean {
  if (!forceRun || safety.blocked) {
    return false;
  }

  if (safety.shouldConfirm || safety.match === "warnlist" || safety.match === "denylist") {
    return false;
  }

  return result.riskLevel === "low";
}

function formatRiskLevel(riskLevel: GenerateCommandResult["riskLevel"]): string {
  switch (riskLevel) {
    case "low":
      return pc.green("low");
    case "medium":
      return pc.yellow("medium");
    case "high":
      return pc.red("high");
  }
}

function formatSafetyMatch(match: SafetyEvaluation["match"]): string {
  switch (match) {
    case "allowlist":
      return pc.green("allowlist");
    case "warnlist":
      return pc.yellow("warnlist");
    case "denylist":
      return pc.red("denylist");
    case "none":
      return pc.dim("none");
  }
}

export async function runCommand(command: string, shell: ShellName): Promise<CommandExecutionRecord> {
  let file = "";
  let args: string[] = [];
  let windowsVerbatimArguments = false;

  const actualShell = shell === "powershell" || shell === "cmd" || shell === "bash" || shell === "zsh"
    ? shell
    : (process.platform === "win32" ? "powershell" : "bash");

  if (actualShell === "powershell") {
    file = "powershell.exe";
    const fullCommand = `$ProgressPreference = 'SilentlyContinue'; [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; $OutputEncoding = [System.Text.Encoding]::UTF8; ${command}`;
    const base64Command = Buffer.from(fullCommand, "utf16le").toString("base64");
    args = ["-NoLogo", "-NoProfile", "-NonInteractive", "-OutputFormat", "Text", "-EncodedCommand", base64Command];
  } else if (actualShell === "cmd") {
    file = "cmd.exe";
    // cmd keeps the old code page for the line that runs chcp, so switch it first.
    spawnSync(file, ["/d", "/c", "chcp 65001 >nul"], { stdio: "inherit" });
    // cmd does not understand Node's \" escaping, so pass the command as written.
    args = ["/d", "/s", "/c", `"${command}"`];
    windowsVerbatimArguments = true;
  } else {
    file = actualShell;
    args = ["-lc", command];
  }

  const child = spawn(file, args, {
    stdio: ["inherit", "pipe", "pipe"],
    windowsVerbatimArguments
  });
  // Keeps multi-byte characters intact when they are split between chunks.
  child.stdout?.setEncoding("utf8");
  child.stderr?.setEncoding("utf8");

  let stdout = "";
  let stderr = "";

  child.stdout?.on("data", (chunk: Buffer | string) => {
    const text = chunk.toString();
    stdout += text;
    process.stdout.write(text);
  });

  child.stderr?.on("data", (chunk: Buffer | string) => {
    const text = chunk.toString();
    stderr += text;
    process.stderr.write(text);
  });

  return await new Promise<CommandExecutionRecord>((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", (code) => resolve({
      command,
      shell,
      exitCode: code ?? 1,
      stdout,
      stderr,
      executedAt: new Date().toISOString()
    }));
  });
}

export async function copyCommandToClipboard(command: string): Promise<void> {
  if (process.platform === "win32") {
    const encodedValue = Buffer.from(command, "utf8").toString("base64");
    const script = [
      `$value = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${encodedValue}'))`,
      "Set-Clipboard -Value $value"
    ].join("; ");
    const encodedScript = Buffer.from(script, "utf16le").toString("base64");
    await runClipboardProcess("powershell.exe", [
      "-NoLogo",
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      encodedScript
    ]);
    return;
  }

  if (process.platform === "darwin") {
    await runClipboardProcess("pbcopy", [], command);
    return;
  }

  const candidates = [
    { file: "wl-copy", args: [] },
    { file: "xclip", args: ["-selection", "clipboard"] },
    { file: "xsel", args: ["--clipboard", "--input"] }
  ];
  let lastError: unknown;

  for (const candidate of candidates) {
    try {
      await runClipboardProcess(candidate.file, candidate.args, command);
      return;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("No supported clipboard tool was found.");
}

async function runClipboardProcess(file: string, args: string[], inputValue?: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(file, args, {
      stdio: ["pipe", "ignore", "pipe"]
    });
    let stderr = "";

    child.stderr?.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(stderr.trim() || `${file} exited with code ${code ?? 1}.`));
    });

    if (inputValue !== undefined) {
      child.stdin?.end(inputValue);
    } else {
      child.stdin?.end();
    }
  });
}
