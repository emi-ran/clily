import { getLocale } from "./i18n.js";
import type { ClilyConfig, GenerateCommandResult, SafetyEvaluation, SafetyMatch } from "../types.js";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function patternMatches(command: string, pattern: string): boolean {
  const regex = new RegExp(`^${escapeRegex(pattern).replace(/\\\*/g, ".*")}$`, "i");
  return regex.test(command.trim());
}

function matchList(command: string, patterns: string[]): SafetyMatch {
  if (patterns.some((pattern) => patternMatches(command, pattern))) {
    return "allowlist";
  }

  return "none";
}

function hasUnsafeShape(command: string): boolean {
  const normalized = command.trim().toLowerCase();
  return normalized.length === 0 || normalized.includes("\n") || normalized.includes("\r");
}

function ruleSegments(command: string): string[] {
  let unquoted = "";
  let quote = "";
  for (let i = 0; i < command.length; i++) {
    const char = command[i];
    if (quote) {
      if (char === quote) {
        if (command[i + 1] === quote) {
          i++;
        } else {
          quote = "";
        }
      } else if ((char === "\\" || char === "`") && i + 1 < command.length) {
        i++;
      }
      unquoted += " ";
    } else if (char === "\"" || char === "'") {
      quote = char;
      unquoted += " ";
    } else {
      unquoted += char;
    }
  }
  return unquoted.split(/[;&|<>`$()\r\n]+/).map((part) => part.trim());
}

function needsDestructiveConfirmation(command: string): boolean {
  const unprefixed = command.replace(/^(?:(?:sudo|doas)\s+(?:-\S+\s+)*)+/i, "");
  const executable = unprefixed.match(/^(?:"([^"]+)"|'([^']+)'|(\S+))/);
  if (!executable) return false;
  const name = (executable[1] ?? executable[2] ?? executable[3]).split(/[/\\]/).pop()!.replace(/\.exe$/i, "").toLowerCase();
  const args = unprefixed.slice(executable[0].length);
  return /^(?:rm|rmdir|rd|del|erase|remove-item|ri|format|format-volume|clear-disk|diskpart|mkfs(?:\..+)?|dd|shred|wipefs)$/.test(name)
    || /^(?:cmd|powershell|pwsh|bash|sh)$/.test(name)
    || (name === "find" && /(?:^|\s)-(?:delete|exec|execdir)(?:\s|$)/i.test(args));
}

export function evaluateSafety(config: ClilyConfig, result: GenerateCommandResult): SafetyEvaluation {
  const command = result.command.trim();
  const t = getLocale();

  if (hasUnsafeShape(command)) {
    return {
      match: "denylist",
      blocked: true,
      shouldConfirm: false,
      reason: t.safety.blockedEmpty
    };
  }

  if (config.mode === "expert") {
    return {
      match: "none",
      blocked: false,
      shouldConfirm: false,
      reason: t.safety.expertBypass
    };
  }

  const complex = /[;&|<>`$()\r\n]/.test(command);
  const segments = ruleSegments(command);
  const candidates = segments.flatMap((part) => [part, part.replace(/^(?:(?:sudo|doas)\s+(?:-\S+\s+)*)+/i, "")]);

  if (candidates.some((part) => config.safety.denylist.some((pattern) => patternMatches(part, pattern)))) {
    return {
      match: "denylist",
      blocked: true,
      shouldConfirm: false,
      reason: t.safety.denylistMatch
    };
  }

  if (candidates.some((part) => config.safety.warnlist.some((pattern) => patternMatches(part, pattern)))) {
    return {
      match: "warnlist",
      blocked: false,
      shouldConfirm: true,
      reason: t.safety.warnlistMatch
    };
  }

  const dangerous = needsDestructiveConfirmation(command) || candidates.some(needsDestructiveConfirmation);
  if (complex || dangerous) {
    return { match: "none", blocked: false, shouldConfirm: true, reason: t.safety.highRisk };
  }

  if (matchList(command, config.safety.allowlist) === "allowlist") {
    return {
      match: "allowlist",
      blocked: false,
      shouldConfirm: config.mode === "safe" || result.requiresConfirmation,
      reason: t.safety.allowlistMatch
    };
  }

  if (result.riskLevel === "high") {
    return {
      match: "none",
      blocked: false,
      shouldConfirm: true,
      reason: t.safety.highRisk
    };
  }

  return {
    match: "none",
    blocked: false,
    shouldConfirm: config.mode !== "auto" || result.requiresConfirmation,
    reason: t.safety.noRuleMatch
  };
}
