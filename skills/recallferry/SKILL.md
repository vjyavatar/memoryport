---
name: recallferry
description: Convert local AI exports and memory files into portable MEMORY.md and AGENTS.md files, plus Claude Code, Codex, OpenClaw, Hermes, Cursor, Gemini CLI, GitHub Copilot, Windsurf, Cline, Roo Code, Continue, Aider, and Grok Build layouts. Use when the user wants to move AI memory or chat history between assistants without uploading the export.
license: MIT
compatibility: The TypeScript CLI requires Node.js 20 or newer. The optional Spring CLI requires Java 21 or newer. Default commands need no network access.
---

# RecallFerry

Use this skill when the user wants to move AI memory or chat history from a local export into files another assistant or coding agent can read.

## Rules

- Work only on local files the user names.
- Do not upload exports or generated memory files.
- Run a preview first. Write files only after the user asks to save them, and only with `--write`, a guided `yes`, or MCP `write: true`.
- Do not paste raw secrets from an export into the chat. RecallFerry redacts obvious secrets, but review still matters.

## Commands

From a built checkout:

```bash
node dist/cli.js inspect <export-path>
node dist/cli.js preview <export-path> [<export-path>...]
node dist/cli.js convert <export-path> --all --write --out ./recallferry-out
node dist/cli.js formats
node dist/cli.js mcp
```

If the `recallferry` binary is already on `PATH`, use that instead of `node dist/cli.js`.

The Spring CLI is `java -jar spring/target/recallferry-spring.jar` after `mvn -f spring/pom.xml -DskipTests package`. The same jar can start the MCP server with `mcp`. Do not pass `--enrich` unless the user asks for Spring AI enrichment and a chat model is configured. See `docs/spring.md`.

If an MCP client is already connected to RecallFerry, use `list_formats`, `inspect_export`, `preview_conversion`, and `convert_memory`. Call `convert_memory` with `write: true` only after the user asks to save files.

## Flow

1. Confirm the input is a local ZIP, `.tgz`, folder, JSON, CSV, HTML, Markdown, or rule file.
2. Run `inspect` and tell the user which format was detected and whether it is an official layout, an observed vendor layout, or the generic importer.
3. Run `preview` and summarize conversation count, memory count, duplicates removed, and redaction counts.
4. If the user wants files saved, run `convert --write` with the targets they asked for, or `--all`.
5. Point them at the written memory files and `redaction-report.md`.

## Targets

- `portable`: `MEMORY.md` and `AGENTS.md`
- `portable-json`: `recallferry.json`
- `claude-code`: `CLAUDE.md` and auto-memory topic files
- `codex`: `AGENTS.md` plus Codex memory handbook files
- `openclaw`: `AGENTS.md`, `USER.md`, `MEMORY.md`, and daily notes
- `hermes`: `memories/MEMORY.md` and `memories/USER.md`
- `cursor`: `.cursor/rules/imported-memory.mdc` and `AGENTS.md`
- `gemini-cli`: `GEMINI.md`
- `github-copilot`: Copilot instructions, `AGENTS.md`, and path instructions
- `windsurf`: `.devin` and `.windsurf` rules
- `cline`, `roo`, `continue`, `aider`, `grok-build`: the documented rule or memory files for that agent

Read `docs/sources.md` and `docs/targets.md` before claiming a format is supported.
