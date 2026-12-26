# RecallFerry

RecallFerry is a local tool that reads AI chat exports and memory files, then writes memory layouts other assistants and coding agents can load.

This project was formerly called MemoryPort. Existing `memoryport.json` exports still import.

It inspects an export, merges several exports, removes duplicate notes, redacts obvious secrets and personal identifiers, and shows a preview. Nothing is written until you pass `--write`, confirm the guided save, or call the MCP convert tool with `write: true`.

The repository contains:

- the TypeScript CLI in `src/`, which is the default `recallferry` command
- a stdio MCP server, started with `recallferry mcp`
- a hosted remote MCP demo in `hosted/`, which previews only built-in synthetic samples
- the Java Spring Boot CLI in `spring/`, which uses Spring AI only when you explicitly ask for optional enrichment, and which can also host the same MCP tools

The TypeScript CLI and MCP server make no network calls, send no telemetry, and do not upload export data. The Spring CLI follows the same local default. Its optional `--enrich` step sends redacted conversation text to the chat model you configure, and only when you pass that flag.

Public source: [https://github.com/vjyavatar/recallferry](https://github.com/vjyavatar/recallferry)

## Navigation guide

- [Install](docs/install.md)
- [Compatibility matrix](#compatibility-matrix)
- [Get your data out](#get-your-data-out)
- [Supported sources](docs/sources.md)
- [Supported targets](docs/targets.md)
- [Commands](docs/commands.md)
- [MCP server](docs/mcp.md)
- [Spring AI module](docs/spring.md)
- [Privacy and redaction](docs/privacy.md)
- [Examples](docs/examples.md)
- [Project layout](docs/layout.md)
- [Contributing](CONTRIBUTING.md)
- [For organizations](#for-organizations)
- [License](LICENSE)

## Quick start

```bash
npm install
npm run build
node dist/cli.js
node dist/cli.js preview ./path/to/export.zip
node dist/cli.js convert ./path/to/export.zip --all --write --out ./recallferry-out
```

Run `node dist/cli.js` with no arguments in a terminal to start the guided setup. It asks for the export, shows what was detected, asks where the memory should go, shows a preview, and writes files only after you type `yes`.

After this package is published to npm, the same CLI is intended to run as `npx recallferry`. This repository does not publish the package.

Default behavior is a preview. Review the preview and the redaction report, then re-run with `--write`.

## MCP server

Connect an MCP client to the local stdio server:

```bash
node dist/cli.js mcp
```

The server exposes `list_formats`, `inspect_export`, `preview_conversion`, and `convert_memory`. Preview is the default. A write happens only when `convert_memory` is called with `write: true`.

Client setup for Claude Desktop, Cursor, and Claude Code is in [MCP server](docs/mcp.md). The registry manifest `server.json` is prepared for a future publish and is not published from this repository.

A separate remote demo can run from `hosted/`. It is a paste-a-URL Streamable HTTP server for synthetic samples only. Real memory stays on the local stdio server. See [hosted/README.md](hosted/README.md).

Until the package is published, point the client at the local build:

```json
{
  "mcpServers": {
    "recallferry": {
      "command": "node",
      "args": ["/absolute/path/to/recallferry/dist/cli.js", "mcp"]
    }
  }
}
```

Cursor also accepts `"type": "stdio"` in `.cursor/mcp.json`. Claude Code can add the same command with `claude mcp add --transport stdio`.

## Spring AI CLI

The Spring module needs Java 21 or newer. It uses Spring AI 2.1.1 and Spring Boot 4.2.1. Build, test, and run instructions are in [Spring AI module](docs/spring.md).

```bash
mvn -f spring/pom.xml -DskipTests package
java -jar spring/target/recallferry-spring.jar preview ./path/to/export.zip
java -jar spring/target/recallferry-spring.jar mcp
```

Optional enrichment stays off unless you pass `--enrich` and configure a chat model. Enrichment uses whichever Spring AI `ChatModel` is configured. A local Ollama model is supported. See [Spring AI module](docs/spring.md).

## Compatibility matrix

Any supported source can be converted to any supported target. `--all` writes every target.

| Source | How RecallFerry reads it | Verification |
| --- | --- | --- |
| ChatGPT | `conversations.json`, optional observed memory file | observed-export |
| Claude | `conversations.json`, `memories.json`, `projects.json` | observed-export |
| Gemini | Takeout `MyActivity.json` | observed-export |
| Grok | `prod-grok-backend.json` | observed-export |
| Microsoft Copilot | privacy-dashboard CSV | observed-export |
| Perplexity | `conversations-*.json`, or session Markdown as generic text | observed-export |
| DeepSeek | `chat_sessions/*.json`, plus older `conversations.json` | official-docs for v3; observed-export for the older layout |
| Mistral Le Chat / Vibe | `chat-<id>.json` | observed-export |
| Meta AI | JSON or HTML export with `You:` / `Meta AI:` turns | observed-export |
| Pi | `pi-user-history.json` | official-docs |
| Character.AI | unzipped `message.json`, kept as notes because speakers are not recorded | observed-export |
| Cursor and other agents | `.mdc` rules, `AGENTS.md`, and other documented instruction files | official-docs |
| RecallFerry JSON | `recallferry.json`; older `memoryport.json` still imports | RecallFerry format |
| Generic JSON, Markdown, CSV, HTML | fallback importers | generic |

| Target | Files written | Verification |
| --- | --- | --- |
| portable | `MEMORY.md`, `AGENTS.md`, conversation Markdown | RecallFerry format |
| portable-json | `recallferry.json` | RecallFerry format |
| claude-code | `CLAUDE.md` and auto-memory topic files | official-docs |
| codex | `AGENTS.md` and Codex memory handbook files | official-docs |
| openclaw | `AGENTS.md`, `USER.md`, `MEMORY.md`, daily notes | official-docs |
| hermes | `memories/MEMORY.md`, `memories/USER.md` | official-docs |
| cursor | `.cursor/rules/imported-memory.mdc`, `AGENTS.md` | official-docs |
| gemini-cli | `GEMINI.md` | official-docs |
| github-copilot | `.github/copilot-instructions.md`, `AGENTS.md`, path instructions | official-docs |
| windsurf | `.devin/rules`, `.windsurf/rules`, global rules, `AGENTS.md` | official-docs |
| cline | `.clinerules/imported-memory.md`, `AGENTS.md` | official-docs |
| roo | `.roo/rules/imported-memory.md`, `AGENTS.md` | official-docs |
| continue | `.continue/rules/imported-memory.md` | official-docs |
| aider | `CONVENTIONS.md`, `.aider.conf.yml` | official-docs |
| grok-build | `AGENTS.md`, `.grok/rules`, `.cursor/rules`, memory files | official-docs |

Inputs can be a ZIP, a `.tgz`, an extracted folder, or a single file. Details and limits are in [Supported sources](docs/sources.md) and [Supported targets](docs/targets.md).

## Get your data out

These are the practical download or copy steps. Vendor pages document the download. They usually do not publish the file schema, which is why several readers are labeled observed exports.

- **ChatGPT:** Settings → Data controls → Export data. OpenAI emails a ZIP.
- **Claude:** Settings → Privacy → Export data. Download each ZIP from the email. If the export is only a manifest of links, download those ZIPs yourself.
- **Gemini:** Google Takeout → My Activity → Gemini Apps, JSON format.
- **Grok:** Settings → Data Controls, then download your data. Grok chats inside X are a separate history.
- **Microsoft Copilot:** Microsoft privacy dashboard → Export all activity history. The download is a CSV.
- **Perplexity:** Settings → Export my data. A single session can also be exported as Markdown.
- **DeepSeek:** Settings → Data → Export data. The archive is named like `deepseek_data-*.zip`.
- **Mistral Le Chat / Vibe:** use the export button in settings and download the ZIP.
- **Meta AI:** download your Meta AI information as HTML or JSON. WhatsApp `/download-all-ai-info` is a download link whose file format is not published; after download, import it as Markdown or JSON if that is what you received.
- **Pi:** Download your chat history. The file is `pi-user-history.json`.
- **Character.AI:** Export Data. The ZIP is password-protected. Unzip it first, then pass the folder. RecallFerry does not guess who spoke each line.
- **Cursor:** there is no verified bulk chat export. Export a single chat as Markdown with Export Transcript, or pass `.cursor/rules` and `AGENTS.md`.
- **Poe, HuggingChat, and similar apps with no verified export:** copy the memory or chat text into a Markdown file and import that file.
- **You.com:** a turn can be exported as Markdown. Import that Markdown file.

## What it does

1. Detects the export from a ZIP, `.tgz`, folder, or file.
2. Rebuilds conversations from the verified or observed layout, or falls back to the generic importer and says so.
3. Collects saved memories when a recognized memory or rule file is present, and keeps short preference sentences from user messages.
4. Merges multiple inputs and drops duplicate conversations and memory notes.
5. Redacts API keys, tokens, passwords, emails, and phone numbers, then reports counts only.
6. Writes the selected target layouts, or every target when you pass `--all`.

## Support status

Vendor help pages document how to download an export. They do not publish a formal JSON schema unless noted in the source guide. RecallFerry labels those readers as observed export layouts. Generic JSON, Markdown, CSV, and HTML importers are labeled generic. Target writers follow public product docs or public source, with the exact limits listed in [Supported targets](docs/targets.md).

## For organizations

RecallFerry is open source under the MIT license. It moves AI memory and chat history between assistants and coding agents, runs locally, redacts secrets, and previews every change before writing. It ships as a command-line tool, a Spring AI module, and an MCP server.

Companies, AI labs, and product teams interested in integration, partnership, or contribution can contact the author, Vijay Saradhi Dhulipala, on LinkedIn: [linkedin.com/in/vijaysaradhidhulipala](https://www.linkedin.com/in/vijaysaradhidhulipala/).

## License

MIT. See [LICENSE](LICENSE).
