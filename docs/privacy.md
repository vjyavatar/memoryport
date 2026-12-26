# Privacy and redaction

RecallFerry is a local file converter.

## Local only

The TypeScript CLI:

- makes no network calls
- sends no telemetry
- does not upload export data
- reads ZIP files on disk
- does not fetch Claude export manifests that contain download URLs

The hosted demo in `hosted/` is a separate public process. It listens on HTTP so a client can paste a URL, and it can preview only the built-in synthetic samples. Real memory files stay on the local RecallFerry server.

The Spring CLI uses the same default. It does not call a chat model unless you pass `--enrich` and configure a Spring AI chat model. That optional step sends redacted conversation text to the model endpoint you chose. A local Ollama URL keeps that call on your machine. A remote model provider receives the redacted transcript. See [Spring AI module](spring.md).

## Dry run by default

`preview` and `convert` without `--write` print a review and write nothing. Saving files requires `convert --write`.

## What gets redacted

Before preview text is shown or files are written, RecallFerry replaces:

- email addresses
- phone numbers in common international and grouped forms
- API keys and tokens with known prefixes, including `sk-`, `AIza`, GitHub tokens, Slack tokens, and AWS access key ids
- `Bearer` tokens
- assigned secrets such as `password:`, `api_key=`, and `token=`
- PEM private keys

The redaction report lists counts by kind. It does not repeat the original values.

## What is skipped

Account files such as ChatGPT `user.json` and Claude `users.json` are not copied into memory output.

## Limits

Redaction is best-effort. Unusual secret formats, secrets split across lines, and personal details that are not emails or phone numbers can remain. Review the preview before you load the files into another assistant or commit them anywhere.

Do not put real exports or generated memory folders with personal data into a public repository.
