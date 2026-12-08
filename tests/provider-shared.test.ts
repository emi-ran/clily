import http from "node:http";
import { createOpenAI } from "@ai-sdk/openai";
import { generateCommandWithModel } from "../src/lib/provider-shared.ts";
import test from "node:test";
import assert from "node:assert/strict";

import { buildSystemPrompt, parseCommandResultText } from "../src/lib/provider-prompt.ts";

test("parseCommandResultText accepts fenced valid JSON", () => {
  const parsed = parseCommandResultText("```json\n{\"command\":\"node -v\",\"shell\":\"powershell\"}\n```") as {
    command: string;
    shell: string;
  };

  assert.equal(parsed.command, "node -v");
  assert.equal(parsed.shell, "powershell");
});

test("parseCommandResultText repairs unquoted keys and single quotes", () => {
  const parsed = parseCommandResultText("{command: 'node -v', shell: 'powershell',}") as {
    command: string;
    shell: string;
  };

  assert.equal(parsed.command, "node -v");
  assert.equal(parsed.shell, "powershell");
});

test("buildSystemPrompt blocks destructive commands outside expert mode", () => {
  const prompt = buildSystemPrompt("balanced");

  assert.match(prompt, /unsafe, destructive/i);
  assert.match(prompt, /never generate intentionally harmful, destructive/i);
});

test("buildSystemPrompt relaxes destructive blocking in expert mode", () => {
  const prompt = buildSystemPrompt("expert");

  assert.doesNotMatch(prompt, /unsafe, destructive/i);
  assert.doesNotMatch(prompt, /never generate intentionally harmful, destructive/i);
  assert.match(prompt, /generate the best matching command even when it is destructive or high risk/i);
});

test("buildSystemPrompt includes the canonical Clily command reference", () => {
  const prompt = buildSystemPrompt("balanced");

  assert.match(prompt, /clily settings/);
  assert.match(prompt, /Valid config paths: lang, mode/);
  assert.match(prompt, /Use `lang`, never `language` or `locale`/);
});

test("generation stops with a clear message when the server never answers", async () => {
  const server = http.createServer(() => {});
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const client = createOpenAI({ apiKey: "k", baseURL: `http://127.0.0.1:${(server.address() as { port: number }).port}/v1` });

  try {
    await assert.rejects(
      () => generateCommandWithModel({
        model: client.chat("m"),
        providerLabel: "Test",
        mode: "balanced",
        context: { request: "x", os: "linux", shell: "bash", history: [], lang: "en" },
        timeoutMs: 500
      }),
      /Test did not respond within 0.5 seconds/
    );
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
