import fs from "node:fs/promises";
import { defaultConfig } from "./defaults.js";
import { getConfigDir, getConfigPath, getSecretsPath } from "./paths.js";
import { getProviderApiKey, setProviderApiKey } from "./secrets.js";
import { configSchema } from "./schema.js";
import { normalizeConfigPath } from "../lib/cli-catalog.js";
import { normalizeBaseUrl } from "../lib/base-url.js";
import type { ConfigSchema } from "./schema.js";
import type { ClilyConfig, ProviderProfiles } from "../types.js";

export interface ConfigDoctorReport {
  configPath: string;
  secretsPath: string;
  configFileExists: boolean;
  secretsFileExists: boolean;
  configIsValid: boolean;
  plaintextApiKeyInConfig: boolean;
  providerName?: ClilyConfig["provider"]["name"];
  providerModel?: string;
  apiKeyConfigured: boolean;
  issues: string[];
}

type PartialProviderProfiles = Partial<ProviderProfiles>;

type NormalizableConfig = Omit<ClilyConfig, "providers"> & {
  providers?: PartialProviderProfiles;
};

type ConfigOverrides = Partial<Omit<ClilyConfig, "provider" | "providers" | "privacy" | "history" | "safety">> & {
  provider?: Partial<ClilyConfig["provider"]>;
  providers?: PartialProviderProfiles;
  privacy?: Partial<ClilyConfig["privacy"]>;
  history?: Partial<ClilyConfig["history"]>;
  safety?: Partial<ClilyConfig["safety"]>;
};

export async function configExists(): Promise<boolean> {
  try {
    await fs.access(getConfigPath());
    return true;
  } catch {
    return false;
  }
}

export async function inspectConfigDoctor(): Promise<ConfigDoctorReport> {
  const configPath = getConfigPath();
  const secretsPath = getSecretsPath();
  const configFileExists = await fileExists(configPath);
  const secretsFileExists = await fileExists(secretsPath);
  const report: ConfigDoctorReport = {
    configPath,
    secretsPath,
    configFileExists,
    secretsFileExists,
    configIsValid: false,
    plaintextApiKeyInConfig: false,
    apiKeyConfigured: false,
    issues: []
  };

  if (!configFileExists) {
    report.issues.push("Config file is missing. Run `clily setup` first.");
    return report;
  }

  try {
    const raw = await fs.readFile(configPath, "utf8");
    const parsedJson = JSON.parse(raw) as { provider?: { apiKey?: unknown; name?: unknown; model?: unknown } };
    report.plaintextApiKeyInConfig = parsedJson.provider?.apiKey !== undefined;

    if (report.plaintextApiKeyInConfig) {
      report.issues.push("Plaintext provider.apiKey was found in config.json. Remove it and store the key with `clily config set provider.apiKey <value>` or rerun setup.");
    }

    const parsed = configSchema.parse(parsedJson);
    report.configIsValid = true;
    report.providerName = parsed.provider.name;
    report.providerModel = parsed.provider.model;

    if (!parsed.provider.model) {
      report.issues.push("No model is selected. Run `clily settings` and choose one.");
    }
    if (parsed.provider.name === "custom" && !parsed.providers?.custom?.baseUrl) {
      report.issues.push("The custom provider has no address. Run `clily config set provider.baseUrl <url>` or `clily settings`.");
    }

    try {
      report.apiKeyConfigured = Boolean(await getProviderApiKey(parsed.provider.name));
      if (!report.apiKeyConfigured && parsed.provider.name !== "custom") {
        report.issues.push(`No encrypted API key is stored for provider ${parsed.provider.name}. Run \`clily config set provider.apiKey <value>\` or rerun setup.`);
      }
    } catch (error) {
      report.issues.push(error instanceof Error ? error.message : String(error));
    }
  } catch (error) {
    report.issues.push(error instanceof Error ? error.message : String(error));
  }

  return report;
}

export async function loadConfig(): Promise<ClilyConfig> {
  const raw = await fs.readFile(getConfigPath(), "utf8");
  const parsedJson = JSON.parse(raw) as { provider?: { apiKey?: unknown } };
  if (parsedJson.provider?.apiKey !== undefined) {
    throw new Error("Plaintext provider.apiKey in config.json is no longer supported. Run `clily setup` or `clily config set provider.apiKey <value>`.");
  }

  const parsed = normalizeConfig(configSchema.parse(parsedJson));
  return attachProviderApiKey(parsed);
}

export async function saveConfig(config: ClilyConfig): Promise<void> {
  const normalized = normalizeConfig(config);

  // An empty string clears the stored key; undefined leaves it untouched.
  if (normalized.provider.apiKey !== undefined) {
    await setProviderApiKey(normalized.provider.name, normalized.provider.apiKey);
  }

  await writeConfigFile(configSchema.parse(stripApiKey(normalized)));
}

export function createConfig(overrides: ConfigOverrides = {}): ClilyConfig {
  return normalizeConfig({
    ...defaultConfig,
    ...overrides,
    provider: {
      ...defaultConfig.provider,
      ...overrides.provider
    },
    providers: {
      ...defaultConfig.providers,
      ...overrides.providers,
      gemini: {
        ...defaultConfig.providers.gemini,
        ...overrides.providers?.gemini
      },
      groq: {
        ...defaultConfig.providers.groq,
        ...overrides.providers?.groq
      },
      openai: {
        ...defaultConfig.providers.openai,
        ...overrides.providers?.openai
      },
      openrouter: {
        ...defaultConfig.providers.openrouter,
        ...overrides.providers?.openrouter
      },
      custom: {
        ...defaultConfig.providers.custom,
        ...overrides.providers?.custom
      }
    },
    privacy: {
      ...defaultConfig.privacy,
      ...overrides.privacy
    },
    history: {
      ...defaultConfig.history,
      ...overrides.history
    },
    safety: {
      ...defaultConfig.safety,
      ...overrides.safety
    }
  });
}

export async function requireConfig(): Promise<ClilyConfig> {
  if (!(await configExists())) {
    throw new Error("Config not found. Run `clily --setup` first.");
  }

  return loadConfig();
}

export async function updateConfigValue(path: string, value: string): Promise<ClilyConfig> {
  const config = await requireConfig();
  const normalizedPath = normalizeConfigPath(path);
  if (!normalizedPath) {
    throw new Error(`Unsupported config path: ${path}`);
  }

  switch (normalizedPath) {
    case "lang":
      config.lang = value as ClilyConfig["lang"];
      break;
    case "mode":
      config.mode = value as ClilyConfig["mode"];
      break;
    case "provider.name":
      config.provider.name = value as ClilyConfig["provider"]["name"];
      config.provider.model = config.providers[config.provider.name].model;
      config.provider.apiKey = await getProviderApiKey(config.provider.name);
      break;
    case "provider.model":
      config.provider.model = value;
      config.providers[config.provider.name].model = value;
      break;
    case "provider.apiKey":
      config.provider.apiKey = value;
      break;
    case "provider.baseUrl": {
      const baseUrl = normalizeBaseUrl(value);
      if (baseUrl !== config.providers.custom.baseUrl) {
        // Never send a key saved for one address to another one.
        await setProviderApiKey("custom", "");
        if (config.provider.name === "custom") {
          config.provider.apiKey = "";
        }
      }
      config.providers.custom.baseUrl = baseUrl;
      break;
    }
    case "shell":
      config.shell = value as ClilyConfig["shell"];
      break;
    case "privacy.maskSecrets":
      config.privacy.maskSecrets = parseBoolean(value, normalizedPath);
      break;
    case "privacy.sendHistory":
      config.privacy.sendHistory = parseBoolean(value, normalizedPath);
      break;
    case "privacy.readScreen":
      config.privacy.readScreen = parseBoolean(value, normalizedPath);
      break;
    case "history.historyLimit":
      config.history.historyLimit = parseInteger(value, normalizedPath);
      break;
  }

  const validated = normalizeConfig(configSchema.parse(config));
  await saveConfig(validated);
  return validated;
}

export async function addSafetyPattern(kind: keyof ClilyConfig["safety"], pattern: string): Promise<ClilyConfig> {
  const config = await requireConfig();
  if (!config.safety[kind].includes(pattern)) {
    config.safety[kind].push(pattern);
  }

  const validated = normalizeConfig(configSchema.parse(config));
  await saveConfig(validated);
  return validated;
}

export async function removeSafetyPattern(kind: keyof ClilyConfig["safety"], pattern: string): Promise<ClilyConfig> {
  const config = await requireConfig();
  config.safety[kind] = config.safety[kind].filter((entry) => entry !== pattern);

  const validated = normalizeConfig(configSchema.parse(config));
  await saveConfig(validated);
  return validated;
}

function parseBoolean(value: string, path: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) {
    return true;
  }

  if (["false", "0", "no", "off"].includes(normalized)) {
    return false;
  }

  throw new Error(`Invalid boolean for ${path}: ${value}`);
}

function parseInteger(value: string, path: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`Invalid integer for ${path}: ${value}`);
  }

  return parsed;
}

function stripApiKey(config: ClilyConfig): ClilyConfig {
  return {
    ...config,
    provider: {
      ...config.provider,
      apiKey: undefined
    }
  };
}

async function attachProviderApiKey(config: ClilyConfig): Promise<ClilyConfig> {
  const storedApiKey = await getProviderApiKey(config.provider.name);

  return {
    ...config,
    provider: {
      ...config.provider,
      apiKey: storedApiKey
    }
  };
}

function normalizeConfig(config: NormalizableConfig): ClilyConfig {
  const providers = normalizeProviderProfiles(config.providers, config.provider);
  const activeProviderName = config.provider.name;

  return {
    ...config,
    provider: {
      ...config.provider,
      model: providers[activeProviderName].model
    },
    providers
  };
}

function normalizeProviderProfiles(
  providers: PartialProviderProfiles | undefined,
  activeProvider: ClilyConfig["provider"]
): ProviderProfiles {
  const normalized: ProviderProfiles = {
    ...defaultConfig.providers,
    ...providers,
    gemini: {
      ...defaultConfig.providers.gemini,
      ...providers?.gemini
    },
    groq: {
      ...defaultConfig.providers.groq,
      ...providers?.groq
    },
    openai: {
      ...defaultConfig.providers.openai,
      ...providers?.openai
    },
    openrouter: {
      ...defaultConfig.providers.openrouter,
      ...providers?.openrouter
    },
    custom: {
      ...defaultConfig.providers.custom,
      ...providers?.custom
    }
  };

  normalized[activeProvider.name] = {
    ...normalized[activeProvider.name],
    model: activeProvider.model
  };

  return normalized;
}

async function writeConfigFile(config: ConfigSchema): Promise<void> {
  await fs.mkdir(getConfigDir(), { recursive: true });
  await fs.writeFile(getConfigPath(), `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}
