# MCP server

RecallFerry can run as a local MCP server over stdio. An MCP client such as Claude Desktop, Cursor, or Claude Code starts the process and talks to it on standard input and output. The server reads local files only. It makes no network calls and sends no telemetry.

A separate hosted demo lives in `hosted/`. That remote server is for paste-a-URL clients. It previews only the built-in synthetic ChatGPT, Claude, and Gemini samples, writes nothing, and tells callers that real memory stays on this local stdio server. See [hosted/README.md](../hosted/README.md).

Writing files stays explicit. `preview_conversion` never writes. `convert_memory` writes only when the caller passes `write: true`.

## Start the server

From a built checkout:

```bash
npm install
npm run build
node dist/cli.js mcp
```

After this package is published to npm, the intended command is:

```bash
npx recallferry mcp
```

This repository does not publish the package or the MCP registry entry.

The Spring module can host the same tools. Build the jar, then start it with the `mcp` command:

```bash
mvn -f spring/pom.xml -DskipTests package
java -jar spring/target/recallferry-spring.jar mcp
```

The Spring server uses Spring AI 2.1.1 `spring-ai-starter-mcp-server`, with `spring.ai.mcp.server.stdio=true` only for the `mcp` command. Ordinary CLI commands leave the MCP server off. STDIO is not a network port: the client starts the process and exchanges messages on stdin and stdout. Logs stay off the protocol stream.

## Tools

| Tool | What it does | Writes files |
| --- | --- | --- |
| `list_formats` | Lists supported sources and targets | No |
| `inspect_export` | Detects local export formats and counts conversations and memories | No |
| `preview_conversion` | Converts in memory, redacts secrets, and lists files that would be written | No |
| `convert_memory` | Same conversion as preview. Writes only when `write` is `true` | Only with `write: true` |

`inspect_export`, `preview_conversion`, and `convert_memory` take local `paths`. URLs are rejected. `preview_conversion` and `convert_memory` accept optional `targets`. Omit `targets` to include every target. `convert_memory` also accepts `out`, used only when writing.

Redaction still runs before any preview or write. The tools report redaction counts and do not echo the removed values.

## Claude Desktop

Add this to `claude_desktop_config.json`. On macOS the file is usually `~/Library/Application Support/Claude/claude_desktop_config.json`.

Until the package is published, point the command at the local build:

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

After an npm publish, the same entry can use:

```json
{
  "mcpServers": {
    "recallferry": {
      "command": "npx",
      "args": ["-y", "recallferry", "mcp"]
    }
  }
}
```

Restart Claude Desktop after saving the file.

## Cursor

Add this to the project file `.cursor/mcp.json`, or to `~/.cursor/mcp.json` for every project:

```json
{
  "mcpServers": {
    "recallferry": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/recallferry/dist/cli.js", "mcp"]
    }
  }
}
```

After an npm publish:

```json
{
  "mcpServers": {
    "recallferry": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "recallferry", "mcp"]
    }
  }
}
```

## Claude Code

From the project directory, before an npm publish:

```bash
claude mcp add --transport stdio recallferry -- node /absolute/path/to/recallferry/dist/cli.js mcp
```

After an npm publish:

```bash
claude mcp add --transport stdio recallferry -- npx -y recallferry mcp
```

You can also put the server in the project `.mcp.json`:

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

## Spring jar client entry

Any of the clients above can start the Spring server instead of the TypeScript CLI:

```json
{
  "mcpServers": {
    "recallferry-spring": {
      "command": "java",
      "args": ["-jar", "/absolute/path/to/recallferry/spring/target/recallferry-spring.jar", "mcp"]
    }
  }
}
```

## Registry manifest

`server.json` is prepared for a future MCP registry publish. It uses the name `io.github.vjyavatar/recallferry`, names the npm package `recallferry`, sets the stdio transport, and passes the `mcp` argument. `package.json` includes the matching `mcpName`. This repository does not publish that manifest. The npm package must be published before the registry can verify ownership.

## Ask the assistant

After the client connects, you can ask it to list formats, inspect a local export, preview a conversion, and convert only after you confirm a write. Give it a local path. Do not ask it to fetch an export from the network.
