# Commands

The TypeScript CLI uses:

```bash
memoryport [command] [options] <paths...>
```

The Spring CLI uses the same command names. Its extra `--enrich` flag and Java run instructions are in [Spring AI module](spring.md).

If you omit the command and pass paths, MemoryPort runs `preview`.

## inspect

Detects each input and prints source, format, verification label, conversation count, and memory count. It does not write files.

```bash
memoryport inspect ./chatgpt-export.zip
memoryport inspect ./claude-export ./gemini-takeout
```

## preview

The default command. It merges inputs, redacts, and prints the files that would be written. It never writes.

```bash
memoryport preview ./chatgpt-export.zip ./claude-export.zip
```

## convert

Runs the same review as preview. Files are saved only when `--write` is present.

```bash
memoryport convert ./chatgpt-export.zip --target portable,codex
memoryport convert ./chatgpt-export.zip --target portable,codex --write --out ./memoryport-out
```

## formats

Lists supported sources and targets, including verification notes.

```bash
memoryport formats
```

## Options

| Option | Meaning |
| --- | --- |
| `-o, --out <dir>` | Output directory. Default: `./memoryport-out` |
| `-t, --target <list>` | Comma-separated targets: `portable`, `claude-code`, `codex`, `openclaw`, `hermes`, or `all` |
| `--write` | Save files. Required for any write |
| `--no-transcripts` | Skip portable conversation Markdown files |
| `--json` | Print machine-readable JSON |
| `-h, --help` | Show help |
| `-v, --version` | Show version |

## Exit status

- `0` on success
- `1` when a path is missing, an option is invalid, or parsing fails
