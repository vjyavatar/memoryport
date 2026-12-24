# Spring AI module

The `spring/` directory is a Java 21 Spring Boot CLI that performs the same local memory migration as the TypeScript CLI. It reads the same sources, writes the same targets, accepts ZIP and `.tgz` archives, supports `--all`, merges and deduplicates exports, redacts secrets and personal identifiers, previews by default, and writes files only when you pass `--write`. The same jar can start the MCP server with the `mcp` command.

Spring AI is used only for an optional enrichment step. That step is off by default. The default command needs no API key and makes no model call.

This module uses:

- Spring Boot `4.2.1`
- Spring AI `2.1.1`, imported through `spring-ai-bom`

Those versions were checked against [Maven Central metadata for `spring-ai-bom`](https://repo1.maven.org/maven2/org/springframework/ai/spring-ai-bom/maven-metadata.xml) and the [Spring AI 2.1.1 release notes](https://spring.io/blog/2026/12/18/spring-ai-2-1-1-and-2-0-4-available-now/). Spring AI 2.1.x requires Spring Boot 4.2.x, as stated in the [project setup guide](https://docs.spring.io/spring-ai/reference/get-started/project-setup.html).

## Requirements

- Java 21 or newer
- Maven 3.8 or newer

The TypeScript CLI is separate. You can build and run either one.

## Build and test

From the repository root:

```bash
mvn -f spring/pom.xml test
mvn -f spring/pom.xml -DskipTests package
```

`mvn -f spring/pom.xml test` compiles the module and runs the JUnit suite. Those tests use synthetic fixtures and a fake chat model. They do not need an API key, Ollama, or network access.

The packaged CLI is `spring/target/recallferry-spring.jar`.

## Run

From the repository root, after packaging:

```bash
java -jar spring/target/recallferry-spring.jar --help
java -jar spring/target/recallferry-spring.jar inspect examples/synthetic/chatgpt
java -jar spring/target/recallferry-spring.jar preview examples/synthetic/chatgpt examples/synthetic/claude examples/synthetic/gemini
java -jar spring/target/recallferry-spring.jar convert examples/synthetic/chatgpt --target portable,hermes --write --out ./recallferry-out
java -jar spring/target/recallferry-spring.jar convert examples/synthetic/chatgpt --all --write --out ./recallferry-out
java -jar spring/target/recallferry-spring.jar mcp
```

Commands match the TypeScript CLI:

| Command | Behavior |
| --- | --- |
| `inspect` | Detect formats and print counts. Writes nothing. |
| `preview` | Default. Merge, redact, and list files that would be written. Writes nothing. |
| `convert` | Same review as preview. Saves files only with `--write`. |
| `formats` | List sources and targets. |
| `mcp` | Start the local MCP server on stdio. |

Options:

| Option | Meaning |
| --- | --- |
| `-o, --out <dir>` | Output directory. Default: `./recallferry-out` |
| `-t, --target <list>` | One or more target ids from [Supported targets](targets.md), or `all` |
| `--all` | Write every supported target |
| `--write` | Save files. Required for any write |
| `--no-transcripts` | Skip conversation Markdown files |
| `--enrich` | Optional Spring AI step. Off unless you pass this flag |

`preview --write` is rejected. Use `convert --write` to save files.

Sources and targets are the same catalog described in [Supported sources](sources.md) and [Supported targets](targets.md). Vendor JSON layouts are labeled observed exports unless a source note says the layout is published. Generic JSON, Markdown, CSV, and HTML are fallbacks.

## MCP server

`java -jar spring/target/recallferry-spring.jar mcp` starts the Spring AI MCP server on stdio. The implementation uses Spring AI 2.1.1 `spring-ai-starter-mcp-server` and the `@McpTool` / `@McpToolParam` annotations in `org.springframework.ai.mcp.annotation`.

Checked-in properties keep the MCP server off during ordinary CLI commands:

- `spring.ai.mcp.server.enabled=false`
- `spring.ai.mcp.server.stdio=false`

The `mcp` command turns those on for that process only. STDIO is not network-accessible. The tools match the TypeScript server: `list_formats`, `inspect_export`, `preview_conversion`, and `convert_memory`. `convert_memory` writes only when `write` is `true`. See [MCP server](mcp.md).

## Default privacy

With the checked-in `spring/src/main/resources/application.properties`:

- `spring.ai.model.chat=none`
- `spring.ai.model.embedding=none`
- `spring.ai.model.decision=none`
- `spring.ai.ollama.init.pull-model-strategy=never`

The Ollama starter is on the classpath so a local model can be enabled later. Spring AI enables the Ollama chat, embedding, and decision auto-configurations by default when that starter is present. RecallFerry turns those auto-configurations off. The default process does not call a model and does not need an API key.

`--enrich` without a configured chat model exits with an error and writes nothing.

## Optional enrichment

Pass `--enrich` only when you want Spring AI to turn imported conversations into extra memory entries. RecallFerry then:

1. Redacts each conversation title and message.
2. Sends that redacted transcript to the configured Spring AI `ChatModel` through `ChatClient`.
3. Asks for structured memory entries with `ChatClient` `entity(...)` and `validateSchema()`.
4. Redacts the returned memory text again, merges it with the imported memories, and continues the normal preview or write path.

The call uses the Spring AI 2.1.1 `ChatClient` API: `ChatClient.create(ChatModel)` and `.prompt().system(...).user(...).call().entity(...)`. See the [ChatClient API](https://docs.spring.io/spring-ai/docs/current/api/org/springframework/ai/chat/client/ChatClient.html) and [structured output](https://docs.spring.io/spring-ai/reference/structured-output/index.html).

Enrichment reads at most 12 conversations and about 6,000 characters from each one. It does not run unless `--enrich` is present, even if a chat model is configured.

This step sends redacted conversation text to whatever chat model you configured. Do not enable it if that text must stay on the machine and the model endpoint is remote.

## Point Spring AI at a local Ollama model

Spring AI supports Ollama. The module already depends on `spring-ai-starter-model-ollama`. Official properties are documented in [Ollama Chat](https://docs.spring.io/spring-ai/reference/api/chat/ollama-chat.html).

1. Install Ollama and pull a chat model, for example `ollama pull mistral`.
2. Enable the chat model and leave model pulling off:

```bash
java -jar spring/target/recallferry-spring.jar preview examples/synthetic/chatgpt --enrich \
  --spring.ai.model.chat=ollama \
  --spring.ai.ollama.base-url=http://localhost:11434 \
  --spring.ai.ollama.chat.model=mistral
```

You can also put the same settings in a properties file and pass `--spring.config.additional-location=file:./ollama.properties`:

```properties
spring.ai.model.chat=ollama
spring.ai.ollama.base-url=http://localhost:11434
spring.ai.ollama.chat.model=mistral
spring.ai.ollama.init.pull-model-strategy=never
```

`spring.ai.ollama.chat.model` defaults to `mistral` in Spring AI if you omit it. `spring.ai.ollama.base-url` defaults to `http://localhost:11434`.

Keep `spring.ai.model.embedding=none` and `spring.ai.model.decision=none` unless you intentionally want those Ollama models. RecallFerry does not use embeddings or decision models. The disable properties are documented in [Ollama Embeddings](https://docs.spring.io/spring-ai/reference/api/embeddings/ollama-embeddings.html) and [Ollama Decision](https://docs.spring.io/spring-ai/reference/api/decision/ollama-decision.html).

Enrichment uses the Spring AI `ChatModel` bean that is configured. The checked-in module includes the Ollama starter and leaves chat off. To use another Spring AI chat provider, add that provider's starter, set `spring.ai.model.chat` to the provider name, and supply the credentials that provider requires. Spring AI documents chat models for OpenAI, Anthropic, Ollama, and other providers. RecallFerry does not hard-code one vendor. Any remote model receives the redacted transcript when `--enrich` is used.

## Limits

- The Spring CLI does not print `--json` output and does not include the interactive guided setup. Use the TypeScript CLI for guided mode.
- The Spring MCP server is stdio-only and stays off unless the process is started with `mcp`.
- Enrichment quality depends on the configured model. The tool still redacts the result, but a model can invent or omit facts.
- Enrichment is capped at 12 conversations.
- The same export-format limits in [Supported sources](sources.md) apply.
- Redaction is best-effort. Review the preview before writing files.
- This repository does not publish the Spring module to Maven Central.
