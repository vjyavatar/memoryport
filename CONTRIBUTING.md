# Contributing

Thanks for helping improve RecallFerry.

## Setup

```bash
npm install
npm test
mvn -f spring/pom.xml test
```

`npm test` builds the TypeScript CLI and runs the Node test suite. `mvn -f spring/pom.xml test` builds the Spring module and runs its JUnit suite. The Spring tests use synthetic fixtures and a fake chat model. They do not need an API key.

## What to work on

- Parser fixes when a public export layout changes
- Safer redaction patterns
- Clearer docs when a source or target limit changes
- Tests that use synthetic fixtures only

## Rules for changes

- Do not add network calls, telemetry, or upload steps to the TypeScript CLI.
- Keep Spring AI enrichment optional and off by default. The default Spring CLI must keep working with no API key and no model call.
- Do not commit real ChatGPT, Claude, Gemini, or other assistant exports.
- Do not put real emails, phone numbers, API keys, or other personal data in fixtures.
- Keep preview as the default. Writing files must still require `--write`, a guided `yes`, or MCP `write: true`.
- Keep the local MCP server stdio-only. The optional hosted demo in `hosted/` may listen on HTTP, but it must stay limited to synthetic samples and must not read personal files.
- If a vendor format cannot be verified, keep or extend the generic importer and say so in the docs.
- Do not document compatibility that the code and public docs do not support.

## Pull requests

1. Create a branch for the change.
2. Add or update tests for the behavior you changed.
3. Run `npm test`. If the change touches `spring/`, also run `mvn -f spring/pom.xml test`.
4. Update the matching guide in `docs/` when user-facing behavior changes.
5. Open a pull request that explains the change and the verification you ran.

## Reporting format changes

If an export no longer matches the documented layout, include:

- the assistant name
- the file names in the export
- a synthetic snippet that shows the new shape
- the RecallFerry command you ran

Do not paste a real export.
