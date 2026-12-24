# Supported targets

`recallferry formats` prints the same catalog. Default output writes every target under the output directory. `--all` does the same explicitly.

Any supported source can be written to any of these targets.

## Portable

Verification: RecallFerry's own layout.

Files:

- `portable/MEMORY.md`
- `portable/AGENTS.md`
- `portable/conversations/*.md` unless `--no-transcripts` is set
- `redaction-report.md`

Use this when you want a reviewable Markdown bundle that is not tied to one agent.

## Portable JSON

Verification: RecallFerry's own layout.

File: `portable-json/recallferry.json`, with `"format": "recallferry"`.

This is a round-trip format for RecallFerry. It is not a vendor format. Older `memoryport.json` files with `"format": "memoryport"` still import.

## Claude Code

Verification: official Claude Code memory docs.

Docs: [How Claude remembers your project](https://code.claude.com/docs/en/memory)

Files:

- `claude-code/CLAUDE.md`
- `claude-code/memory/MEMORY.md`
- `claude-code/memory/*.md` with `name`, `description`, and `type` frontmatter

Copy `CLAUDE.md` to the location you want Claude Code to load. Copy the `memory/` directory only if you intend to seed auto memory, and review it first.

## Codex

Verification: official Codex docs for `AGENTS.md`, plus the public `openai/codex` memory consolidation template.

Files:

- `codex/AGENTS.md`
- `codex/memories/MEMORY.md`
- `codex/memories/memory_summary.md` — first line is exactly `v1`

Prefer `AGENTS.md` for instructions you want Codex to follow every time. Review generated memory files before copying them into the Codex memory directory.

## OpenClaw

Verification: official OpenClaw docs.

Files:

- `openclaw/AGENTS.md`
- `openclaw/USER.md` — clipped to the documented 4,000-character budget
- `openclaw/MEMORY.md`
- `openclaw/memory/YYYY-MM-DD.md`

Copy these into the OpenClaw workspace after review.

## Hermes

Verification: official Hermes docs and public Hermes memory store source.

Files:

- `hermes/memories/USER.md` — default 1,375-character limit
- `hermes/memories/MEMORY.md` — default 2,200-character limit

Entries are separated by a line containing only `§`. If imported notes exceed a limit, RecallFerry keeps the entries that fit and reports how many were omitted.

## Cursor

Verification: official Cursor rules docs.

Files:

- `cursor/.cursor/rules/imported-memory.mdc` with `description` and `alwaysApply: true`
- `cursor/AGENTS.md`

Plain `.md` files in `.cursor/rules` are ignored by the Agents Window, so RecallFerry writes an `.mdc` rule. Copy the files into the project after review.

## Gemini CLI

Verification: official Gemini CLI docs.

File: `gemini-cli/GEMINI.md`

`/memory add` appends to `~/.gemini/GEMINI.md`. Copy or merge the generated file after review.

## GitHub Copilot

Verification: official GitHub Copilot docs.

Files:

- `github-copilot/.github/copilot-instructions.md`
- `github-copilot/AGENTS.md`
- `github-copilot/.github/instructions/imported-memory.instructions.md` with `applyTo: "**"`

## Windsurf / Devin

Verification: official Devin and Windsurf docs.

Current docs prefer `.devin/rules`. Legacy `.windsurf/rules` is still read, so RecallFerry writes both layouts:

- `windsurf/.devin/rules/imported-memory.md` and `windsurf/.windsurf/rules/imported-memory.md` with `trigger: always_on`
- `windsurf/.devin/global_rules.md` and `windsurf/.windsurf/global_rules.md`
- `windsurf/AGENTS.md`

Older Windsurf docs list a 12,000-character workspace rule limit and a 6,000-character global rule limit. RecallFerry clips those files to those limits and reports when it does.

## Cline

Verification: official Cline docs.

Files:

- `cline/.clinerules/imported-memory.md`
- `cline/AGENTS.md`

Cline also documents `.cline/rules/`. Memory Bank is a separate documentation method. RecallFerry writes a rules file and does not invent Memory Bank project documents.

## Roo Code

Verification: official Roo Code docs.

Files:

- `roo/.roo/rules/imported-memory.md`
- `roo/AGENTS.md`

The Roo Code repository was archived on May 15, 2026. The documented layout is still written for existing installs.

## Continue

Verification: official Continue docs.

File: `continue/.continue/rules/imported-memory.md` with `name` and `alwaysApply: true`.

## Aider

Verification: official Aider docs.

Files:

- `aider/CONVENTIONS.md`
- `aider/.aider.conf.yml` with `read: CONVENTIONS.md`

Aider loads that file with `--read` or with the config `read` setting.

## Grok Build

Verification: official Grok Build docs, plus public grok-build source for the experimental memory files.

Files:

- `grok-build/AGENTS.md`
- `grok-build/.grok/rules/imported-memory.md`
- `grok-build/.cursor/rules/imported-memory.mdc`
- `grok-build/memory/MEMORY.md`
- `grok-build/memory-v2/topics/imported-memory.md`

Grok Build memory is off by default. Copy the memory files into the Grok home directory only if you enable memory.

## What is not claimed

RecallFerry does not claim that a target application will import these files automatically, and it does not claim compatibility beyond the public layouts cited above.
