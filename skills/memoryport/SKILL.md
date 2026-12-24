---
name: memoryport
description: Convert local ChatGPT, Claude, and Gemini data exports into portable MEMORY.md and AGENTS.md files, plus Claude Code, Codex, OpenClaw, and Hermes memory layouts. Use when the user wants to move AI memory or chat history between assistants without uploading the export.
license: MIT
compatibility: The TypeScript CLI requires Node.js 20 or newer. The optional Spring CLI requires Java 21 or newer. Default commands need no network access.
---

# MemoryPort

Use this skill when the user wants to move AI memory or chat history from a local export into files another assistant or coding agent can read.

## Rules

- Work only on local files the user names.
- Do not upload exports or generated memory files.
- Run a preview first. Write files only after the user asks to save them, and only with `--write`.
- Do not paste raw secrets from an export into the chat. MemoryPort redacts obvious secrets, but review still matters.

## Commands

From a built checkout:

```bash
node dist/cli.js inspect <export-path>
node dist/cli.js preview <export-path> [<export-path>...]
node dist/cli.js convert <export-path> --write --out ./memoryport-out
node dist/cli.js formats
```

If the `memoryport` binary is already on `PATH`, use that instead of `node dist/cli.js`.

The Spring CLI is `java -jar spring/target/memoryport-spring.jar` after `mvn -f spring/pom.xml -DskipTests package`. Do not pass `--enrich` unless the user asks for Spring AI enrichment and a chat model is configured. See `docs/spring.md`.

## Flow

1. Confirm the input is a local ZIP, folder, JSON file, or Markdown file.
2. Run `inspect` and tell the user which format was detected and whether it is an observed vendor layout or the generic importer.
3. Run `preview` and summarize conversation count, memory count, duplicates removed, and redaction counts.
4. If the user wants files saved, run `convert --write` with the targets they asked for.
5. Point them at the written `MEMORY.md`, `AGENTS.md`, and `redaction-report.md`.

## Targets

- `portable`: `MEMORY.md` and `AGENTS.md`
- `claude-code`: `CLAUDE.md` and auto-memory topic files
- `codex`: `AGENTS.md` plus Codex memory handbook files
- `openclaw`: `AGENTS.md`, `USER.md`, `MEMORY.md`, and daily notes
- `hermes`: `memories/MEMORY.md` and `memories/USER.md`

Read `docs/sources.md` and `docs/targets.md` before claiming a format is supported.
