import { z } from "zod";

export const safetyModeSchema = z.enum(["safe", "balanced", "auto", "expert"]);
export const providerNameSchema = z.enum(["gemini", "groq", "openai", "openrouter", "custom"]);
export const shellNameSchema = z.enum(["powershell", "cmd", "bash", "zsh", "unknown"]);

export const configSchema = z.object({
  lang: z.enum(["en", "tr"]).default("en"),
  mode: safetyModeSchema,
  provider: z.object({
    name: providerNameSchema,
    model: z.string()
  }),
  providers: z.object({
    gemini: z.object({
      model: z.string()
    }).optional(),
    groq: z.object({
      model: z.string()
    }).optional(),
    openai: z.object({
      model: z.string()
    }).optional(),
    openrouter: z.object({
      model: z.string()
    }).optional(),
    custom: z.object({
      model: z.string(),
      baseUrl: z.string().optional()
    }).optional()
  }).optional(),
  shell: shellNameSchema,
  privacy: z.object({
    maskSecrets: z.boolean(),
    sendHistory: z.boolean(),
    readScreen: z.boolean().default(false)
  }),
  history: z.object({
    historyLimit: z.number().int().min(0)
  }),
  safety: z.object({
    allowlist: z.array(z.string()),
    warnlist: z.array(z.string()),
    denylist: z.array(z.string())
  })
});

export type ConfigSchema = z.infer<typeof configSchema>;
