export const configPathKeys = [
  "lang",
  "mode",
  "provider.name",
  "provider.model",
  "provider.apiKey",
  "provider.baseUrl",
  "shell",
  "privacy.maskSecrets",
  "privacy.sendHistory",
  "privacy.readScreen",
  "history.historyLimit"
] as const;

export type ConfigPathKey = typeof configPathKeys[number];

const configPathAliases: Record<string, ConfigPathKey> = {
  language: "lang",
  locale: "lang"
};

export interface GeneratedClilyCommandValidation {
  command: string;
  corrected: boolean;
  error?: string;
}

export function normalizeConfigPath(path: string): ConfigPathKey | undefined {
  const normalized = path.trim();
  if (configPathKeys.includes(normalized as ConfigPathKey)) {
    return normalized as ConfigPathKey;
  }

  return configPathAliases[normalized.toLowerCase()];
}

export function buildClilyCommandReference(): string {
  return [
    "When the request is about Clily itself, use only these exact commands:",
    "- clily settings",
    "- clily setup",
    "- clily config show",
    "- clily config doctor",
    "- clily config path",
    "- clily config set <path> <value>",
    "- clily safety <allow|warn|deny> <list|add|remove> [pattern]",
    `Valid config paths: ${configPathKeys.join(", ")}.`,
    "Use `lang`, never `language` or `locale`.",
    "Valid language values: en, tr.",
    "Valid mode values: safe, balanced, auto, expert.",
    "Never invent Clily commands, subcommands, config paths, or values."
  ].join(" ");
}

export function validateGeneratedClilyCommand(command: string): GeneratedClilyCommandValidation {
  const trimmed = command.trim();
  if (!/^clily(?:\.cmd)?(?:\s|$)/i.test(trimmed)) {
    return { command, corrected: false };
  }

  const configSetPrefix = /^clily(?:\.cmd)?\s+config\s+set(?:\s|$)/i;
  if (configSetPrefix.test(trimmed)) {
    const match = trimmed.match(
      /^(clily(?:\.cmd)?\s+config\s+set\s+)(["']?)([^\s"']+)\2(\s+.+)$/i
    );
    if (!match) {
      return {
        command,
        corrected: false,
        error: "Invalid Clily config command. Use `clily config set <path> <value>`."
      };
    }

    const normalizedPath = normalizeConfigPath(match[3]);
    if (!normalizedPath) {
      return {
        command,
        corrected: false,
        error: `Unsupported Clily config path: ${match[3]}. Use \`clily settings\` to review available settings.`
      };
    }

    const normalizedCommand = `${match[1]}${normalizedPath}${match[4]}`;
    return {
      command: normalizedCommand,
      corrected: normalizedCommand !== trimmed
    };
  }

  const configMatch = trimmed.match(/^clily(?:\.cmd)?\s+config(?:\s+([^\s]+))?/i);
  if (configMatch) {
    const subcommand = configMatch[1]?.toLowerCase();
    if (!subcommand || ["show", "doctor", "path", "--help", "-h"].includes(subcommand)) {
      return { command: trimmed, corrected: false };
    }

    return {
      command,
      corrected: false,
      error: `Unsupported Clily config command: ${subcommand}. Use \`clily settings\` or \`clily config --help\`.`
    };
  }

  return { command: trimmed, corrected: false };
}
