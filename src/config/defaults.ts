import type { ClilyConfig } from "../types.js";

export const defaultConfig: ClilyConfig = {
  lang: "en",
  mode: "balanced",
  provider: {
    name: "gemini",
    model: ""
  },
  providers: {
    gemini: {
      model: ""
    },
    groq: {
      model: ""
    },
    openai: {
      model: ""
    },
    openrouter: {
      model: ""
    },
    custom: {
      model: ""
    }
  },
  shell: "unknown",
  privacy: {
    maskSecrets: true,
    sendHistory: true,
    readScreen: false
  },
  history: {
    historyLimit: 20
  },
  safety: {
    allowlist: [
      "git status",
      "npm install",
      "pnpm install",
      "choco install *"
    ],
    warnlist: [
      "winget install *",
      "docker rm *",
      "npm uninstall *"
    ],
    denylist: [
      "rm -rf *",
      "del /f /s *",
      "format *"
    ]
  }
};
