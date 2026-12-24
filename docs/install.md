# Install

MemoryPort requires Node.js 20 or newer.

## From this repository

```bash
git clone <repository-url>
cd memoryport
npm install
npm run build
node dist/cli.js --help
```

Replace `<repository-url>` with the clone URL of the copy you are using.

## Local npx check

After `npm run build`, you can run the package binary from the repository root:

```bash
npx --no-install memoryport --help
```

## After an npm publish

Once the package is published, the intended install path is:

```bash
npx memoryport --help
```

This project does not publish to npm by itself. Until a publish happens, use the repository build above.

## What install does not do

- It does not create an account.
- It does not download ChatGPT, Claude, or Gemini exports.
- It does not send export contents anywhere.
