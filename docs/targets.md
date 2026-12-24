# Supported targets

`memoryport formats` prints the same catalog. Default output writes every target under the output directory.

## Portable

Verification: MemoryPort's own layout.

Files:

- `portable/MEMORY.md`
- `portable/AGENTS.md`
- `portable/conversations/*.md` unless `--no-transcripts` is set
- `redaction-report.md`

Use this when you want a reviewable Markdown bundle that is not tied to one agent.

## Claude Code

Verification: official Claude Code memory docs.

Docs: [How Claude remembers your project](https://code.claude.com/docs/en/memory)

Files:

- `claude-code/CLAUDE.md` — user-written instructions. Claude Code loads `CLAUDE.md` from the project or from `~/.claude/CLAUDE.md`.
- `claude-code/memory/MEMORY.md` — index with one line per memory
- `claude-code/memory/*.md` — topic files with `name`, `description`, and `type` frontmatter

Official docs confirm:

- auto memory lives in a directory with a `MEMORY.md` index and one topic file per memory
- topic files record `type` as `user`, `feedback`, `project`, or `reference`
- the first 200 lines or 25KB of `MEMORY.md` load at session start

Official docs do not publish a character-level grammar for each index line. MemoryPort writes one Markdown link line per topic file.

Copy `CLAUDE.md` to the location you want Claude Code to load. Copy the `memory/` directory only if you intend to seed auto memory, and review it first. Auto memory is normally written by Claude Code itself.

## Codex

Verification: official Codex docs for `AGENTS.md`, plus the public `openai/codex` memory consolidation template for local memory files.

Docs:

- [Custom instructions with AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md)
- [Memories](https://learn.chatgpt.com/docs/customization/memories)
- public template: `openai/codex` `codex-rs/memories/write/templates/memories/consolidation.md`

Files:

- `codex/AGENTS.md` — Codex reads `AGENTS.md` from the Codex home directory and from the project tree
- `codex/memories/MEMORY.md` — handbook layout from the public consolidation template
- `codex/memories/memory_summary.md` — first line is exactly `v1`, matching that template

Official Codex docs say local memory files are generated state and should not be treated as the primary control surface. Prefer `AGENTS.md` for instructions you want Codex to follow every time. Review generated memory files before copying them into `~/.codex/memories` or `~/.codex/memories_v2`.

## OpenClaw

Verification: official OpenClaw docs.

Docs:

- [Agent workspace](https://docs.openclaw.ai/concepts/agent-workspace)
- [Memory overview](https://docs.openclaw.ai/concepts/memory)

Files:

- `openclaw/AGENTS.md`
- `openclaw/USER.md` — clipped to the documented 4,000-character budget
- `openclaw/MEMORY.md`
- `openclaw/memory/YYYY-MM-DD.md` — daily conversation summaries

Copy these into the OpenClaw workspace, default `~/.openclaw/workspace`, after review.

## Hermes

Verification: official Hermes docs and public `NousResearch/hermes-agent` source.

Docs: [Persistent Memory](https://hermesagent.com/docs/user-guide/features/memory) and the public Hermes memory store source, which joins entries with `\n§\n`.

Files:

- `hermes/memories/USER.md` — default 1,375-character limit
- `hermes/memories/MEMORY.md` — default 2,200-character limit

Entries are separated by `\n§\n`. If imported notes exceed a limit, MemoryPort keeps the entries that fit and reports how many were omitted.

Copy the files into `~/.hermes/memories/` after review.

## What is not claimed

MemoryPort does not claim that a target application will import these files automatically, and it does not claim compatibility beyond the public layouts cited above.
