import { toUserFacingProviderError } from "./provider-error.js";
import { validateGeneratedClilyCommand } from "./cli-catalog.js";
import type { ClilyConfig, CommandGenerationContext, GenerateCommandResult, ProviderModelInfo, ProviderName } from "../types.js";

interface ProviderModule {
  listModels(apiKey: string, baseUrl?: string): Promise<ProviderModelInfo[]>;
  generateCommand(options: {
    apiKey: string;
    model: string;
    baseUrl?: string;
    mode: ClilyConfig["mode"];
    context: CommandGenerationContext;
  }): Promise<GenerateCommandResult>;
}

const providerModules: Record<ProviderName, () => Promise<ProviderModule>> = {
  gemini: async () => {
    const module = await import("./gemini.js");
    return {
      listModels: module.listGeminiModels,
      generateCommand: module.generateGeminiCommand
    };
  },
  groq: async () => {
    const module = await import("./groq.js");
    return {
      listModels: module.listGroqModels,
      generateCommand: module.generateGroqCommand
    };
  },
  openai: async () => {
    const module = await import("./openai.js");
    return {
      listModels: module.listOpenAiModels,
      generateCommand: module.generateOpenAiCommand
    };
  },
  openrouter: async () => {
    const module = await import("./openrouter.js");
    return {
      listModels: module.listOpenRouterModels,
      generateCommand: module.generateOpenRouterCommand
    };
  },
  custom: async () => {
    const module = await import("./custom.js");
    return {
      listModels: module.listCustomModels,
      generateCommand: module.generateCustomCommand
    };
  }
};

export async function generateCommand(config: ClilyConfig, context: CommandGenerationContext): Promise<GenerateCommandResult> {
  const isCustom = config.provider.name === "custom";
  const baseUrl = isCustom ? config.providers.custom.baseUrl : undefined;

  if (!config.provider.apiKey && !isCustom) {
    throw new Error(`No API key found. Run \`clily --setup\` to configure ${config.provider.name}.`);
  }
  if (isCustom && !baseUrl) {
    throw new Error("No address is set for the custom provider. Run `clily settings`.");
  }
  if (!config.provider.model) {
    throw new Error("No model selected. Run `clily settings` and choose one.");
  }

  let result: GenerateCommandResult;
  try {
    const provider = await providerModules[config.provider.name]();
    result = await provider.generateCommand({
      apiKey: config.provider.apiKey ?? "",
      model: config.provider.model,
      baseUrl,
      mode: config.mode,
      context
    });
  } catch (error) {
    throw toUserFacingProviderError(error, config.provider.name);
  }

  const validation = validateGeneratedClilyCommand(result.command);
  if (validation.error) {
    throw new Error(validation.error);
  }

  return {
    ...result,
    command: validation.command
  };
}

export async function listProviderModels(provider: ProviderName, apiKey: string, baseUrl?: string): Promise<ProviderModelInfo[]> {
  try {
    return (await providerModules[provider]()).listModels(apiKey, baseUrl);
  } catch (error) {
    throw toUserFacingProviderError(error, provider);
  }
}
