# Next Session Handoff

Use this file to quickly resume work on `clily` in a new chat.

## Current Project State

- Package metadata is prepared for the `0.4.0` npm release
- Core CLI is working
- Setup wizard is working
- Provider generation now uses AI SDK adapters with lazy-loaded provider modules
- Gemini, Groq, OpenAI, OpenRouter, and a custom OpenAI compatible address are supported; there is no default model
- Local safety layer is working, with `expert` mode intentionally bypassing local rule enforcement
- Config and safety management commands are implemented
- Root help now shows safety mode values and richer config examples
- `expert` mode now bypasses local safety checks and relaxes destructive blocking in provider prompts
- dependencies are on their latest majors (Node `>=22.22.2`); no version overrides or type shims
- Last command execution is stored and reused as context
- API keys are stored in an encrypted local secrets file
- Basic test setup is now available via `npm run test`
- Plaintext `provider.apiKey` in `config.json` is intentionally rejected
- A localized cached npm update check runs in the background and can be disabled with `CLILY_DISABLE_UPDATE_CHECK=1`

## Important Files

- `PROJECT_PLAN.md` - roadmap, bugs, change history
- `README.md` - user/developer documentation
- `src/index.ts` - main CLI command tree
- `src/setup.ts` - setup wizard
- `src/lib/gemini.ts` - Gemini provider adapter and live model listing
- `src/lib/groq.ts` - Groq provider adapter and live model listing
- `src/lib/openai.ts` - OpenAI provider adapter and live model listing
- `src/lib/openrouter.ts` - OpenRouter provider adapter and live model listing
- `src/lib/provider.ts` - provider dispatch
- `src/lib/provider-prompt.ts` - prompt and JSON-repair helpers used by provider generation and tests
- `src/lib/provider-shared.ts` - shared AI SDK generation flow
- `src/lib/safety.ts` - local safety evaluation
- `src/lib/runner.ts` - run/cancel and command execution
- `src/lib/history.ts` - shell history loading
- `src/lib/session.ts` - last execution capture
- `src/lib/update.ts` - cached npm update check and notice formatting
- `src/config/store.ts` - config load/save/update logic
- `src/config/secrets.ts` - encrypted API key storage

## Commands To Know

```bash
npm install
npm run check
npm run build
npm run test
npm run dev -- --setup
npm run dev -- "git status"
npm run dev -- --help
```

## What Already Works

- natural language to one command
- provider selection in setup
- live model selection in setup with retry, API key validation, and explicit fallback messaging
- safe/balanced/auto/expert modes
- allowlist/warnlist/denylist evaluation
- run/edit/copy/cancel preview actions with safety re-evaluation after edits
- interactive `clily settings` menu for language, provider/model, safety, privacy/history, and local rules
- local handling for obvious Clily language/mode/settings requests
- canonical Clily command catalog shared with provider prompting and generated-command validation
- `config show`
- `config path`
- `config doctor`
- `config set <path> <value>`
- `language` and `locale` aliases for the canonical `lang` path
- `safety allow|warn|deny list|add|remove`
- encrypted provider secret storage
- cached npm update notification with env-based disable switch
- basic unit tests for config storage, safety, and command normalization
- malformed near-JSON provider responses are repaired before final parse when possible

## Recommended Next Work

1. Improve provider model filtering and ranking, especially for OpenRouter
2. Add keychain-backed secret storage as an optional upgrade path
3. Add better context selection for prompts like "komutun doğrusunu yaz"
4. Expand automated test coverage around provider adapters and setup flow
5. Consider exposing update-check settings in config if users ask for more control than the env flag

## Known Issues / Watchouts

- Some providers may still return imperfect structured output, so text fallback remains important
- OpenRouter model metadata is broad and may need more filtering/ranking over time
- Shell history behavior can differ by shell and may not always reflect the very latest command instantly

## Suggested Prompt For The Next Chat

```text
Clily repo klasorunde projeye devam edelim. Once `PROJECT_PLAN.md`, `NEXT_SESSION.md` ve `README.md` dosyalarini oku. Sonra mevcut durumu kisaca ozetle ve plandaki bir sonraki mantikli adimi uygula. Kod degisikligi yaparsan `npm run check` ve `npm run build` calistir. Mevcut davranisi bozma, mevcut CLI komut yapisina sadik kal.
```

## Reminder

- Update `PROJECT_PLAN.md` after meaningful changes
- Add a new `Change History` row for important milestones
- Keep docs in sync with actual commands and behavior

## 0.3.1 review fixes

Guarded modes inspect command segments and require confirmation for shell operators, shell wrappers, find delete/exec actions, and common destructive commands including path-qualified executables. Expert remains unchanged. History and session masking share a heuristic; local encryption does not protect against programs running as the same user. Runtime shell detection takes precedence over the indistinguishable saved setup or explicit shell; saved shell is a fallback. `npm audit fix` leaves low-severity provider-utils advisories due to existing pins.
