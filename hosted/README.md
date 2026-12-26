# Hosted remote MCP demo

RecallFerry has two MCP servers:

- **Local:** `npx -y recallferry mcp` over stdio. Real export files and memory stay on the user's machine.
- **Remote demo:** this folder. Paste the hosted `/mcp` URL into an MCP client. The demo serves Streamable HTTP and can preview only the built-in synthetic ChatGPT, Claude, and Gemini exports in `examples/synthetic/`.

The remote demo exposes `list_formats` and `preview_sample`. It does not accept uploads, URLs, or personal files, and it writes nothing. Every tool response is marked synthetic and says that real memory stays on the local RecallFerry server.

Until this package is published, start the local server from a built checkout with `node dist/cli.js mcp`. This repository does not publish to npm or the MCP registry.

## Local run

From the repository root:

```bash
npm ci
npm run build
PORT=8770 node hosted/server.mjs
```

Health check: `GET /healthz`. MCP endpoint: `POST /mcp`. The process listens on `0.0.0.0` and `PORT` (default `8770`).

## Render

Do not treat these notes as a deploy. They are the commands a Render Node web service would use.

Repository root:

- Root directory: leave empty
- Build command: `npm ci && npm run build`
- Start command: `node hosted/server.mjs`
- Health check path: `/healthz`

If Render `rootDir` is `hosted`:

- Root directory: `hosted`
- Build command: `npm run build`
- Start command: `npm start`
- Health check path: `/healthz`

The hosted start script still reads `../examples/synthetic` and the compiled pipeline in `../dist`. Render clones the whole repository, so those files remain available when the working directory is `hosted`.
