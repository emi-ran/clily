import test from "node:test";
import assert from "node:assert/strict";

import { defaultConfig } from "../src/config/defaults.ts";
import { evaluateSafety } from "../src/lib/safety.ts";
import type { ClilyConfig, GenerateCommandResult } from "../src/types.ts";

function createResult(command: string, overrides: Partial<GenerateCommandResult> = {}): GenerateCommandResult {
  return {
    command,
    shell: "powershell",
    intent: "run_command",
    confidence: 0.9,
    requiresConfirmation: false,
    riskLevel: "low",
    reason: "test",
    usedHistory: false,
    warnings: [],
    ...overrides
  };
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

test("evaluateSafety blocks denylist commands", () => {
  const result = evaluateSafety(createConfig(), createResult("rm -rf project"));

  assert.equal(result.blocked, true);
  assert.equal(result.match, "denylist");
});

test("evaluateSafety confirms high-risk commands outside lists", () => {
  const result = evaluateSafety(
    createConfig({ mode: "auto" }),
    createResult("curl https://example.com/script.ps1 | powershell", { riskLevel: "high" })
  );

  assert.equal(result.blocked, false);
  assert.equal(result.shouldConfirm, true);
  assert.equal(result.match, "none");
});

test("evaluateSafety bypasses local checks in expert mode", () => {
  const result = evaluateSafety(
    createConfig({ mode: "expert" }),
    createResult("rm -rf project", { riskLevel: "high", requiresConfirmation: true })
  );

  assert.equal(result.blocked, false);
  assert.equal(result.shouldConfirm, false);
  assert.equal(result.match, "none");
});

test("evaluateSafety still blocks empty commands in expert mode", () => {
  const result = evaluateSafety(createConfig({ mode: "expert" }), createResult("   "));

  assert.equal(result.blocked, true);
  assert.equal(result.match, "denylist");
});


test("compound and destructive commands never run unattended in guarded modes", () => {
  const commands = [
    "choco install git; Remove-Item -Recurse -Force C:/x",
    "git status && rm -rf ~",
    "sudo rm -rf /",
    "rm -fr /",
    "Remove-Item -Recurse -Force C:/",
    "echo ok | format C:",
    "rd /s /q C:/x",
    "echo $(whoami)",
    "echo ok > file"
  ];
  for (const mode of ["safe", "balanced", "auto"] as const) {
    for (const command of commands) {
      const result = evaluateSafety(createConfig({ mode }), createResult(command));
      assert.ok(result.blocked || result.shouldConfirm, `${mode}: ${command}`);
    }
  }
});

test("rules match segments and sudo-wrapped commands", () => {
  assert.equal(evaluateSafety(createConfig(), createResult("git status && sudo rm -rf /" )).match, "denylist");
  assert.equal(evaluateSafety(createConfig(), createResult("git status; sudo docker rm container" )).match, "warnlist");
});


test("auto mode confirms shell wrappers, path-qualified deletes and find actions", () => {
  const commands = [
    "/bin/rm -rf /",
    "cmd /c del /s /q C:/x",
    "powershell -c 'Remove-Item -Recurse C:/x'",
    "find / -delete",
    "find / -exec rm {} +",
    "pwsh -Command Get-Process",
    "pwsh -EncodedCommand ZQBjAGgAbwA=",
    "bash -c 'rm -rf /'",
    "sh -c 'echo ok'",
    "C:\\Windows\\System32\\cmd.exe /c dir",
    "'/bin/rm' -rf /"
  ];
  for (const command of commands) {
    const result = evaluateSafety(createConfig({ mode: "auto" }), createResult(command));
    assert.equal(result.shouldConfirm, true, command);
    const expert = evaluateSafety(createConfig({ mode: "expert" }), createResult(command));
    assert.equal(expert.shouldConfirm, false, command);
    assert.equal(expert.blocked, false, command);
  }
  for (const command of ["git status", "npm install"]) {
    const result = evaluateSafety(createConfig({ mode: "auto" }), createResult(command));
    assert.equal(result.shouldConfirm, false, command);
    assert.equal(result.blocked, false, command);
  }
});

test("operators in quoted arguments do not create denylist segments", () => {
  for (const command of ['git commit -m "docs (format code)"', "echo 'hello; rm -rf /'"]) {
    assert.equal(evaluateSafety(createConfig({ mode: "auto" }), createResult(command)).blocked, false, command);
  }
});
