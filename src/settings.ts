import { confirm, input, select } from "@inquirer/prompts";
import pc from "picocolors";
import {
  addSafetyPattern,
  configExists,
  createConfig,
  removeSafetyPattern,
  requireConfig,
  saveConfig,
  updateConfigValue
} from "./config/store.js";
import { formatConfig, formatSafetyList } from "./lib/format.js";
import { getLocale, setLanguage, translate } from "./lib/i18n.js";
import { parseLocalClilyIntent } from "./lib/clily-intent.js";
import { formatNotice } from "./lib/ui.js";
import {
  formatModeName,
  formatProviderName,
  promptMode,
  promptProviderConfiguration,
  runSetup
} from "./setup.js";
import type { ClilyConfig, SafetyLists } from "./types.js";

type SettingsAction =
  | "language"
  | "provider-model"
  | "safety-mode"
  | "privacy-history"
  | "safety-rules"
  | "show-config"
  | "exit";

type SafetyListKey = keyof SafetyLists;

export async function runSettings(): Promise<ClilyConfig> {
  if (!(await configExists())) {
    return runSetup();
  }

  let config = await requireConfig();
  console.log("");
  console.log(pc.bold(pc.cyan(getLocale().settings.title)));

  while (true) {
    const t = getLocale();
    const action = await select<SettingsAction>({
      message: pc.bold(t.settings.menuPrompt),
      choices: [
        {
          name: t.settings.language,
          value: "language",
          description: translate(t.settings.currentValue, { value: config.lang === "tr" ? "Türkçe" : "English" })
        },
        {
          name: t.settings.providerModel,
          value: "provider-model",
          description: translate(t.settings.currentValue, {
            value: `${formatProviderName(config.provider.name)} / ${config.provider.model}`
          })
        },
        {
          name: t.settings.safetyMode,
          value: "safety-mode",
          description: translate(t.settings.currentValue, { value: formatModeName(config.mode) })
        },
        {
          name: t.settings.privacyHistory,
          value: "privacy-history",
          description: translate(t.settings.currentValue, {
            value: `${config.privacy.sendHistory ? t.settings.historyEnabled : t.settings.historyDisabled}, ${config.history.historyLimit}`
          })
        },
        { name: t.settings.safetyRules, value: "safety-rules" },
        { name: t.settings.showConfig, value: "show-config" },
        { name: t.settings.exit, value: "exit" }
      ],
      pageSize: 10
    });

    if (action === "exit") {
      return config;
    }

    if (action === "language") {
      const lang = await select<ClilyConfig["lang"] | "back">({
        message: t.settings.language,
        choices: [
          { name: "English", value: "en" },
          { name: "Türkçe", value: "tr" },
          { name: t.settings.back, value: "back" }
        ],
        default: config.lang
      });
      if (lang === "back") {
        continue;
      }

      config = await updateConfigValue("lang", lang);
      setLanguage(lang);
      console.log(formatNotice("success", getLocale().settings.saved));
      continue;
    }

    if (action === "provider-model") {
      const provider = await promptProviderConfiguration(config, t.settings.back);
      if (!provider) {
        continue;
      }

      config = createConfig({
        ...config,
        provider,
        providers: {
          ...config.providers,
          [provider.name]: {
            model: provider.model,
            baseUrl: provider.baseUrl
          }
        }
      });
      await saveConfig(config);
      console.log(formatNotice("success", getLocale().settings.saved));
      continue;
    }

    if (action === "safety-mode") {
      const mode = await promptMode(config.mode, t.settings.back);
      if (!mode) {
        continue;
      }

      config = await updateConfigValue("mode", mode);
      console.log(formatNotice("success", getLocale().settings.saved));
      continue;
    }

    if (action === "privacy-history") {
      config = await runPrivacySettings(config);
      continue;
    }

    if (action === "safety-rules") {
      config = await runSafetyRuleSettings(config);
      continue;
    }

    console.log(formatConfig(config));
  }
}

async function runPrivacySettings(config: ClilyConfig): Promise<ClilyConfig> {
  while (true) {
    const t = getLocale();
    const keys = t.format.configKeys;
    const action = await select<"mask-secrets" | "send-history" | "read-screen" | "history-limit" | "back">({
      message: t.settings.privacyHistory,
      choices: [
        {
          name: keys.maskSecrets,
          value: "mask-secrets",
          description: translate(t.settings.currentValue, { value: String(config.privacy.maskSecrets) })
        },
        {
          name: keys.sendHistory,
          value: "send-history",
          description: translate(t.settings.currentValue, { value: String(config.privacy.sendHistory) })
        },
        {
          name: keys.readScreen,
          value: "read-screen",
          description: translate(t.settings.currentValue, { value: String(config.privacy.readScreen) })
        },
        {
          name: keys.historyLimit,
          value: "history-limit",
          description: translate(t.settings.currentValue, { value: config.history.historyLimit })
        },
        { name: t.settings.back, value: "back" }
      ]
    });

    if (action === "back") {
      return config;
    }

    if (action === "history-limit") {
      const value = await input({
        message: t.settings.historyLimitPrompt,
        validate(inputValue: string) {
          if (!inputValue.trim()) {
            return true;
          }

          const parsed = Number.parseInt(inputValue, 10);
          return Number.isInteger(parsed) && parsed >= 0 ? true : t.setup.historyLimitValidate;
        }
      });
      if (!value.trim()) {
        continue;
      }

      config = await updateConfigValue("history.historyLimit", value);
      console.log(formatNotice("success", t.settings.saved));
      continue;
    }

    const key = ({ "mask-secrets": "maskSecrets", "send-history": "sendHistory", "read-screen": "readScreen" } as const)[action];
    const value = await select<boolean | "back">({
      message: keys[key],
      choices: [
        { name: t.choices[key].true, value: true },
        { name: t.choices[key].false, value: false },
        { name: t.settings.back, value: "back" }
      ],
      default: config.privacy[key]
    });
    if (value === "back") {
      continue;
    }

    const path = `privacy.${key}`;
    config = await updateConfigValue(path, String(value));
    console.log(formatNotice("success", t.settings.saved));
  }
}

export async function tryHandleLocalClilyRequest(request: string): Promise<boolean> {
  const intent = parseLocalClilyIntent(request);
  if (!intent) {
    return false;
  }

  if (intent.kind === "open-settings") {
    await runSettings();
    return true;
  }

  const t = getLocale();
  const value = intent.kind === "set-language"
    ? (intent.value === "tr" ? "Türkçe" : "English")
    : formatModeName(intent.value);
  const message = intent.kind === "set-language"
    ? translate(t.settings.languageConfirm, { value })
    : translate(t.settings.modeConfirm, { value });
  const accepted = await confirm({
    message,
    default: true
  });

  if (!accepted) {
    console.log(formatNotice("warning", t.cli.cancelled));
    return true;
  }

  if (intent.kind === "set-language") {
    await updateConfigValue("lang", intent.value);
    setLanguage(intent.value);
  } else {
    await updateConfigValue("mode", intent.value);
  }

  console.log(formatNotice("success", getLocale().settings.saved));
  return true;
}

async function runSafetyRuleSettings(config: ClilyConfig): Promise<ClilyConfig> {
  while (true) {
    const t = getLocale();
    const kind = await select<SafetyListKey | "back">({
      message: t.settings.ruleListPrompt,
      choices: [
        { name: t.format.configKeys.allowlist, value: "allowlist" },
        { name: t.format.configKeys.warnlist, value: "warnlist" },
        { name: t.format.configKeys.denylist, value: "denylist" },
        { name: t.settings.back, value: "back" }
      ]
    });

    if (kind === "back") {
      return config;
    }

    const action = await select<"list" | "add" | "remove" | "back">({
      message: t.settings.ruleActionPrompt,
      choices: [
        { name: t.settings.listRules, value: "list" },
        { name: t.settings.addRule, value: "add" },
        { name: t.settings.removeRule, value: "remove" },
        { name: t.settings.back, value: "back" }
      ]
    });

    if (action === "back") {
      continue;
    }

    if (action === "list") {
      console.log(formatSafetyList(kind, config.safety[kind]));
      continue;
    }

    if (action === "add") {
      const pattern = await input({
        message: t.settings.patternPrompt,
        validate(value: string) {
          return value.trim().length > 0;
        }
      });
      config = await addSafetyPattern(kind, pattern.trim());
      console.log(formatNotice("success", t.settings.saved));
      continue;
    }

    if (config.safety[kind].length === 0) {
      console.log(formatNotice("info", t.settings.noRules));
      continue;
    }

    const pattern = await select<string>({
      message: t.settings.selectRule,
      choices: config.safety[kind].map((entry) => ({
        name: entry,
        value: entry
      })),
      pageSize: 12
    });
    config = await removeSafetyPattern(kind, pattern);
    console.log(formatNotice("success", t.settings.saved));
  }
}
