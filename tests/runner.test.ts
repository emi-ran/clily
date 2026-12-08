import { runCommand } from "../src/lib/runner.ts";
import test from "node:test";
import assert from "node:assert/strict";

import { canSkipConfirmationWithForceRun } from "../src/lib/runner.ts";
import type { GenerateCommandResult, SafetyEvaluation } from "../src/types.ts";

function createResult(overrides: Partial<GenerateCommandResult> = {}): GenerateCommandResult {
  return {
    command: "node -v",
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

function createSafety(overrides: Partial<SafetyEvaluation> = {}): SafetyEvaluation {
  return {
    match: "none",
    blocked: false,
    shouldConfirm: true,
    reason: "test",
    ...overrides
  };
}

test("force run does not skip confirmation when the active mode requires it", () => {
  assert.equal(
    canSkipConfirmationWithForceRun(true, createResult({ riskLevel: "low" }), createSafety({ match: "none" })),
    false
  );
});

test("force run skips confirmation for low-risk commands when the active mode allows it", () => {
  assert.equal(
    canSkipConfirmationWithForceRun(
      true,
      createResult({ riskLevel: "low" }),
      createSafety({ match: "allowlist", shouldConfirm: false })
    ),
    true
  );
});

test("force run does not skip confirmation for warnlist commands", () => {
  assert.equal(
    canSkipConfirmationWithForceRun(true, createResult({ riskLevel: "low" }), createSafety({ match: "warnlist", shouldConfirm: true })),
    false
  );
});

test("force run does not skip confirmation for medium risk commands", () => {
  assert.equal(
    canSkipConfirmationWithForceRun(true, createResult({ riskLevel: "medium" }), createSafety({ match: "none", shouldConfirm: true })),
    false
  );
});

test("force run skips confirmation in expert mode because local safety is bypassed", () => {
  assert.equal(
    canSkipConfirmationWithForceRun(true, createResult({ riskLevel: "low" }), createSafety({ match: "none", shouldConfirm: false })),
    true
  );
});

test("cmd keeps Turkish characters and quotes", { skip: process.platform !== "win32" }, async () => {
  const result = await runCommand('echo "İyiyim, teşekkürler ığ"', "cmd");
  assert.equal(result.stdout.trim(), '"İyiyim, teşekkürler ığ"');
});
