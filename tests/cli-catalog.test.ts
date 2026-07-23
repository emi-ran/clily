import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizeConfigPath,
  validateGeneratedClilyCommand
} from "../src/lib/cli-catalog.ts";
import { parseLocalClilyIntent } from "../src/lib/clily-intent.ts";

test("normalizeConfigPath accepts canonical paths and language aliases", () => {
  assert.equal(normalizeConfigPath("lang"), "lang");
  assert.equal(normalizeConfigPath("language"), "lang");
  assert.equal(normalizeConfigPath("locale"), "lang");
  assert.equal(normalizeConfigPath("unknown"), undefined);
});

test("validateGeneratedClilyCommand repairs language aliases", () => {
  assert.deepEqual(
    validateGeneratedClilyCommand("clily config set language tr"),
    {
      command: "clily config set lang tr",
      corrected: true
    }
  );
});

test("validateGeneratedClilyCommand rejects unsupported config paths", () => {
  const result = validateGeneratedClilyCommand("clily config set theme dark");

  assert.match(result.error ?? "", /Unsupported Clily config path/);
});

test("parseLocalClilyIntent recognizes Turkish language changes", () => {
  assert.deepEqual(
    parseLocalClilyIntent("dili Türkçe yap Clily'nin"),
    { kind: "set-language", value: "tr" }
  );
});

test("parseLocalClilyIntent recognizes settings and mode requests", () => {
  assert.deepEqual(
    parseLocalClilyIntent("Clily ayarlarını aç"),
    { kind: "open-settings" }
  );
  assert.deepEqual(
    parseLocalClilyIntent("Clily modunu expert yap"),
    { kind: "set-mode", value: "expert" }
  );
});

test("parseLocalClilyIntent ignores unrelated Clily questions", () => {
  assert.equal(parseLocalClilyIntent("Clily expert mod nedir?"), undefined);
});
