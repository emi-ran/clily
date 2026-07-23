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

  if (config.safety.denylist.some((pattern) => patternMatches(command, pattern))) {
    return {
      match: "denylist",
      blocked: true,
      shouldConfirm: false,
      reason: t.safety.denylistMatch
    };
  }

  if (config.safety.warnlist.some((pattern) => patternMatches(command, pattern))) {
    return {
      match: "warnlist",
      blocked: false,
      shouldConfirm: true,
      reason: t.safety.warnlistMatch
    };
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
