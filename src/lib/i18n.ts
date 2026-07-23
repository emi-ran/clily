import { en } from "../locales/en.js";
import { tr } from "../locales/tr.js";
import type { LocaleType } from "../locales/en.js";

let currentLang: "en" | "tr" = "en";

export function setLanguage(lang: "en" | "tr"): void {
  currentLang = lang;
}

export function getLanguage(): "en" | "tr" {
  return currentLang;
}

export function getLocale(): LocaleType {
  return currentLang === "tr" ? tr : en;
}

export function translate(text: string, params?: Record<string, string | number>): string {
  if (!params) {
    return text;
  }

  let result = text;
  for (const [key, value] of Object.entries(params)) {
    result = result.replace(new RegExp(`{${key}}`, "g"), String(value));
  }

  return result;
}
