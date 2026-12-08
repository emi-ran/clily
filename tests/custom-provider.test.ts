import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import { createConfig, loadConfig, saveConfig, updateConfigValue } from "../src/config/store.ts";
import { generateCommand, listProviderModels } from "../src/lib/provider.ts";

async function withTempHome(run: () => Promise<void>): Promise<void> {
  const names = ["APPDATA", "XDG_CONFIG_HOME", "HOME"] as const;
  const previous = names.map((name) => process.env[name]);
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "clily-custom-"));
  for (const name of names) process.env[name] = tempRoot;

  try {
    await run();
  } finally {
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
}

test("custom provider lists models and generates a command without an API key", async () => {
  const seen: string[] = [];
  const server = http.createServer((request, response) => {
    seen.push(`${request.method} ${request.url}`);
    response.setHeader("content-type", "application/json");
    if (request.url === "/v1/models") {
      response.end(JSON.stringify({ data: [{ id: "local-model" }] }));
      return;
    }

    const content = JSON.stringify({
      command: "git status", answer: "", shell: "bash", intent: "run_command", confidence: 0.9,
      requiresConfirmation: false, riskLevel: "low", reason: "ok", usedHistory: false, warnings: []
    });
    response.end(JSON.stringify({
      id: "1", object: "chat.completion", created: 0, model: "local-model",
      choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }
    }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`;

  try {
    const models = await listProviderModels("custom", "", baseUrl);
    assert.deepEqual(models.map((model) => model.name), ["local-model"]);

    const config = createConfig({
      provider: { name: "custom", model: "local-model" },
      providers: { custom: { model: "local-model", baseUrl } }
    });
    const result = await generateCommand(config, {
      request: "status", os: "linux", shell: "bash", history: [], lang: "en"
    });

    assert.equal(result.command, "git status");
    assert.deepEqual(seen, ["GET /v1/models", "POST /v1/chat/completions"]);
  } finally {
    server.close();
  }
});

test("changing the custom address drops the stored key", async () => {
  await withTempHome(async () => {
    await saveConfig(createConfig({
      provider: { name: "custom", model: "m", apiKey: "key-for-first-address" },
      providers: { custom: { model: "m", baseUrl: "https://first.example/v1" } }
    }));

    await updateConfigValue("provider.baseUrl", "https://first.example/v1/");
    assert.equal((await loadConfig()).provider.apiKey, "key-for-first-address");

    await updateConfigValue("provider.baseUrl", "https://second.example/v1");
    const loaded = await loadConfig();
    assert.equal(loaded.providers.custom.baseUrl, "https://second.example/v1");
    assert.ok(!loaded.provider.apiKey);
  });
});

test("a fresh config has no model and generation asks for one", async () => {
  const config = createConfig({ provider: { name: "openai", model: "", apiKey: "k" } });
  await assert.rejects(
    () => generateCommand(config, { request: "x", os: "linux", shell: "bash", history: [], lang: "en" }),
    /No model selected/
  );
});
