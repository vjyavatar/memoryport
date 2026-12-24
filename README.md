# MemoryPort

MemoryPort is a local command-line tool that reads AI chat exports and writes portable memory files other assistants and coding agents can load.

One command inspects a ChatGPT, Claude, or Gemini export, merges several exports, removes duplicate notes, redacts obvious secrets and personal identifiers, and shows a preview. Nothing is written until you pass `--write`.

MemoryPort makes no network calls, sends no telemetry, and does not upload export data.

## Navigation guide

- [Install](docs/install.md)
- [Supported sources](docs/sources.md)
- [Supported targets](docs/targets.md)
- [Commands](docs/commands.md)
- [Privacy and redaction](docs/privacy.md)
- [Examples](docs/examples.md)
- [Project layout](docs/layout.md)
- [Contributing](CONTRIBUTING.md)
- [License](LICENSE)

## Quick start

```bash
npm install
npm run build
node dist/cli.js preview ./path/to/export.zip
node dist/cli.js convert ./path/to/export.zip --write --out ./memoryport-out
```

After this package is published to npm, the same CLI is intended to run as:

```bash
npx memoryport preview ./path/to/export.zip
npx memoryport convert ./path/to/export.zip --write
```

This repository does not publish the package.

Default behavior is a dry run. Review the preview and the redaction report, then re-run with `--write`.

## What it does

1. Detects ChatGPT, Claude, Gemini, generic JSON, or Markdown inputs from a ZIP, folder, or file.
2. Rebuilds conversations from the observed export layout.
3. Collects saved memories when the export contains a recognized memory file, and also keeps short preference sentences from user messages.
4. Merges multiple inputs and drops duplicate conversations and memory notes.
5. Redacts API keys, tokens, passwords, emails, and phone numbers, then reports counts only.
6. Writes portable `MEMORY.md` and `AGENTS.md` files, plus Claude Code, Codex, OpenClaw, and Hermes layouts.

## Support status

Vendor help pages document how to download an export. They do not publish a formal JSON schema. MemoryPort labels those readers as observed export layouts. Generic JSON and Markdown importers are labeled generic. Target writers follow public product docs or public source, with the exact limits listed in [Supported targets](docs/targets.md).

## License

MIT. See [LICENSE](LICENSE).
