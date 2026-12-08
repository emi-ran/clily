import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { sanitizeHistoryLine } from "./history.js";
import { getConfigDir } from "../config/paths.js";
import type { ClilyConfig, CommandExecutionRecord, ConversationTurn } from "../types.js";

const executionRecordSchema = z.object({
  command: z.string(),
  shell: z.enum(["powershell", "cmd", "bash", "zsh", "unknown"]),
  exitCode: z.number().int(),
  stdout: z.string(),
  stderr: z.string(),
  executedAt: z.string()
});

function getSessionPath(): string {
  return path.join(getConfigDir(), "session.json");
}

function truncateOutput(value: string): string {
  const trimmed = value.trim();
  return clipMiddle(trimmed, 4000);
}

// Errors usually sit at the end, so keep a short start and a long end.
function clipMiddle(value: string, limit: number): string {
  if (value.length <= limit) {
    return value;
  }

  const head = Math.floor(limit / 4);
  return `${value.slice(0, head)}\n...\n${value.slice(head - limit)}`;
}

function sanitizeOutput(value: string, maskSecrets: boolean): string {
  if (!maskSecrets) {
    return truncateOutput(value);
  }

  return truncateOutput(sanitizeHistoryLine(value));
}

export async function saveLastExecution(config: ClilyConfig, record: CommandExecutionRecord): Promise<void> {
  const safeRecord: CommandExecutionRecord = {
    ...record,
    command: config.privacy.maskSecrets ? sanitizeHistoryLine(record.command) : record.command,
    stdout: sanitizeOutput(record.stdout, config.privacy.maskSecrets),
    stderr: sanitizeOutput(record.stderr, config.privacy.maskSecrets)
  };

  await fs.mkdir(getConfigDir(), { recursive: true });
  await fs.writeFile(getSessionPath(), `${JSON.stringify(safeRecord, null, 2)}\n`, "utf8");
}

export async function loadSessionRecord(config: ClilyConfig): Promise<CommandExecutionRecord | null> {
  if (!config.privacy.sendHistory || config.history.historyLimit === 0) {
    return null;
  }

  try {
    const raw = await fs.readFile(getSessionPath(), "utf8");
    const record = executionRecordSchema.parse(JSON.parse(raw));
    return config.privacy.maskSecrets ? { ...record, command: sanitizeHistoryLine(record.command), stdout: sanitizeHistoryLine(record.stdout), stderr: sanitizeHistoryLine(record.stderr) } : record;
  } catch {
    return null;
  }
}

const conversationSchema = z.array(z.object({ request: z.string(), reply: z.string(), at: z.string() }));
const conversationMaxTurns = 10;
const conversationMaxAgeMs = 24 * 60 * 60 * 1000;

function getConversationPath(): string {
  return path.join(getConfigDir(), "conversation.json");
}

// Every clily call is a new process, so follow-up questions need the recent turns on disk.
export async function loadConversation(config: ClilyConfig): Promise<ConversationTurn[]> {
  if (!config.privacy.sendHistory || config.history.historyLimit === 0) {
    return [];
  }

  try {
    const turns = conversationSchema.parse(JSON.parse(await fs.readFile(getConversationPath(), "utf8")));
    const oldest = Date.now() - conversationMaxAgeMs;
    const recent = turns.filter((turn) => Date.parse(turn.at) >= oldest).slice(-conversationMaxTurns);
    return config.privacy.maskSecrets
      ? recent.map((turn) => ({ ...turn, request: sanitizeHistoryLine(turn.request), reply: sanitizeHistoryLine(turn.reply) }))
      : recent;
  } catch {
    return [];
  }
}

export async function saveConversationTurn(config: ClilyConfig, request: string, reply: string): Promise<void> {
  if (!config.privacy.sendHistory || config.history.historyLimit === 0) {
    return;
  }

  const turn: ConversationTurn = {
    request: sanitizeOutput(request, config.privacy.maskSecrets),
    reply: sanitizeOutput(reply, config.privacy.maskSecrets),
    at: new Date().toISOString()
  };
  const turns = [...await loadConversation(config), turn].slice(-conversationMaxTurns);

  await fs.mkdir(getConfigDir(), { recursive: true });
  await fs.writeFile(getConversationPath(), `${JSON.stringify(turns, null, 2)}\n`, "utf8");
}

export async function saveConversationOutput(config: ClilyConfig, record: CommandExecutionRecord): Promise<void> {
  const turns = await loadConversation(config);
  const last = turns.at(-1);
  if (!last) {
    return;
  }

  const output = [record.stdout, record.stderr].map((part) => part.trim()).filter(Boolean).join("\n");
  const result = `Executed: ${record.command}\nExit code: ${record.exitCode}\nOutput:\n${clipMiddle(output, 1500)}`;
  last.reply = `${last.reply}\n${sanitizeOutput(result, config.privacy.maskSecrets)}`;

  await fs.writeFile(getConversationPath(), `${JSON.stringify(turns, null, 2)}\n`, "utf8");
}
