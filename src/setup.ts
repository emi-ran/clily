import { input, password, select } from "@inquirer/prompts";
import pc from "picocolors";
import { getProviderApiKey } from "./config/secrets.js";
import { configExists, createConfig, loadConfig, saveConfig } from "./config/store.js";
import { normalizeBaseUrl } from "./lib/base-url.js";
import { detectShell } from "./lib/detect.js";
import { isProviderAuthenticationError } from "./lib/provider-error.js";
import { listProviderModels } from "./lib/provider.js";
import { formatKeyValue, formatNotice, formatPanel, formatWrappedValue } from "./lib/ui.js";
import { getLanguage, getLocale, setLanguage, translate } from "./lib/i18n.js";
import type {
  ClilyConfig,
  HistoryConfig,
  PrivacyConfig,
  ProviderConfig,
  ProviderModelInfo,
  ProviderName,
  SafetyMode
} from "./types.js";

function isPromptCancelled(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return message.includes("sigint") || message.includes("force closed the prompt");
}

function describeMode(mode: SafetyMode): string {
  const t = getLocale();
  return t.choices.mode[mode];
}

function formatModelChoice(model: ProviderModelInfo): { name: string; value: string; description?: string } {
  const supportedActions = model.supportedActions?.join(", ");
  const descriptionParts = [model.description, supportedActions].filter(Boolean);

  return {
    name: model.displayName ? `${model.displayName} (${model.name})` : model.name,
    value: model.name,
    description: descriptionParts.length > 0 ? descriptionParts.join(" | ") : undefined
  };
}

function sortModels(models: ProviderModelInfo[]): ProviderModelInfo[] {
  return [...models].sort((left, right) => {
    const leftName = left.displayName ?? left.name;
    const rightName = right.displayName ?? right.name;
    return leftName.localeCompare(rightName);
  });
}

export function formatProviderName(provider: ProviderName): string {
  switch (provider) {
    case "gemini":
      return "Gemini";
    case "groq":
      return "Groq";
    case "openai":
      return "OpenAI";
    case "openrouter":
      return "OpenRouter";
    case "custom":
      return getLanguage() === "en" ? "OpenAI compatible" : "OpenAI uyumlu";
  }
}

export function formatModeName(mode: SafetyMode): string {
  const isEnglish = getLanguage() === "en";
  switch (mode) {
    case "safe":
      return isEnglish ? "Safe" : "Güvenli";
    case "balanced":
      return isEnglish ? "Balanced" : "Dengeli";
    case "auto":
      return isEnglish ? "Auto" : "Otomatik";
    case "expert":
      return isEnglish ? "Expert" : "Uzman";
  }
}

function maskApiKeyPreview(apiKey: string): string {
  if (apiKey.length <= 8) {
    return "*".repeat(Math.max(apiKey.length, 4));
  }

  return `${apiKey.slice(0, 3)}${"*".repeat(6)}${apiKey.slice(-4)}`;
}

async function selectBoolean(options: {
  message: string;
  defaultValue: boolean;
  trueLabel: string;
  falseLabel: string;
}): Promise<boolean> {
  return select<boolean>({
    message: options.message,
    choices: [
      { name: options.trueLabel, value: true },
      { name: options.falseLabel, value: false }
    ],
    default: options.defaultValue
  });
}

async function promptOptionalApiKey(options: {
  message: string;
  savedApiKey: string;
}): Promise<string> {
  const placeholder = maskApiKeyPreview(options.savedApiKey);

  const value = await input({
    message: options.message,
    default: "",
    transformer(currentValue: string) {
      return currentValue.length === 0 ? pc.dim(placeholder) : currentValue;
    }
  });

  return value.trim() || options.savedApiKey;
}

function promptModelName(currentModel: string): Promise<string> {
  const t = getLocale();
  return input({
    message: t.setup.modelManualPrompt,
    default: currentModel || undefined,
    validate(value: string) {
      return value.trim().length > 0 ? true : t.setup.modelRequired;
    }
  }).then((value) => value.trim());
}

async function selectProviderModel(provider: ProviderName, apiKey: string, currentModel: string, baseUrl?: string): Promise<string> {
  const t = getLocale();
  const models = sortModels(await listProviderModels(provider, apiKey, baseUrl));
  if (models.length === 0) {
    return promptModelName(currentModel);
  }

  return select<string>({
    message: translate(t.setup.modelPrompt, { provider: formatProviderName(provider) }),
    choices: models.map(formatModelChoice),
    default: currentModel || undefined,
    pageSize: 12
  });
}

async function chooseProviderModel(options: {
  provider: ProviderName;
  apiKey: string;
  apiKeyLabel: string;
  currentModel: string;
  modelLabel: string;
  baseUrl?: string;
}): Promise<{ apiKey: string; model: string }> {
  let apiKey = options.apiKey;
  const t = getLocale();

  while (true) {
    try {
      return {
        apiKey,
        model: await selectProviderModel(options.provider, apiKey, options.currentModel, options.baseUrl)
      };
    } catch (error) {
      if (isPromptCancelled(error)) {
        throw error;
      }

      if (isProviderAuthenticationError(error)) {
        console.log(formatNotice("warning", translate(t.setup.apiKeyVerifyError, { provider: formatProviderName(options.provider) })));

        const enterAnotherKey = await selectBoolean({
          message: translate(t.setup.differentKeyPrompt, { label: options.apiKeyLabel.toLowerCase() }),
          defaultValue: true,
          trueLabel: getLanguage() === "en" ? "Yes" : "Evet",
          falseLabel: getLanguage() === "en" ? "No" : "Hayır"
        });

        if (!enterAnotherKey) {
          throw new Error(translate(t.setup.keyRequiredError, { provider: formatProviderName(options.provider) }));
        }

        apiKey = await password({
          message: options.apiKeyLabel,
          mask: "*"
        });
        continue;
      }

      const errorMsg = error instanceof Error ? error.message : "unknown error";
      const retry = await selectBoolean({
        message: translate(t.setup.fetchModelsError, { label: options.modelLabel.toLowerCase(), error: errorMsg }),
        defaultValue: true,
        trueLabel: getLanguage() === "en" ? "Retry" : "Yeniden Dene",
        falseLabel: getLanguage() === "en" ? "Type the model name" : "Model adını elle yaz"
      });

      if (retry) {
        continue;
      }

      return {
        apiKey,
        model: await promptModelName(options.currentModel)
      };
    }
  }
}

async function loadSetupDefaults(): Promise<ClilyConfig> {
  if (!(await configExists())) {
    return createConfig({
      shell: detectShell()
    });
  }

  return loadConfig();
}

export function promptProviderConfiguration(existingConfig: ClilyConfig): Promise<ProviderConfig>;
export function promptProviderConfiguration(existingConfig: ClilyConfig, backLabel: string): Promise<ProviderConfig | undefined>;
export async function promptProviderConfiguration(
  existingConfig: ClilyConfig,
  backLabel?: string
): Promise<ProviderConfig | undefined> {
  const t = getLocale();
  const choices: Array<{ name: string; value: ProviderName | "back"; description?: string }> = [
    { name: "Gemini", value: "gemini", description: "Google Gemini Developer API" },
    { name: "Groq", value: "groq", description: "Groq OpenAI-compatible API" },
    { name: "OpenAI", value: "openai", description: "OpenAI API" },
    { name: "OpenRouter", value: "openrouter", description: "Unified model gateway with many providers" },
    { name: formatProviderName("custom"), value: "custom", description: "9router, Ollama, LM Studio, ..." }
  ];
  if (backLabel) {
    choices.push({ name: backLabel, value: "back" });
  }

  const provider = await select<ProviderName | "back">({
    message: t.setup.providerPrompt,
    choices,
    default: existingConfig.provider.name
  });
  if (provider === "back") {
    return undefined;
  }

  const providerLabel = formatProviderName(provider);
  const isCustom = provider === "custom";
  const apiKeyLabel = isCustom ? t.setup.customApiKeyLabel : translate(t.setup.apiKeyLabel, { provider: providerLabel });
  const previousBaseUrl = existingConfig.providers?.custom?.baseUrl;

  let baseUrl: string | undefined;
  if (isCustom) {
    baseUrl = normalizeBaseUrl(await input({
      message: t.setup.baseUrlPrompt,
      default: previousBaseUrl,
      validate(value: string) {
        try {
          normalizeBaseUrl(value);
          return true;
        } catch (error) {
          return error instanceof Error ? error.message : String(error);
        }
      }
    }));
  }

  // A key saved for another address must not be sent to the new one.
  const savedApiKey = isCustom && baseUrl !== previousBaseUrl ? undefined : await getProviderApiKey(provider);

  let apiKey = savedApiKey ?? "";
  if (savedApiKey) {
    apiKey = await promptOptionalApiKey({
      message: apiKeyLabel,
      savedApiKey
    });
  }

  if (!apiKey) {
    apiKey = await password({
      message: apiKeyLabel,
      mask: "*"
    });
  }

  const providerSelection = await chooseProviderModel({
    provider,
    apiKey,
    apiKeyLabel,
    currentModel: existingConfig.providers?.[provider]?.model ?? "",
    modelLabel: translate(t.setup.modelLabel, { provider: providerLabel }),
    baseUrl
  });

  return {
    name: provider,
    model: providerSelection.model,
    apiKey: providerSelection.apiKey,
    baseUrl
  };
}

export function promptMode(currentMode: SafetyMode): Promise<SafetyMode>;
export function promptMode(currentMode: SafetyMode, backLabel: string): Promise<SafetyMode | undefined>;
export async function promptMode(currentMode: SafetyMode, backLabel?: string): Promise<SafetyMode | undefined> {
  const t = getLocale();
  const isEnglish = getLanguage() === "en";
  const choices: Array<{ name: string; value: SafetyMode | "back"; description?: string }> = [
    { name: isEnglish ? "Safe" : "Güvenli (safe)", value: "safe", description: describeMode("safe") },
    { name: isEnglish ? "Balanced" : "Dengeli (balanced)", value: "balanced", description: describeMode("balanced") },
    { name: isEnglish ? "Auto" : "Otomatik (auto)", value: "auto", description: describeMode("auto") },
    { name: isEnglish ? "Expert" : "Uzman (expert)", value: "expert", description: describeMode("expert") }
  ];
  if (backLabel) {
    choices.push({ name: backLabel, value: "back" });
  }

  const mode = await select<SafetyMode | "back">({
    message: t.setup.modePrompt,
    choices,
    default: currentMode
  });

  return mode === "back" ? undefined : mode;
}

export async function promptPrivacyConfiguration(
  privacy: PrivacyConfig,
  history: HistoryConfig
): Promise<{ privacy: PrivacyConfig; history: HistoryConfig }> {
  const t = getLocale();
  const maskSecrets = await selectBoolean({
    message: t.setup.maskSecretsPrompt,
    defaultValue: privacy.maskSecrets,
    trueLabel: t.choices.maskSecrets.true,
    falseLabel: t.choices.maskSecrets.false
  });

  const sendHistory = await selectBoolean({
    message: t.setup.sendHistoryPrompt,
    defaultValue: privacy.sendHistory,
    trueLabel: t.choices.sendHistory.true,
    falseLabel: t.choices.sendHistory.false
  });

  const historyLimitValue = await input({
    message: t.setup.historyLimitPrompt,
    default: String(history.historyLimit),
    validate(value: string) {
      const parsed = Number.parseInt(value, 10);
      return Number.isInteger(parsed) && parsed >= 0 ? true : t.setup.historyLimitValidate;
    }
  });

  return {
    privacy: {
      ...privacy,
      maskSecrets,
      sendHistory
    },
    history: {
      historyLimit: Number.parseInt(historyLimitValue, 10)
    }
  };
}

export async function runSetup(): Promise<ClilyConfig> {
  const existingConfig = await loadSetupDefaults();

  console.log("");
  const lang = await select<"en" | "tr">({
    message: "Select language / Dil seçin",
    choices: [
      { name: "English", value: "en" },
      { name: "Türkçe", value: "tr" }
    ],
    default: existingConfig.lang || "en"
  });

  setLanguage(lang);
  const t = getLocale();

  console.log("");
  console.log(formatPanel(t.setup.panelTitle, [
    formatNotice("info", t.setup.panelNotice),
    formatKeyValue(t.format.configKeys.shell, pc.white(detectShell())),
    formatKeyValue(getLanguage() === "en" ? "Secrets" : "Sırlar", pc.white(getLanguage() === "en" ? "Encrypted local store" : "Şifreli yerel depo"))
  ]));

  const provider = await promptProviderConfiguration(existingConfig);
  const mode = await promptMode(existingConfig.mode);
  const context = await promptPrivacyConfiguration(existingConfig.privacy, existingConfig.history);

  const config = createConfig({
    ...existingConfig,
    lang,
    mode,
    shell: detectShell(),
    provider,
    providers: {
      ...existingConfig.providers,
      [provider.name]: {
        model: provider.model,
        baseUrl: provider.baseUrl
      }
    },
    privacy: context.privacy,
    history: context.history
  });

  await saveConfig(config);
  console.log("");
  console.log(formatPanel(t.setup.successFinish, [
    formatNotice("success", t.setup.successReady),
    formatKeyValue(t.format.configKeys.provider, pc.white(formatProviderName(config.provider.name))),
    ...formatWrappedValue(t.format.configKeys.model, config.provider.model),
    formatKeyValue(t.format.configKeys.mode, pc.white(formatModeName(mode))),
    formatKeyValue(t.format.configKeys.shell, pc.white(config.shell)),
    formatKeyValue(t.format.configKeys.apiKey, provider.apiKey
      ? pc.green(getLanguage() === "en" ? "stored securely" : "güvenli şekilde saklandı")
      : pc.white(t.format.configKeys.apiKeyOptional)),
    formatKeyValue(t.format.configKeys.sendHistory, pc.white(config.privacy.sendHistory ? (getLanguage() === "en" ? "enabled" : "aktif") : (getLanguage() === "en" ? "disabled" : "pasif"))),
    formatKeyValue(t.format.configKeys.historyLimit, pc.white(String(config.history.historyLimit)))
  ]));
  return config;
}
