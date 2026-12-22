import pc from "picocolors";
import type { ConfigDoctorReport } from "../config/store.js";
import type { ClilyConfig } from "../types.js";
import { formatKeyValue, formatNotice, formatPanel, formatWrappedValue } from "./ui.js";
import { getLocale, translate } from "./i18n.js";

export function formatConfig(config: ClilyConfig): string {
  const t = getLocale();
  const k = t.format.configKeys;

  return formatPanel(t.format.configTitle, [
    formatKeyValue(k.language, pc.white(config.lang || "en")),
    formatKeyValue(k.mode, pc.white(config.mode)),
    formatKeyValue(k.provider, pc.white(config.provider.name)),
    ...formatWrappedValue(k.model, config.provider.model),
    formatKeyValue(k.apiKey, config.provider.apiKey
      ? pc.green(k.apiKeyConfigured)
      : config.provider.name === "custom" ? pc.white(k.apiKeyOptional) : pc.red(k.apiKeyMissing)),
    ...formatWrappedValue(k.geminiModel, config.providers.gemini?.model || "-"),
    ...formatWrappedValue(k.groqModel, config.providers.groq?.model || "-"),
    ...formatWrappedValue(k.openaiModel, config.providers.openai?.model || "-"),
    ...formatWrappedValue(k.openrouterModel, config.providers.openrouter?.model || "-"),
    ...formatWrappedValue(k.customModel, config.providers.custom?.model || "-"),
    ...formatWrappedValue(k.customBaseUrl, config.providers.custom?.baseUrl || "-"),
    formatKeyValue(k.shell, pc.white(config.shell)),
    formatKeyValue(k.maskSecrets, pc.white(String(config.privacy.maskSecrets))),
    formatKeyValue(k.sendHistory, pc.white(String(config.privacy.sendHistory))),
    formatKeyValue(k.readScreen, pc.white(String(config.privacy.readScreen))),
    formatKeyValue(k.historyLimit, pc.white(String(config.history.historyLimit))),
    formatKeyValue(k.allowlist, pc.white(translate(k.rulesCount, { count: config.safety.allowlist.length }))),
    ...formatWrappedValue(k.allowMatch, joinList(config.safety.allowlist)),
    formatKeyValue(k.warnlist, pc.white(translate(k.rulesCount, { count: config.safety.warnlist.length }))),
    ...formatWrappedValue(k.warnMatch, joinList(config.safety.warnlist)),
    formatKeyValue(k.denylist, pc.white(translate(k.rulesCount, { count: config.safety.denylist.length }))),
    ...formatWrappedValue(k.denyMatch, joinList(config.safety.denylist))
  ]);
}

export function formatSafetyList(title: string, patterns: string[]): string {
  const t = getLocale();
  const k = t.format.configKeys;
  const lines = [formatKeyValue(k.rulesLabel, pc.white(String(patterns.length)))];

  if (patterns.length === 0) {
    lines.push(formatNotice("info", k.noPatterns));
    return formatPanel(translate(k.safetyTitle, { title }), lines);
  }

  patterns.forEach((pattern, index) => lines.push(formatKeyValue(`#${index + 1}`, pc.white(pattern))));
  return formatPanel(translate(k.safetyTitle, { title }), lines);
}

export function formatConfigDoctor(report: ConfigDoctorReport): string {
  const t = getLocale();
  const k = t.format.doctorKeys;

  const lines = [
    formatKeyValue(k.configFile, formatBoolean(report.configFileExists)),
    formatKeyValue(k.secretsFile, formatBoolean(report.secretsFileExists)),
    formatKeyValue(k.configValid, formatBoolean(report.configIsValid)),
    formatKeyValue(k.plaintextKey, report.plaintextApiKeyInConfig ? pc.red(k.plaintextFound) : pc.green(k.plaintextClean)),
    formatKeyValue(k.provider, pc.white(report.providerName ?? "unknown")),
    ...formatWrappedValue(k.model, report.providerModel ?? "unknown"),
    formatKeyValue(k.apiKey, report.apiKeyConfigured ? pc.green(t.format.configKeys.apiKeyConfigured) : pc.red(t.format.configKeys.apiKeyMissing))
  ];

  if (report.issues.length === 0) {
    lines.push(formatNotice("success", k.healthPassed));
  } else {
    lines.push(formatNotice("warning", k.issuesFound));
    report.issues.forEach((issue) => lines.push(...formatWrappedValue(k.issueLabel, issue, pc.yellow)));
  }

  return formatPanel(t.format.doctorTitle, lines);
}

function joinList(values: string[]): string {
  return values.length > 0 ? values.join(" | ") : "empty";
}

function formatBoolean(value: boolean): string {
  const t = getLocale();
  return value ? pc.green(t.format.configKeys.yes) : pc.red(t.format.configKeys.no);
}
