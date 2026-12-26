#!/usr/bin/env node
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { FORMAT_CATALOG } from "../dist/formats.js";
import { convertPaths } from "../dist/pipeline.js";
import { ALL_TARGETS } from "../dist/writers.js";

const VERSION = "0.3.0";
const HOST = "0.0.0.0";
const DEFAULT_PORT = 8770;
const SAMPLES = ["chatgpt", "claude", "gemini"];
const NOTICE =
  "This response uses built-in synthetic sample data only. Real memory stays on the local RecallFerry server (`npx -y recallferry mcp`).";

function repoRoot() {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [join(here, ".."), here, process.cwd(), join(process.cwd(), "..")];
  for (const candidate of candidates) {
    if (existsSync(join(candidate, "examples/synthetic/claude"))) return candidate;
  }
  throw new Error("Could not find examples/synthetic. Keep the hosted demo next to the RecallFerry repository files.");
}

function textResult(value, isError = false) {
  return {
    content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
    isError,
  };
}

function selectedTargets(targets) {
  if (!targets || targets.length === 0 || targets.includes("all")) return [...ALL_TARGETS];
  const selected = [];
  for (const target of targets) {
    if (!ALL_TARGETS.includes(target)) {
      throw new Error(`Unknown target "${target}". Use list_formats to see targets.`);
    }
    selected.push(target);
  }
  return selected;
}

function previewSample(sample, targets) {
  if (!SAMPLES.includes(sample)) {
    throw new Error("preview_sample accepts only the built-in synthetic samples: chatgpt, claude, gemini.");
  }
  const inputPath = join(repoRoot(), "examples/synthetic", sample);
  if (!existsSync(inputPath)) {
    throw new Error(`Synthetic sample is missing: ${sample}`);
  }
  const result = convertPaths([inputPath], {
    targets: selectedTargets(targets),
    includeTranscripts: true,
  });
  const files = Object.fromEntries(result.files.map((file) => [file.relativePath, file.contents]));
  return {
    synthetic: true,
    notice: NOTICE,
    sample,
    wrote: false,
    conversations: result.bundle.conversations.length,
    memories: result.bundle.memories.length,
    duplicatesRemoved: result.bundle.duplicatesRemoved,
    redaction: result.redaction,
    sources: result.bundle.imports.map((item) => ({
      source: item.source,
      format: item.format,
      verification: item.verification,
      conversations: item.conversations.length,
      memories: item.memories.length,
    })),
    files: result.files.map((file) => file.relativePath),
    preview: files,
    warnings: result.warnings,
  };
}

function createDemoServer() {
  const server = new McpServer(
    { name: "recallferry-demo", version: VERSION },
    { instructions: NOTICE },
  );

  server.registerTool(
    "list_formats",
    {
      description:
        "List RecallFerry sources and targets, plus the built-in synthetic samples this remote demo can preview. Reads no user files.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async () =>
      textResult({
        synthetic: true,
        notice: NOTICE,
        samples: SAMPLES,
        ...FORMAT_CATALOG,
      }),
  );

  server.registerTool(
    "preview_sample",
    {
      description:
        "Preview conversion of one built-in synthetic export (chatgpt, claude, or gemini). Does not accept uploads, URLs, or personal files, and writes nothing.",
      inputSchema: z
        .object({
          sample: z.string().describe("Built-in synthetic sample id: chatgpt, claude, or gemini"),
          targets: z.array(z.string()).optional().describe("Target ids, or omit for every target"),
        })
        .strict(),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ sample, targets }) => {
      try {
        return textResult(previewSample(sample, targets));
      } catch (error) {
        return textResult(error instanceof Error ? error.message : String(error), true);
      }
    },
  );

  return server;
}

const mcpHandler = createMcpHandler(() => createDemoServer());

function originAllowed(originHeader) {
  if (!originHeader) return true;
  if (originHeader === "null") return false;
  try {
    const origin = new URL(originHeader);
    return origin.protocol === "http:" || origin.protocol === "https:";
  } catch {
    return false;
  }
}

function applyCors(res, originHeader) {
  const allowOrigin = originHeader && originAllowed(originHeader) ? originHeader : "*";
  res.setHeader("Access-Control-Allow-Origin", allowOrigin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Accept, Authorization, MCP-Protocol-Version, MCP-Session-Id, Last-Event-ID",
  );
  res.setHeader("Access-Control-Expose-Headers", "MCP-Protocol-Version, MCP-Session-Id");
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function toWebRequest(req, body) {
  const host = req.headers.host ?? `${HOST}:${DEFAULT_PORT}`;
  const url = new URL(req.url ?? "/", `http://${host}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }
  const method = req.method ?? "GET";
  const init = { method, headers };
  if (method !== "GET" && method !== "HEAD") init.body = body;
  return new Request(url, init);
}

async function writeWebResponse(res, response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === "access-control-allow-origin") return;
    res.setHeader(key, value);
  });
  if (!response.body) {
    res.end();
    return;
  }
  const reader = response.body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    res.write(Buffer.from(value));
  }
  res.end();
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value, null, 2);
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.end(body);
}

const port = Number(process.env.PORT || DEFAULT_PORT);

const httpServer = createServer(async (req, res) => {
  try {
    applyCors(res, req.headers.origin);
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return;
    }

    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    if (url.pathname === "/healthz") {
      sendJson(res, 200, { ok: true, synthetic: true });
      return;
    }
    if (url.pathname === "/" && (req.method === "GET" || req.method === "HEAD")) {
      sendJson(res, 200, {
        name: "recallferry-demo",
        synthetic: true,
        notice: NOTICE,
        mcp: "/mcp",
        health: "/healthz",
        tools: ["list_formats", "preview_sample"],
        samples: SAMPLES,
      });
      return;
    }
    if (url.pathname !== "/mcp") {
      sendJson(res, 404, { error: "Not found" });
      return;
    }
    if (!originAllowed(req.headers.origin)) {
      sendJson(res, 403, { error: "Forbidden origin" });
      return;
    }

    const body = await readBody(req);
    const response = await mcpHandler.fetch(toWebRequest(req, body));
    await writeWebResponse(res, response);
  } catch (error) {
    if (!res.headersSent) {
      sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
    } else {
      res.end();
    }
  }
});

httpServer.listen(port, HOST, () => {
  console.error(`RecallFerry synthetic MCP demo listening on http://${HOST}:${port}/mcp`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await mcpHandler.close();
    httpServer.close(() => process.exit(0));
  });
}
