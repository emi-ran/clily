# Clily

English | [Türkçe](README.tr.md)

**Mistyped a command? Say `clily "fix that"`.** `clily` turns plain language into a shell command for PowerShell, CMD, bash and zsh, shows it to you, and runs it when you say so. On Windows it can also read what is on your terminal screen, so you do not have to copy the error.

```text
C:\>gti status
'gti' is not recognized as an internal or external command

C:\>clily "fix that command"
  git status        <- review it, then run or cancel
```

```bash
npm install -g @emiran/clily
clily setup
```

Screen reading is Windows only and off by default, because whatever is visible gets sent to your model provider (see [Privacy](#privacy-and-secret-storage)):

```bash
clily config set privacy.readScreen true
```

![Clily command preview and run flow](assets/preview-run.png)

NPM package: `@emiran/clily`
CLI command: `clily`

## Why Clily

- **Fix and explain errors** from what is on screen (Windows) or from the last command it ran
- **Follow up naturally:** recent exchanges and command output are remembered
- **Ask questions too:** "what does git rebase do" gets an answer, not a command
- **Stay in control:** preview before running, with local safety checks unless you pick `expert` mode
- **Bring your own model:** Gemini, Groq, OpenAI, OpenRouter, or any OpenAI compatible API
- **English and Turkish** interface

## Features

- Interactive setup wizard
- Safety modes: `safe`, `balanced`, `auto`, `expert`
- Local `allowlist`, `warnlist`, and `denylist`
- Secure local API key storage
- Config management from the CLI
- Config health check with `clily config doctor`
- Terminal UI with readable previews and confirmations

## Platform Support

- Windows: PowerShell and CMD
- macOS: bash and zsh
- Linux: bash and zsh

Clily detects your current shell at runtime and asks the model for shell-appropriate commands. On Windows it checks the parent process chain; if detection fails, it uses the saved shell. Existing saved shell values cannot distinguish setup detection from `config set shell`, so a detected shell takes precedence over either.

## Install

Requirements: Node.js `>=22.22.2`

```bash
npm install -g @emiran/clily
```

Clily checks npm for a newer version at most once every 24 hours without delaying
normal commands. If an update is found, it shows a one-time notice on the next
interactive run with the update command. Disable the check with
`CLILY_DISABLE_UPDATE_CHECK=1`.

## Quick Start

Run setup first:

```bash
clily --setup
```

You can also run setup again later with:

```bash
clily setup
```

![Clily setup flow](assets/setup-flow.png)

For day-to-day changes, open the interactive settings menu and use the arrow keys:

```bash
clily settings
```

Then try a few prompts:

```bash
clily "show git status"
clily "check whether Ruby is installed"
clily "list running Docker containers"
```

If local rules allow it, you can also run directly:

```bash
clily "show Node.js version" --run
```

`--run` tells Clily to execute the generated command when your safety mode allows it.

## How It Works

1. You write a natural-language request.
2. Clily asks the selected model for one shell command. Chat and general questions are answered directly, with nothing to run.
3. The command is evaluated with the active safety mode and local safety rules.
4. Clily shows a preview with command, risk, and reason.
5. You can run, edit, copy, or cancel the command. Edited commands are checked again before execution.

Requests about Clily itself, such as changing its language or safety mode, are handled locally instead of being guessed by the model. Generated `clily config` commands are also checked against Clily's supported command catalog before they can run.

## Safety Model

Clily uses three local rule groups:

- `allowlist`: trusted commands
- `warnlist`: commands that should require confirmation
- `denylist`: commands that should be blocked

Safety modes:

Without `--run`, every mode still shows the preview action menu. The selected mode controls local safety enforcement and whether `--run` may skip confirmation.

- `safe`: always ask before running, including when `--run` is supplied
- `balanced`: with `--run`, allow trusted allowlist commands to run directly; confirm others
- `auto`: with `--run`, run low-risk commands unless a local rule blocks them
- `expert`: bypass local safety checks and ask the model for raw commands; without `--run`, still ask

In guarded modes, shell operators, shell wrappers, find delete/exec actions, and common destructive commands (including path-qualified executables) require confirmation unless a denylist rule blocks them. Rules are checked against command segments and common privilege prefixes; this is a heuristic, not a shell parser.

`expert` mode disables local `allowlist`, `warnlist`, and `denylist` enforcement. It is intended for users who explicitly want no local safety gate. The CLI still requires `--run` for direct execution.

Manage rules from the CLI:

```bash
clily safety allow list
clily safety allow add "git status"
clily safety warn add "docker rm *"
clily safety deny add "rm -rf *"
```

## Configuration

Use the interactive settings menu for normal configuration:

```bash
clily settings
```

It lets you change the language, provider and model, safety mode, privacy and history behavior, and local safety rules.

The `config` commands remain available for scripts and automation:

```bash
clily config show
clily config path
clily config doctor
clily config set mode safe
clily config set mode balanced
clily config set mode auto
clily config set mode expert
clily config set provider.name groq
clily config set provider.model openai/gpt-oss-20b
clily config set provider.apiKey YOUR_KEY
```

`language` and `locale` are accepted as friendly aliases for the canonical `lang` setting path.
`clily config doctor` checks for common setup, config, and API key problems.

![Clily config overview](assets/config-overview.png)

## Privacy And Secret Storage

- secret-like values can be masked before history and session data are stored or sent to a provider; masking is heuristic
- the last 10 exchanges from the past 24 hours are kept in `conversation.json` next to the config so follow-up questions work; turning history sending off disables this
- optional, off by default (`privacy.readScreen`, Windows only): clily reads the text currently visible in the terminal and sends it with the request, so you can say "fix that command"; masking is heuristic, so anything on screen may reach the provider
- API keys are encrypted locally with a key derived from machine and user information; this does not protect them from programs running as the same user
- shell history can be enabled, limited, or disabled
- the last command result can be reused as local context

## Providers

There is no default model: you choose one during setup.

### Gemini

- Model selection is available during setup

### Groq

- Works best today with `openai/gpt-oss-20b` and `openai/gpt-oss-120b`

### OpenAI

- Model selection is available during setup

### OpenAI compatible (custom address)

Use this for 9router, Ollama, LM Studio, or your own proxy. Setup asks for the
address (for example `http://localhost:11434/v1`), an optional API key, and the
model. Changing the address clears the saved key.

```bash
clily config set provider.name custom
clily config set provider.baseUrl http://localhost:11434/v1
clily config set provider.model YOUR_MODEL
```

### OpenRouter

- Model selection is available during setup

## Documentation

- [Turkish README](README.tr.md)
- [Contributing Guide](CONTRIBUTING.md)

## Development

For local development:

```bash
npm install
npm run check
npm run build
npm run test
npm run dev -- --setup
```

Package preflight:

```bash
npm pack
```

## Contributing

Issues and pull requests are welcome.

- Bug reports and feature requests: use GitHub Issues
- Code contributions: open a pull request
- Before opening a PR, run:

```bash
npm run check
npm run build
npm run test
```

More details: [CONTRIBUTING.md](CONTRIBUTING.md)

## Support

If something looks wrong or confusing:

- open an issue for bugs or unexpected behavior
- open an issue for docs or setup problems
- include your platform, shell, provider, and the command you ran when possible

## License

[MIT](LICENSE)
