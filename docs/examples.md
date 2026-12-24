# Examples

The repository includes synthetic exports under `examples/synthetic`. Those files are invented and contain no real personal data.

Build first:

```bash
npm install
npm run build
```

## Inspect one export

```bash
node dist/cli.js inspect examples/synthetic/chatgpt
```

## Preview a merge of three assistants

```bash
node dist/cli.js preview examples/synthetic/chatgpt examples/synthetic/claude examples/synthetic/gemini
```

The preview lists detected sources, merged counts, redaction counts, and the files that would be written. The synthetic ChatGPT conversation includes placeholder email, phone, and API-key strings so you can confirm they are redacted.

## Write portable and Hermes files

```bash
node dist/cli.js convert examples/synthetic/chatgpt examples/synthetic/claude --target portable,hermes --write --out ./recallferry-out
```

## Convert a ZIP

```bash
node dist/cli.js preview ./my-chatgpt-export.zip
```

## Spring AI CLI

After `mvn -f spring/pom.xml -DskipTests package`:

```bash
java -jar spring/target/recallferry-spring.jar preview examples/synthetic/chatgpt examples/synthetic/claude examples/synthetic/gemini
java -jar spring/target/recallferry-spring.jar convert examples/synthetic/chatgpt examples/synthetic/claude --target portable,hermes --write --out ./recallferry-out
```

Leave `--enrich` off for a local conversion with no model call. To try optional enrichment against a local Ollama model, follow [Spring AI module](spring.md).

## Use your own export

1. Download the official export from the assistant.
2. Keep the ZIP or extract it to a folder.
3. Run `preview`.
4. Read `MEMORY.md` candidates in the preview and the redaction counts.
5. Re-run with `convert --write` only after that review.
