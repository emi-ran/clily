# Clily Project Plan

## Vision

`clily` is a CLI assistant that converts natural language into a single shell command, checks it against local safety rules, and then lets the user run or cancel it.

## Product Goals

- Fast command generation from natural language
- OS and shell aware output
- Single-line command output only
- Safe execution flow with configurable trust modes
- Optional history-aware correction without leaking secrets
- Configurable setup wizard with provider/model selection

## Current Scope

- Initial providers: Gemini, Groq, OpenAI, OpenRouter
- Initial package target: npm package
- Initial implementation language: TypeScript

## Phases

### Phase 0 - Foundation

- [x] Define MVP behavior and command flow
- [x] Decide config file location and format
- [x] Decide secret storage approach for API keys
- [x] Define structured output schema
- [x] Define allowlist / warnlist / denylist behavior

### Phase 1 - Project Bootstrap

- [x] Initialize TypeScript CLI project
- [x] Add basic test setup
- [ ] Add linting and formatting setup
- [x] Add CLI entry point
- [x] Add argument parsing
- [x] Add basic logging/output helpers

### Phase 2 - Setup Wizard

- [x] Implement first-run detection
- [x] Implement `--setup` command
- [x] Add mode selection (`safe`, `balanced`, `auto`, `expert`)
- [x] Add provider selection
- [x] Add Gemini API key setup
- [x] Fetch and list Gemini models dynamically
- [x] Save and reload config

### Phase 3 - AI Command Generation

- [x] Add OS detection
- [x] Add shell detection
- [x] Add Gemini client integration
- [x] Add structured JSON response parsing
- [x] Add strict system prompt for safe command generation
- [x] Add fallback handling for invalid model output

### Phase 4 - Safety Layer

- [x] Implement command classification
- [x] Implement allowlist matching
- [x] Implement warnlist matching
- [x] Implement denylist matching
- [x] Block empty / ambiguous / unsafe outputs
- [x] Add confirmation prompts based on selected mode

### Phase 5 - Execution Flow

- [x] Show generated command clearly in terminal
- [x] Offer `Run` / `Edit` / `Copy` / `Cancel` interaction
- [x] Add `--run` support
- [x] Add safe execution wrapper
- [x] Capture stdout / stderr for future context use

### Phase 6 - History and Context

- [x] Read shell history from supported shells
- [x] Add `historyLimit` config (default `20`)
- [x] Disable history when `historyLimit=0`
- [x] Mask secrets before sending context to provider
- [x] Add local command history fallback for shells without reliable native history support
- [ ] Add optional history-aware correction flow
- [x] Add support for using previous errors as context

### Phase 7 - Config Management

- [x] Add config display command
- [x] Add config edit/update command
- [x] Add allowlist management command
- [x] Add warnlist management command
- [x] Add denylist management command
- [x] Add privacy settings management
- [x] Add an interactive settings menu for common configuration
- [x] Validate model-generated Clily commands against a canonical command catalog

### Phase 8 - Packaging and Release

- [x] Prepare npm package metadata
- [x] Add build pipeline
- [ ] Test global install flow
- [x] Add README and usage docs
- [x] Publish first package version

## MVP Definition

- [x] `clily --setup` works end-to-end
- [x] User can configure Gemini API key and model
- [x] `clily "..."` returns one command only
- [x] Command is validated by local safety layer
- [x] User can run or cancel from terminal prompt
- [x] History can be enabled, limited, or disabled

## Open Questions

- [x] Where should config live on Windows/macOS/Linux?
- [x] Should API keys be stored in config, env vars, or keychain?
- [ ] Should `auto` mode still force confirmation for warnlist commands?
- [x] How strict should command parsing be when model output is malformed?
- [ ] How much shell-specific behavior should MVP support?

## Bugs

Use this section to track active and resolved issues.

### Active

- [ ] Model filtering may still need tuning as Gemini API capability metadata includes some non-command models that are technically visible via the API.
- [ ] Groq model filtering is currently name-based and may need tuning once real model usage patterns are clearer.
- [ ] OpenRouter model filtering and ranking may need tuning because the live catalog includes many provider and modality variants.
- [ ] Published package install visibility should be rechecked after npm registry propagation with `npm view @emiran/clily version` and a fresh install test.

### Resolved

- [x] Gemini setup model picker initially hid newer models because raw HTTP parsing/filtering did not reflect the official SDK model metadata. Moving to `@google/genai` fixed the main visibility issue.
- [x] Provider responses could fail hard when `riskLevel` came back in an unexpected format. Result normalization now tolerates imperfect provider JSON and falls back safely.
- [x] Raw provider parse and validation failures could leak technical JSON/Zod errors to the CLI. Provider errors are now mapped to user-friendly messages.
- [x] Provider API keys were stored in plaintext config. They are now written to a separate encrypted local secrets file.
- [x] Plaintext `provider.apiKey` fallback in `config.json` kept the old storage path alive. Config loading now rejects plaintext keys and only uses encrypted secret storage.
- [x] Spawning PowerShell and cmd commands on Windows originally caused Turkish or Unicode characters to get corrupted in Node's stdout pipe due to system code page mismatches. Prepending UTF-8 console output encoding overrides fixed the corruption.
- [x] Models could invent unsupported Clily config paths such as `language` or `locale`. Clily now handles common self-settings locally, normalizes known aliases, and rejects unsupported generated config commands.

## Change History

Record notable edits here so a future session can quickly resume.

| Date | Author | Change |
| --- | --- | --- |
| 2026-03-30 | OpenCode | Created initial phased project plan, MVP checklist, bug tracker, and change history sections. |
| 2026-03-30 | OpenCode | Bootstrapped the TypeScript CLI, added config storage, shell and OS detection, Gemini model listing, and a first-run setup wizard. |
| 2026-03-30 | OpenCode | Added Gemini command generation with structured output, local safety evaluation, history loading and masking, and interactive run/cancel execution flow. |
| 2026-03-30 | OpenCode | Migrated Gemini integration to `@google/genai` so setup and generation use the official SDK instead of raw HTTP calls. |
| 2026-03-30 | OpenCode | Simplified Gemini setup back to a single filtered picker and tightened model filtering to hide non-command models like embedding, TTS, and live variants. |
| 2026-03-30 | OpenCode | Added Groq as a second provider, including setup-time provider selection, Groq model listing, and OpenAI-compatible structured command generation. |
| 2026-03-30 | OpenCode | Switched Groq generation to provider-aware structured output handling and added model-aware fallback to avoid schema-related failures on weaker models. |
| 2026-03-30 | OpenCode | Added session execution capture so the last command, exit code, stdout, and stderr are saved and can be reused as future context. |
| 2026-03-30 | OpenCode | Added `config` and `safety` commands for updating settings and rules, plus clearer CLI help text with examples. |
| 2026-03-30 | OpenCode | Added `README.md` and `NEXT_SESSION.md` so the project can be resumed easily in a future chat. |
| 2026-03-31 | OpenCode | Normalized provider command results so malformed `riskLevel` values no longer crash generation and instead fall back to safe defaults. |
| 2026-03-31 | OpenCode | Added user-friendly provider error mapping so malformed JSON, auth issues, rate limits, and network failures show readable CLI messages. |
| 2026-03-31 | OpenCode | Moved provider API keys out of `config.json` into an encrypted local secrets file and added a first automated test suite with `npm run test`. |
| 2026-03-31 | OpenCode | Removed plaintext API key fallback from `config.json`; config loading now requires encrypted secret storage only. |
| 2026-03-31 | OpenCode | Added `clily config doctor` to inspect config health, plaintext key mistakes, and encrypted secret availability. |
| 2026-03-31 | OpenCode | Polished CLI output with shared terminal UI helpers and improved setup, preview, and config presentation. |
| 2026-03-31 | OpenCode | Added local command history fallback so command context still works when shell-native history is unavailable or limited. |
| 2026-03-31 | OpenCode | Updated `--run` behavior so low-risk commands in balanced mode can skip confirmation unless warnlist, denylist, or blocked rules apply. |
| 2026-03-31 | OpenCode | Prepared the package for npm release with scoped metadata, clean builds, `prepack` validation, and release docs including English and Turkish READMEs plus `CONTRIBUTING.md`. |
| 2026-03-31 | OpenCode | Switched the package scope to `@emiran` after confirming the npm account name and published the first public package version. |
| 2026-03-31 | OpenCode | Reworked provider generation around AI SDK adapters with lazy-loaded Gemini, Groq, and OpenRouter support plus provider-specific saved model defaults in setup. |
| 2026-03-31 | OpenCode | Added OpenAI as a first-class provider with live model listing, setup support, and provider-specific saved model defaults. |
| 2026-03-31 | OpenCode | Improved setup UX with placeholder-style saved API keys, select-based boolean prompts, and provider API key validation before falling back on models. |
| 2026-03-31 | OpenCode | Added near-JSON repair for malformed provider text responses and kept the related publish cleanup changes (`*.tgz` ignore, no source maps) as unreleased local follow-up work for the next publish. |
| 2026-04-04 | OpenCode | Added a cached npm update checker with a non-blocking startup refresh, one-time version notices, `CLILY_DISABLE_UPDATE_CHECK`, and README/test coverage. |
| 2026-05-06 | OpenCode | Expanded CLI help text to show safety mode values, config set examples, and rule behavior directly in `--help` output. |
| 2026-05-06 | OpenCode | Added `expert` mode to bypass local safety gating, request raw commands from providers, and document previously hidden mode behavior in help/setup/docs. |
| 2026-05-06 | OpenCode | Hardened publish readiness by pinning the `ai` runtime, overriding broken `google-logging-utils`, isolating provider prompt helpers for tests, and adding local type shims for packages shipping incomplete declarations. |
| 2026-05-06 | OpenCode | Fixed runtime package resolution for Groq, Google, and OpenAI adapters by overriding their broken `@ai-sdk/provider-utils` dependency to `4.0.26`. |
| 2026-06-18 | Antigravity | Fixed shell history merging order in `loadHistoryContext` so that the most recent shell commands are not discarded when sliced to `historyLimit`. |
| 2026-06-18 | Antigravity | Refactored session context formatting to send structured last execution records instead of loose numbered items, helping the LLM accurately resolve error corrections (like 405 Method Not Allowed fixes). |
| 2026-06-18 | Antigravity | Updated system prompt instructions to handle informational questions and conversational requests by generating an `echo`/`Write-Output` command rather than blocking with an empty command. |
| 2026-06-18 | Antigravity | Added multi-language (i18n) support for English and Turkish across all command helps, wizard setup steps, local rules notifications, and LLM output directives. |
| 2026-06-18 | Antigravity | Prepend UTF-8 output encoding commands for Windows PowerShell and cmd shells in `runCommand` to prevent Unicode character corruption. |
| 2026-06-19 | Antigravity | Switched spawned PowerShell execution in `runCommand` to use base64-encoded `-EncodedCommand` parameters, resolving command-line character translation and pipe encoding bugs for Turkish/Unicode on Windows. |
| 2026-07-23 | Codex | Added a localized interactive settings menu, simplified help output, local Clily settings intents, canonical self-command validation, and run/edit/copy/cancel preview actions. |
| 2026-07-23 | Codex | Clarified safety mode versus `--run` behavior, made Safe confirmation strict, fixed Turkish mode labels, and added Back navigation to settings submenus. |
| 2026-07-23 | Codex | Prepared the backward-compatible settings and CLI improvements as version `0.3.0`, localized the cached npm update notice, and refreshed release documentation. |
| 2026-12-08 | Claude | Added the custom OpenAI compatible provider, removed default models, and removed the `@ai-sdk/provider-utils` overrides that broke the OpenAI adapter after the audit fix. |
| 2026-12-08 | Claude | Upgraded every dependency to its latest major, raised the Node requirement to `>=22.22.2`, removed overrides and type shims, and set version `0.4.0`. |
| 2026-12-08 | Claude | Chat and knowledge questions are answered directly without a command; added a waiting spinner on stderr. |
| 2026-12-08 | Claude | Added short conversation memory for follow-up questions and wrapped, marked terminal output for direct answers. |
| 2026-12-08 | Claude | Added opt-in terminal screen context (`privacy.readScreen`), kept command output in conversation memory, and clipped long output from the middle. |
| 2026-12-08 | Claude | Added `clily -v, --version`. |
| 2026-12-09 | Claude | A keyless custom provider is no longer shown as a missing or stored API key; unset models show `-`. Refreshed README screenshots. |

## Notes

- Keep this file updated as implementation decisions become final.
- When a bug is fixed, move it from `Active` to `Resolved` with a short note.
- Add a new row to `Change History` for meaningful project updates.

| 2026-12-08 | Codex | Hardened guarded safety checks, shared history/session secret masking, runtime shell detection, and updated dependencies for 0.3.1. |
