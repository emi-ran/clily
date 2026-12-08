import test from "node:test";
import assert from "node:assert/strict";
import { detectWindowsShellFromAncestors } from "../src/lib/detect.ts";

test("detects the nearest Windows shell independently of PSModulePath", () => {
  assert.equal(detectWindowsShellFromAncestors("node.exe\r\ncmd.exe\r\npowershell.exe"), "cmd");
  assert.equal(detectWindowsShellFromAncestors("node.exe\r\npwsh.exe\r\ncmd.exe"), "powershell");
  assert.equal(detectWindowsShellFromAncestors("explorer.exe"), "unknown");
});
