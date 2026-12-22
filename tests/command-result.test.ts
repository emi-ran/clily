import { createConfig } from "../src/config/store.js";
import { formatConfig } from "../src/lib/format.js";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildUserPrompt } from "../src/lib/provider-prompt.js";
import { loadScreenContext, loadScreenContextAsync, prepareScreenText } from "../src/lib/screen.js";
import { loadConversation, saveConversationOutput, saveConversationTurn } from "../src/lib/session.js";
import { formatAnswer } from "../src/lib/ui.js";
import type { ClilyConfig } from "../src/types.js";
import test from "node:test";
import assert from "node:assert/strict";

import { normalizeCommandResult } from "../src/lib/command-result.ts";

const baseContext = {
  request: "ruby kurulu mu",
  os: "Windows 11",
  shell: "powershell" as const,
  history: [],
  lang: "en" as const
};

test("normalizeCommandResult accepts mixed-case risk levels", () => {
  const result = normalizeCommandResult({
    command: "ruby -v",
    shell: "powershell",
    intent: "check_install",
    confidence: 0.9,
    requiresConfirmation: false,
    riskLevel: "LOW",
    reason: "Version check.",
    usedHistory: false,
    warnings: []
  }, baseContext, "Gemini");

  assert.equal(result.riskLevel, "low");
});

test("normalizeCommandResult falls back safely on invalid risk levels", () => {
  const result = normalizeCommandResult({
    command: "ruby -v",
    riskLevel: "minimal"
  }, baseContext, "Groq");

  assert.equal(result.riskLevel, "medium");
  assert.equal(result.command, "ruby -v");
});

test("normalizeCommandResult tolerates numeric risk levels", () => {
  const result = normalizeCommandResult({
    command: "ruby -v",
    riskLevel: 1
  }, baseContext, "Groq");

  assert.equal(result.riskLevel, "medium");
});

test("normalizeCommandResult keeps a direct answer and strips escape characters", () => {
  const result = normalizeCommandResult(
    { command: "", answer: "\u001b[31mİyiyim\nsen?\u0007" },
    { request: "naber", os: "windows", shell: "cmd", history: [], lang: "tr" },
    "Test"
  );

  assert.equal(result.command, "");
  assert.equal(result.answer, "[31mİyiyim\nsen?");
});

test("formatAnswer wraps whole words for terminals and stays plain when piped", () => {
  const answer = "kelime ".repeat(40).trim();

  assert.equal(formatAnswer(answer, false), answer);

  const lines = formatAnswer(answer, true).split("\n");
  assert.equal(lines[0], "");
  assert.ok(lines.length > 3);
  assert.ok(lines.slice(2).every((line) => line.startsWith("  kelime")));
});

test("recent conversation turns are stored, masked and sent with the next request", async () => {
  const previous = { APPDATA: process.env.APPDATA, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME, HOME: process.env.HOME };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "clily-conversation-"));
  process.env.APPDATA = dir;
  process.env.XDG_CONFIG_HOME = dir;
  process.env.HOME = dir;

  try {
    const config = { privacy: { sendHistory: true, maskSecrets: true }, history: { historyLimit: 20 } } as ClilyConfig;
    await saveConversationTurn(config, "5 sayısını unutma", "Tamam");
    await saveConversationTurn(config, "token=abc123", "Tamam");

    const conversation = await loadConversation(config);
    assert.equal(conversation.length, 2);
    assert.equal(conversation[1]?.request, "token=[masked]");

    const prompt = buildUserPrompt({ request: "hangi sayı", os: "windows", shell: "cmd", history: [], conversation, lang: "tr" });
    assert.match(prompt, /User: 5 sayısını unutma\nClily: Tamam/);

    assert.deepEqual(await loadConversation({ ...config, privacy: { sendHistory: false, maskSecrets: true } }), []);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("screen context is opt-in, masked, bounded and sent with the request", () => {
  const config = { privacy: { readScreen: true, maskSecrets: true } } as ClilyConfig;
  const read = () => "C:\\>gti statsu\r\n\r\n'gti' is not recognized\r\ntoken=abc123\r\n";

  const screen = loadScreenContext(config, read);
  assert.equal(screen, "C:\\>gti statsu\n'gti' is not recognized\ntoken=[masked]");
  assert.equal(loadScreenContext({ privacy: { readScreen: false, maskSecrets: true } } as ClilyConfig, read), "");
  assert.equal(loadScreenContext(config, () => { throw new Error("no console"); }), "");
  assert.ok(prepareScreenText("x".repeat(20000), true).length <= 6000);
  assert.match(buildUserPrompt({ request: "düzelt", os: "windows", shell: "cmd", history: [], screen, lang: "tr" }), /gti statsu/);
});

test("command output joins the conversation and keeps the end of long output", async () => {
  const previous = { APPDATA: process.env.APPDATA, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME, HOME: process.env.HOME };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "clily-output-"));
  process.env.APPDATA = dir;
  process.env.XDG_CONFIG_HOME = dir;
  process.env.HOME = dir;

  try {
    const config = { privacy: { sendHistory: true, maskSecrets: true }, history: { historyLimit: 20 } } as ClilyConfig;
    await saveConversationTurn(config, "derle", "Suggested command: npm run build");
    await saveConversationOutput(config, { command: "npm run build", shell: "cmd", exitCode: 1, stdout: "satır\n".repeat(2000), stderr: "SON HATA", executedAt: new Date().toISOString() });

    const [turn] = await loadConversation(config);
    assert.match(turn?.reply ?? "", /Exit code: 1/);
    assert.match(turn?.reply ?? "", /SON HATA$/);
    assert.ok((turn?.reply.length ?? 0) < 2000);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("a custom provider without a key is not reported as missing", () => {
  const config = createConfig({ provider: { name: "custom", model: "m" }, providers: { custom: { model: "m", baseUrl: "http://localhost:1/v1" } } });

  assert.match(formatConfig(config), /optional|isteğe/);
  assert.doesNotMatch(formatConfig(config), /model.*unknown/i);
});

test("prepareScreenText strips the trailing clily invocation while keeping prior context", () => {
  const psScreen = [
    "PS C:\\Users\\emiran> test komutu",
    "test : The term 'test' is not recognized",
    "PS C:\\Users\\emiran> clily \"en son ne yazdım\""
  ].join("\r\n");
  assert.equal(
    prepareScreenText(psScreen, true),
    "PS C:\\Users\\emiran> test komutu\ntest : The term 'test' is not recognized"
  );

  const cmdWithEnv = [
    "C:\\Users\\emiran>clily \"ilk soru\"",
    "Cevap 1",
    "C:\\Users\\emiran>set CLILY_DEBUG_SCREEN=1 && clily \"en son ne yazdım\"",
    "[clily:screen] captured 100 chars"
  ].join("\r\n");
  assert.equal(
    prepareScreenText(cmdWithEnv, true),
    "C:\\Users\\emiran>clily \"ilk soru\"\nCevap 1"
  );
});

test("loadScreenContextAsync supports opt-in, masking and graceful errors", async () => {
  const config = { privacy: { readScreen: true, maskSecrets: true } } as ClilyConfig;
  const screen = await loadScreenContextAsync(config, async () => "PS C:\\> token=abc123\r\nPS C:\\> clily \"fix\"");
  assert.equal(screen, "PS C:\\> token=[masked]");
  assert.equal(await loadScreenContextAsync({ privacy: { readScreen: false, maskSecrets: true } } as ClilyConfig, async () => "secret"), "");
  assert.equal(await loadScreenContextAsync(config, async () => { throw new Error("no console"); }), "");
});
