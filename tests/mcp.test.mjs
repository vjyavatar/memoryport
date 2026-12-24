import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "tests/fixtures");

async function withClient(run) {
  const client = new Client({ name: "recallferry-test", version: "0.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(root, "dist/cli.js"), "mcp"],
    cwd: root,
    stderr: "pipe",
  });
  await client.connect(transport);
  try {
    await run(client);
  } finally {
    await client.close();
  }
}

function textOf(result) {
  return result.content.filter((block) => block.type === "text").map((block) => block.text).join("\n");
}

describe("mcp server", () => {
  it("lists tools and formats", async () => {
    await withClient(async (client) => {
      const server = client.getServerVersion();
      assert.equal(server?.name, "recallferry");
      const tools = await client.listTools();
      const names = tools.tools.map((tool) => tool.name).sort();
      assert.deepEqual(names, ["convert_memory", "inspect_export", "list_formats", "preview_conversion"]);
      const formats = JSON.parse(textOf(await client.callTool({ name: "list_formats", arguments: {} })));
      assert.ok(formats.sources.some((source) => source.id === "grok"));
      assert.ok(formats.sources.some((source) => source.id === "recallferry"));
      assert.ok(formats.targets.some((target) => target.id === "cursor"));
    });
  });

  it("inspects and previews without writing", async () => {
    await withClient(async (client) => {
      const inspected = JSON.parse(textOf(await client.callTool({
        name: "inspect_export",
        arguments: { paths: [join(fixtures, "grok/prod-grok-backend.json")] },
      })));
      assert.equal(inspected.imports[0].format, "grok-backend");

      const dir = mkdtempSync(join(tmpdir(), "recallferry-mcp-preview-"));
      const preview = JSON.parse(textOf(await client.callTool({
        name: "preview_conversion",
        arguments: { paths: [join(fixtures, "chatgpt")], targets: ["portable"] },
      })));
      assert.equal(preview.wrote, false);
      assert.ok(preview.files.includes("portable/MEMORY.md"));
      assert.equal(existsSync(join(dir, "portable/MEMORY.md")), false);

      const converted = JSON.parse(textOf(await client.callTool({
        name: "convert_memory",
        arguments: { paths: [join(fixtures, "chatgpt")], targets: ["portable"], out: dir },
      })));
      assert.equal(converted.wrote, false);
      assert.equal(existsSync(join(dir, "portable/MEMORY.md")), false);
    });
  });

  it("writes only when convert_memory is called with write true", async () => {
    await withClient(async (client) => {
      const dir = mkdtempSync(join(tmpdir(), "recallferry-mcp-write-"));
      const converted = JSON.parse(textOf(await client.callTool({
        name: "convert_memory",
        arguments: {
          paths: [join(fixtures, "pi/pi-user-history.json")],
          targets: ["portable", "cursor"],
          out: dir,
          write: true,
        },
      })));
      assert.equal(converted.wrote, true);
      assert.equal(existsSync(join(dir, "portable/MEMORY.md")), true);
      assert.equal(existsSync(join(dir, "cursor/AGENTS.md")), true);
      const memory = await import("node:fs").then((fs) => fs.readFileSync(join(dir, "portable/MEMORY.md"), "utf8"));
      assert.equal(memory.includes("pi.user@example.com"), false);
    });
  });
});
