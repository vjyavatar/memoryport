# Privacy and redaction

MemoryPort is a local file converter.

## Local only

- No network calls
- No telemetry
- No upload of export data
- ZIP files are read on disk
- Claude export manifests that contain download URLs are not fetched

## Dry run by default

`preview` and `convert` without `--write` print a review and write nothing. Saving files requires `convert --write`.

## What gets redacted

Before preview text is shown or files are written, MemoryPort replaces:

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
