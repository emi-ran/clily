import { createOpenAI } from "@ai-sdk/openai";

import { generateCommandWithModel } from "./provider-shared.js";
import type { CommandGenerationContext, GenerateCommandResult, ProviderModelInfo, SafetyMode } from "../types.js";

interface ModelsResponse {
  data?: Array<{
    id: string;
    owned_by?: string;
  }>;
}

export async function listCustomModels(apiKey: string, baseUrl = ""): Promise<ProviderModelInfo[]> {
  const response = await fetch(`${baseUrl}/models`, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error(`Model list failed with status ${response.status}`);
  }

  const data = await response.json() as ModelsResponse;
  return (data.data ?? []).map((model) => ({
    name: model.id,
    displayName: model.id,
    description: model.owned_by ? `Owner: ${model.owned_by}` : undefined
  }));
}

export async function generateCustomCommand(options: {
  apiKey: string;
  model: string;
  baseUrl?: string;
  mode: SafetyMode;
  context: CommandGenerationContext;
}): Promise<GenerateCommandResult> {
  // Local servers usually need no key, but the SDK insists on a value.
  const client = createOpenAI({ apiKey: options.apiKey || "none", baseURL: options.baseUrl });

  return generateCommandWithModel({
    model: client.chat(options.model),
    providerLabel: "OpenAI compatible",
    mode: options.mode,
    context: options.context
  });
}
