# Commands

The TypeScript CLI uses:

```bash
recallferry [command] [options] <paths...>
```

Run `recallferry` with no arguments in a terminal to start the guided setup.

The Spring CLI uses the same command names. Its extra `--enrich` flag and Java run instructions are in [Spring AI module](spring.md). The MCP server is documented in [MCP server](mcp.md).

If you omit the command and pass paths, RecallFerry runs `preview`.

## guide

Starts the guided setup. The same setup starts when the CLI is run with no arguments and standard input is a terminal.

The guide asks for a local export path, prints what was detected, asks for destinations, shows a preview, and writes files only after you type `yes`.

```bash
recallferry guide
recallferry --guide
```

## inspect

Detects each input and prints source, format, verification label, conversation count, and memory count. It does not write files.

```bash
recallferry inspect ./chatgpt-export.zip
recallferry inspect ./grok-export.tgz ./claude-export
```

## preview

The default command. It merges inputs, redacts, and prints the files that would be written. It never writes.

```bash
recallferry preview ./chatgpt-export.zip ./claude-export.zip
```

## convert

Runs the same review as preview. Files are saved only when `--write` is present.

```bash
recallferry convert ./chatgpt-export.zip --target portable,codex
recallferry convert ./gemini-takeout.zip --all --write --out ./recallferry-out
```

## formats

Lists supported sources and targets, including verification notes.

```bash
recallferry formats
```

## mcp

Starts the local MCP server on stdio. MCP clients start this command themselves. See [MCP server](mcp.md).

```bash
recallferry mcp
```

## Options

| Option | Meaning |
| --- | --- |
| `-o, --out <dir>` | Output directory. Default: `./recallferry-out` |
| `-t, --target <list>` | Comma-separated target ids, or `all`. Default: every target |
| `--all` | Write every supported target |
| `--write` | Save files. Required for any write |
| `--no-transcripts` | Skip portable conversation Markdown files |
| `--json` | Print machine-readable JSON |
| `--guide` | Start the guided setup |
| `-h, --help` | Show help |
| `-v, --version` | Show version |

## Exit status

- `0` on success
- `1` when a path is missing, an option is invalid, or parsing fails
