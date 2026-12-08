import { generateText, Output } from "ai";
import { z } from "zod";

import { normalizeCommandResult } from "./command-result.js";
import { buildSystemPrompt, buildUserPrompt, parseCommandResultText } from "./provider-prompt.js";
import type { CommandGenerationContext, GenerateCommandResult, SafetyMode } from "../types.js";

const commandGenerationSchema = z.object({
  command: z.string(),
  answer: z.string(),
  shell: z.string(),
  intent: z.string(),
  confidence: z.number().min(0).max(1),
  requiresConfirmation: z.boolean(),
  riskLevel: z.enum(["low", "medium", "high"]),
  reason: z.string(),
  usedHistory: z.boolean(),
  warnings: z.array(z.string())
});

const generationTimeoutMs = 45_000;

export async function generateCommandWithModel(options: {
  model: Parameters<typeof generateText>[0]["model"];
  providerLabel: string;
  context: CommandGenerationContext;
  mode: SafetyMode;
  providerOptions?: Parameters<typeof generateText>[0]["providerOptions"];
  timeoutMs?: number;
}): Promise<GenerateCommandResult> {
  const timeoutMs = options.timeoutMs ?? generationTimeoutMs;
  // One deadline for both attempts, including the SDK's own retries.
  const abortSignal = AbortSignal.timeout(timeoutMs);
  const timeoutError = () => new Error(`${options.providerLabel} did not respond within ${timeoutMs / 1000} seconds. Try again or choose a faster model with \`clily settings\`.`);
  const system = buildSystemPrompt(options.mode, options.context.lang);
  const prompt = buildUserPrompt(options.context);

  try {
    const result = await generateText({
      model: options.model,
      output: Output.object({
        schema: commandGenerationSchema,
        name: "clily_command_generation",
        description: "A single shell command plus safety metadata for CLI execution."
      }),
      instructions: system,
      prompt,
      abortSignal,
      temperature: 0.1,
      providerOptions: options.providerOptions
    });

    return normalizeCommandResult(result.output, options.context, options.providerLabel);
  } catch {
    if (abortSignal.aborted) {
      throw timeoutError();
    }

    const result = await generateText({
      model: options.model,
      instructions: system,
      prompt,
      abortSignal,
      temperature: 0.1,
      providerOptions: options.providerOptions
    }).catch((error: unknown) => {
      throw abortSignal.aborted ? timeoutError() : error;
    });

    if (!result.text.trim()) {
      throw new Error(`${options.providerLabel} returned an empty response.`);
    }

    return normalizeCommandResult(parseCommandResultText(result.text), options.context, options.providerLabel);
  }
}
