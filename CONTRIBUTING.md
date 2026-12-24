# Contributing

Thanks for helping improve MemoryPort.

## Setup

```bash
npm install
npm test
```

`npm test` builds the TypeScript CLI and runs the Node test suite.

## What to work on

- Parser fixes when a public export layout changes
- Safer redaction patterns
- Clearer docs when a source or target limit changes
- Tests that use synthetic fixtures only

## Rules for changes

- Do not add network calls, telemetry, or upload steps.
- Do not commit real ChatGPT, Claude, or Gemini exports.
- Do not put real emails, phone numbers, API keys, or other personal data in fixtures.
- Keep dry-run as the default. Writing files must still require `--write`.
- If a vendor format cannot be verified, keep or extend the generic importer and say so in the docs.
- Do not document compatibility that the code and public docs do not support.

## Pull requests

1. Create a branch for the change.
2. Add or update tests for the behavior you changed.
3. Run `npm test` and make sure it passes.
4. Update the matching guide in `docs/` when user-facing behavior changes.
5. Open a pull request that explains the change and the verification you ran.

## Reporting format changes

If an export no longer matches the documented layout, include:

- the assistant name
- the file names in the export
- a synthetic snippet that shows the new shape
- the MemoryPort command you ran

Do not paste a real export.
