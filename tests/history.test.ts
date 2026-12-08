import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { getCommandHistoryPath } from "../src/config/paths.ts";
import { defaultConfig } from "../src/config/defaults.ts";
import { loadHistoryContext, saveCommandHistory, sanitizeHistoryLine } from "../src/lib/history.ts";
import { loadSessionRecord, saveLastExecution } from "../src/lib/session.ts";
import type { ClilyConfig } from "../src/types.ts";

async function withTempAppData(run: () => Promise<void>): Promise<void> {
  const previousAppData = process.env.APPDATA;
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "clily-history-test-"));
  process.env.APPDATA = tempRoot;

  try {
    await run();
  } finally {
    if (previousAppData === undefined) {
      delete process.env.APPDATA;
    } else {
      process.env.APPDATA = previousAppData;
    }

    await fs.rm(tempRoot, { recursive: true, force: true });
  }
}

function createConfig(overrides: Partial<ClilyConfig> = {}): ClilyConfig {
  return {
    ...defaultConfig,
    ...overrides,
    provider: {
      ...defaultConfig.provider,
      ...overrides.provider
    },
    privacy: {
      ...defaultConfig.privacy,
      ...overrides.privacy
    },
    history: {
      ...defaultConfig.history,
      ...overrides.history
    },
    safety: {
      ...defaultConfig.safety,
      ...overrides.safety
    }
  };
}

test("loadHistoryContext uses local command history for cmd", async () => {
  await withTempAppData(async () => {
    const config = createConfig({
      shell: "cmd",
      history: { historyLimit: 5 }
    });

    await saveCommandHistory(config, "dir");
    await saveCommandHistory(config, "git status");

    const history = await loadHistoryContext(config);

    assert.deepEqual(history, ["dir", "git status"]);
  });
});

test("saveCommandHistory masks secrets and dedupes adjacent commands", async () => {
  await withTempAppData(async () => {
    const config = createConfig({
      shell: "cmd",
      history: { historyLimit: 5 },
      privacy: {
        maskSecrets: true,
        sendHistory: true
      }
    });

    await saveCommandHistory(config, "set API_KEY=super-secret-value");
    await saveCommandHistory(config, "set API_KEY=super-secret-value");
    await saveCommandHistory(config, "echo done");

    const raw = await fs.readFile(getCommandHistoryPath(), "utf8");
    const history = await loadHistoryContext(config);

    assert.equal(raw.includes("super-secret-value"), false);
    assert.deepEqual(history, ["set API_KEY=[masked]", "echo done"]);
  });
});

test("loadHistoryContext loads shell history for powershell and merges it correctly", async () => {
  await withTempAppData(async () => {
    const config = createConfig({
      shell: "powershell",
      history: { historyLimit: 4 }
    });

    const psHistoryDir = path.join(process.env.APPDATA!, "Microsoft", "Windows", "PowerShell", "PSReadLine");
    await fs.mkdir(psHistoryDir, { recursive: true });
    const psHistoryFile = path.join(psHistoryDir, "ConsoleHost_history.txt");
    await fs.writeFile(psHistoryFile, "echo 1\necho 2\necho 3\n", "utf8");

    await saveCommandHistory(config, "clily-run-1");

    const history = await loadHistoryContext(config);

    assert.deepEqual(history, ["clily-run-1", "echo 1", "echo 2", "echo 3"]);
  });
});


test("shared masking covers command and output secret forms", async () => {
  const examples = [
    ["clily config set provider.apiKey sk-example", "sk-example"],
    ["$env:GITHUB_PAT='ghp_example'", "ghp_example"],
    ["tool --password value", "value"],
    ["PASSWORD=value", "value"],
    ...["sk-example", "ghp_example", "github_pat_example", "gsk_example", "AIzaexample"].map((value) => [`echo ${value}`, value])
  ];
  await withTempAppData(async () => {
    const config = createConfig();
    for (const [command, secret] of examples) {
      assert.ok(!sanitizeHistoryLine(command).includes(secret));
      await saveCommandHistory(config, command);
      await saveLastExecution(config, { command, shell: "cmd", exitCode: 0, stdout: command, stderr: command, executedAt: "now" });
      const session = await loadSessionRecord(config);
      assert.ok(session);
      assert.ok(!JSON.stringify(session).includes(secret));
      assert.ok(!(await fs.readFile(getCommandHistoryPath(), "utf8")).includes(secret));
    }
    const unmasked = createConfig({ privacy: { maskSecrets: false, sendHistory: true } });
    await saveLastExecution(unmasked, { command: "PASSWORD=value", shell: "cmd", exitCode: 0, stdout: "PASSWORD=value", stderr: "", executedAt: "now" });
    assert.equal((await loadSessionRecord(unmasked))?.command, "PASSWORD=value");
  });
});
