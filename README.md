# Clily

English | [Türkçe](README.tr.md)

`clily` turns natural language into a single shell command, applies mode-aware local safety checks, and lets you run or cancel it.

![Clily command preview and run flow](assets/preview-run.png)

NPM package: `@emiran/clily`
CLI command: `clily`

## Why Clily

- Turn plain English into shell commands
- Keep a local safety layer between the model and your terminal when your selected mode enables it
- Review the generated command before execution
- Reuse local context such as recent shell history and the last command result
- Work across Windows, macOS, and Linux

## Features

- Gemini, Groq, OpenAI, and OpenRouter provider support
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

Clily detects your current shell and asks the model for shell-appropriate commands.

## Install

Requirements: Node.js `>=20.11.0`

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
2. Clily asks the selected model for one shell command.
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

`expert` mode disables local `allowlist`, `warnlist`, and `denylist` enforcement. It is intended for users who explicitly want no local safety gate. The CLI still requires `--run` for direct execution.

Current publish stability note:

- `ai` is pinned to `6.0.175`
- `google-logging-utils` is overridden to `1.1.2`
- `@ai-sdk/provider-utils` is overridden to `4.0.26` for `@ai-sdk/google`, `@ai-sdk/groq`, and `@ai-sdk/openai`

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

- secret-like values can be masked before context is sent to a provider
- shell history can be enabled, limited, or disabled
- the last command result can be reused as local context

## Providers

### Gemini

- Model selection is available during setup

### Groq

- Works best today with `openai/gpt-oss-20b` and `openai/gpt-oss-120b`

### OpenAI

- Defaults to `gpt-4o-mini`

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
