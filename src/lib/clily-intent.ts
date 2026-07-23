import type { SafetyMode } from "../types.js";

export type LocalClilyIntent =
  | { kind: "open-settings" }
  | { kind: "set-language"; value: "en" | "tr" }
  | { kind: "set-mode"; value: SafetyMode };

export function parseLocalClilyIntent(request: string): LocalClilyIntent | undefined {
  const normalized = normalizeRequest(request);
  if (!/\bclily\b/.test(normalized)) {
    return undefined;
  }

  const requestsChange = /\b(ac|ayarla|degistir|gec|goster|open|set|switch|yap|yapilandir)\b/.test(normalized);
  if (!requestsChange) {
    return undefined;
  }

  if (/\b(dil\w*|language|locale)\b/.test(normalized)) {
    if (/\b(turkce|turkish|tr)\b/.test(normalized)) {
      return { kind: "set-language", value: "tr" };
    }
    if (/\b(english|ingilizce|en)\b/.test(normalized)) {
      return { kind: "set-language", value: "en" };
    }
  }

  if (/\b(mod\w*|mode)\b/.test(normalized)) {
    const mode = findMode(normalized);
    if (mode) {
      return { kind: "set-mode", value: mode };
    }
  }

  if (/\b(ayar\w*|config|model\w*|provider|saglayici\w*|settings|yapilandirma)\b/.test(normalized)) {
    return { kind: "open-settings" };
  }

  return undefined;
}

function findMode(request: string): SafetyMode | undefined {
  if (/\b(expert|uzman)\b/.test(request)) {
    return "expert";
  }
  if (/\b(balanced|dengeli)\b/.test(request)) {
    return "balanced";
  }
  if (/\b(auto|automatic|otomatik)\b/.test(request)) {
    return "auto";
  }
  if (/\b(safe|guvenli)\b/.test(request)) {
    return "safe";
  }

  return undefined;
}

function normalizeRequest(request: string): string {
  return request
    .toLocaleLowerCase("tr-TR")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[ıİ]/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9.]+/g, " ")
    .trim();
}
