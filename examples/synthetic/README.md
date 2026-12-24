# Synthetic example

These files are invented sample exports. They contain no real personal data.

From the repository root, after `npm install && npm run build`:

```bash
node dist/cli.js preview examples/synthetic/chatgpt examples/synthetic/claude examples/synthetic/gemini
node dist/cli.js convert examples/synthetic/chatgpt examples/synthetic/claude examples/synthetic/gemini --write --out ./memoryport-out
```
