import { spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const serverPath = join(root, "hosted/server.mjs");

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
    server.on("error", reject);
  });
}

function snapshotTree(dir, files = []) {
  if (!existsSync(dir)) return files;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) snapshotTree(full, files);
    else files.push(`${full}:${stat.mtimeMs}:${stat.size}`);
  }
  return files;
}

async function waitForHealth(port, child, timeoutMs = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) {
      throw new Error(`hosted demo exited before becoming healthy (code ${child.exitCode})`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`hosted demo did not become healthy on port ${port}`);
}

function waitForExit(child) {
  if (child.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => child.once("exit", resolve));
}

async function withHostedServer(run) {
  const port = await freePort();
  const child = spawn(process.execPath, [serverPath], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });
  try {
    await waitForHealth(port, child);
    await run(port);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${message}\nhosted stderr:\n${stderr}`);
  } finally {
    if (child.exitCode === null) child.kill("SIGTERM");
    await waitForExit(child);
  }
}

function textOf(result) {
  return result.content.filter((block) => block.type === "text").map((block) => block.text).join("\n");
}

describe("hosted remote MCP demo", () => {
  it("serves health, lists demo tools, and previews the synthetic Claude sample", async () => {
    const before = snapshotTree(join(root, "examples/synthetic"));
    await withHostedServer(async (port) => {
      const health = await fetch(`http://127.0.0.1:${port}/healthz`);
      assert.equal(health.status, 200);

      const client = new Client({ name: "recallferry-hosted-test", version: "0.0.0" });
      const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`));
      await client.connect(transport);
      try {
        const server = client.getServerVersion();
        assert.equal(server?.name, "recallferry-demo");

        const tools = await client.listTools();
        const names = tools.tools.map((tool) => tool.name).sort();
        assert.deepEqual(names, ["list_formats", "preview_sample"]);

        const formats = JSON.parse(textOf(await client.callTool({ name: "list_formats", arguments: {} })));
        assert.equal(formats.synthetic, true);
        assert.match(formats.notice, /local RecallFerry/i);
        assert.deepEqual(formats.samples, ["chatgpt", "claude", "gemini"]);

        const preview = JSON.parse(
          textOf(await client.callTool({ name: "preview_sample", arguments: { sample: "claude" } })),
        );
        assert.equal(preview.synthetic, true);
        assert.equal(preview.wrote, false);
        assert.equal(preview.sample, "claude");
        assert.match(preview.notice, /local RecallFerry/i);
        assert.ok(preview.conversations >= 1);
        assert.ok(preview.memories >= 1);
        assert.ok(preview.files.includes("portable/MEMORY.md"));
        assert.match(JSON.stringify(preview), /green tea|garden writer|balcony herb/i);
      } finally {
        await client.close();
      }
    });
    assert.deepEqual(snapshotTree(join(root, "examples/synthetic")), before);
  });

  it("rejects personal paths, URLs, and unknown samples", async () => {
    await withHostedServer(async (port) => {
      const client = new Client({ name: "recallferry-hosted-test", version: "0.0.0" });
      const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`));
      await client.connect(transport);
      try {
        const rejected = await client.callTool({
          name: "preview_sample",
          arguments: { sample: "https://example.com/export.zip" },
        });
        assert.equal(rejected.isError, true);

        const pathRejected = await client.callTool({
          name: "preview_sample",
          arguments: { sample: "/tmp/personal-export" },
        });
        assert.equal(pathRejected.isError, true);
      } finally {
        await client.close();
      }
    });
  });
});
