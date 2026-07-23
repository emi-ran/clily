import { generateObject, generateText } from "ai";
import { z } from "zod";

import { normalizeCommandResult } from "./command-result.js";
import { buildSystemPrompt, buildUserPrompt, parseCommandResultText } from "./provider-prompt.js";
import type { CommandGenerationContext, GenerateCommandResult, SafetyMode } from "../types.js";

const commandGenerationSchema = z.object({
  command: z.string(),
  shell: z.string(),
  intent: z.string(),
  confidence: z.number().min(0).max(1),
  requiresConfirmation: z.boolean(),
  riskLevel: z.enum(["low", "medium", "high"]),
  reason: z.string(),
  usedHistory: z.boolean(),
  warnings: z.array(z.string())
});

export async function generateCommandWithModel(options: {
  model: Parameters<typeof generateObject>[0]["model"];
  providerLabel: string;
  context: CommandGenerationContext;
  mode: SafetyMode;
  providerOptions?: Parameters<typeof generateObject>[0]["providerOptions"];
}): Promise<GenerateCommandResult> {
  const system = buildSystemPrompt(options.mode, options.context.lang);
  const prompt = buildUserPrompt(options.context);

  try {
    const result = await generateObject({
      model: options.model,
      schema: commandGenerationSchema,
      schemaName: "clily_command_generation",
      schemaDescription: "A single shell command plus safety metadata for CLI execution.",
      system,
      prompt,
      temperature: 0.1,
      providerOptions: options.providerOptions
    });

    return normalizeCommandResult(result.object, options.context, options.providerLabel);
  } catch {
    const result = await generateText({
      model: options.model,
      system,
      prompt,
      temperature: 0.1,
      providerOptions: options.providerOptions
    });

    if (!result.text.trim()) {
      throw new Error(`${options.providerLabel} returned an empty response.`);
    }

    return normalizeCommandResult(parseCommandResultText(result.text), options.context, options.providerLabel);
  }
}
