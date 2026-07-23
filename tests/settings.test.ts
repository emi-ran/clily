import test from "node:test";
import assert from "node:assert/strict";

import { setLanguage } from "../src/lib/i18n.ts";
import { formatModeName } from "../src/setup.ts";

test("formatModeName follows the active interface language", () => {
  setLanguage("tr");
  assert.equal(formatModeName("safe"), "Güvenli");
  assert.equal(formatModeName("expert"), "Uzman");

  setLanguage("en");
  assert.equal(formatModeName("safe"), "Safe");
  assert.equal(formatModeName("expert"), "Expert");
});
