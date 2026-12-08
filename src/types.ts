export type SafetyMode = "safe" | "balanced" | "auto" | "expert";

export type ProviderName = "gemini" | "groq" | "openai" | "openrouter" | "custom";

export type ShellName = "powershell" | "cmd" | "bash" | "zsh" | "unknown";

export interface PrivacyConfig {
  maskSecrets: boolean;
  sendHistory: boolean;
  readScreen: boolean;
}

export interface HistoryConfig {
  historyLimit: number;
}

export interface ProviderConfig {
  name: ProviderName;
  model: string;
  apiKey?: string;
  baseUrl?: string;
}

export interface ProviderProfile {
  model: string;
  baseUrl?: string;
}

export type ProviderProfiles = Record<ProviderName, ProviderProfile>;

export interface SafetyLists {
  allowlist: string[];
  warnlist: string[];
  denylist: string[];
}

export interface ClilyConfig {
  lang: "en" | "tr";
  mode: SafetyMode;
  provider: ProviderConfig;
  providers: ProviderProfiles;
  shell: ShellName;
  privacy: PrivacyConfig;
  history: HistoryConfig;
  safety: SafetyLists;
}

export interface GeminiModelInfo {
  name: string;
  displayName?: string;
  description?: string;
  supportedActions?: string[];
}

export interface ProviderModelInfo {
  name: string;
  displayName?: string;
  description?: string;
  supportedActions?: string[];
}

export interface GenerateCommandResult {
  command: string;
  answer?: string;
  shell: string;
  intent: string;
  confidence: number;
  requiresConfirmation: boolean;
  riskLevel: "low" | "medium" | "high";
  reason: string;
  usedHistory: boolean;
  warnings: string[];
}

export type SafetyMatch = "allowlist" | "warnlist" | "denylist" | "none";

export interface SafetyEvaluation {
  match: SafetyMatch;
  blocked: boolean;
  shouldConfirm: boolean;
  reason: string;
}

export interface CommandGenerationContext {
  request: string;
  os: string;
  shell: ShellName;
  history: string[];
  session?: CommandExecutionRecord;
  conversation?: ConversationTurn[];
  screen?: string;
  lang: "en" | "tr";
}

export interface ConversationTurn {
  request: string;
  reply: string;
  at: string;
}

export interface CommandExecutionRecord {
  command: string;
  shell: ShellName;
  exitCode: number;
  stdout: string;
  stderr: string;
  executedAt: string;
}
