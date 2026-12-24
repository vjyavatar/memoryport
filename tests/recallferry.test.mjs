import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { convertPaths, inspectPaths } from "../dist/pipeline.js";
import { redactText } from "../dist/redact.js";
import { writeZip } from "../dist/zip.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "tests/fixtures");

function cli(args, cwd = root) {
  return spawnSync(process.execPath, [join(root, "dist/cli.js"), ...args], {
    cwd,
    encoding: "utf8",
  });
}

describe("redaction", () => {
  it("redacts secrets and identifiers without echoing them", () => {
    const input = "Email alex.gardener@example.com phone 415-555-0100 key sk-test-SYNTHETICKEY0001 password: hunter2";
    const result = redactText(input);
    assert.equal(result.text.includes("alex.gardener@example.com"), false);
    assert.equal(result.text.includes("415-555-0100"), false);
    assert.equal(result.text.includes("sk-test-SYNTHETICKEY0001"), false);
    assert.equal(result.text.includes("hunter2"), false);
    assert.match(result.text, /\[REDACTED_EMAIL\]/);
    assert.match(result.text, /\[REDACTED_PHONE\]/);
    assert.match(result.text, /\[REDACTED_SECRET\]/);
    assert.ok(result.hits.some((hit) => hit.kind === "email"));
  });
});

describe("importers", () => {
  it("reads the visible ChatGPT branch and skips the abandoned reply", () => {
    const imports = inspectPaths([join(fixtures, "chatgpt/conversations.json")]);
    const conversation = imports[0].conversations[0];
    const texts = conversation.messages.map((message) => message.text).join("\n");
    assert.equal(imports[0].format, "chatgpt-conversations");
    assert.match(texts, /raised beds/);
    assert.equal(texts.includes("abandoned branch"), false);
  });

  it("reads Claude content blocks and the latest parent chain", () => {
    const imports = inspectPaths([join(fixtures, "claude")]);
    const conversation = imports.find((item) => item.format === "claude-conversations")?.conversations[0];
    assert.ok(conversation);
    const texts = conversation.messages.map((message) => message.text).join("\n");
    assert.match(texts, /Two minutes is a solid starting point/);
    assert.equal(texts.includes("older retry"), false);
    assert.equal(texts.includes("hidden reasoning"), false);
    const memories = imports.find((item) => item.format === "claude-memories");
    assert.ok(memories && memories.memories.length >= 2);
  });

  it("groups Gemini turns by conversation URL and strips HTML", () => {
    const imports = inspectPaths([join(fixtures, "gemini/MyActivity.json")]);
    assert.equal(imports[0].conversations.length, 1);
    assert.equal(imports[0].conversations[0].messages.length, 4);
    assert.match(imports[0].conversations[0].messages[1].text, /Pinch the top leaves/);
    assert.equal(imports[0].conversations[0].messages[1].text.includes("<p>"), false);
  });

  it("imports generic JSON and Markdown with a generic label", () => {
    const json = inspectPaths([join(fixtures, "generic/notes.json")])[0];
    const md = inspectPaths([join(fixtures, "generic/note.md")])[0];
    assert.equal(json.verification, "generic");
    assert.equal(md.verification, "generic");
    assert.equal(json.conversations.length, 1);
    assert.match(md.memories[0].text, /pnpm/);
  });

  it("reads a ZIP export", () => {
    const dir = mkdtempSync(join(tmpdir(), "recallferry-zip-"));
    const zipPath = join(dir, "chatgpt.zip");
    const zip = writeZip([
      {
        name: "conversations.json",
        data: readFileSync(join(fixtures, "chatgpt/conversations.json")),
      },
    ]);
    writeFileSync(zipPath, zip);
    const imports = inspectPaths([zipPath]);
    assert.equal(imports[0].conversations.length, 1);
  });
});

describe("convert", () => {
  it("merges exports, removes duplicate memories, and redacts before writing output text", () => {
    const result = convertPaths(
      [join(fixtures, "chatgpt"), join(fixtures, "claude"), join(fixtures, "gemini")],
      { targets: ["portable", "claude-code", "codex", "openclaw", "hermes"], includeTranscripts: true },
    );
    assert.ok(result.bundle.conversations.length >= 3);
    const rendered = result.files.map((file) => file.contents).join("\n");
    assert.equal(rendered.includes("alex.gardener@example.com"), false);
    assert.equal(rendered.includes("sk-test-SYNTHETICKEY0001"), false);
    assert.equal(rendered.includes("415-555-0100"), false);
    assert.ok(result.redaction.total > 0);
    assert.ok(result.files.some((file) => file.relativePath === "portable/MEMORY.md"));
    assert.ok(result.files.some((file) => file.relativePath === "claude-code/CLAUDE.md"));
    assert.ok(result.files.some((file) => file.relativePath === "codex/AGENTS.md"));
    assert.ok(result.files.some((file) => file.relativePath === "codex/memories/memory_summary.md"));
    assert.ok(result.files.find((file) => file.relativePath === "codex/memories/memory_summary.md")?.contents.startsWith("v1\n"));
    assert.ok(result.files.some((file) => file.relativePath === "openclaw/USER.md"));
    assert.ok(result.files.some((file) => file.relativePath === "hermes/memories/MEMORY.md"));
    const hermes = result.files.find((file) => file.relativePath === "hermes/memories/USER.md");
    assert.ok(hermes);
    assert.ok(hermes.contents.length <= 1375);
  });

  it("deduplicates the same memory imported twice", () => {
    const result = convertPaths(
      [join(fixtures, "generic/note.md"), join(fixtures, "generic/note.md")],
      { targets: ["portable"], includeTranscripts: false },
    );
    assert.equal(result.bundle.memories.length, 1);
    assert.equal(result.bundle.duplicatesRemoved, 1);
  });
});

describe("cli", () => {
  it("prints help", () => {
    const result = cli(["--help"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /RecallFerry/);
    assert.match(result.stdout, /recallferry/);
    assert.match(result.stdout, /inspect/);
    assert.match(result.stdout, /--write/);
    assert.match(result.stdout, /formats/);
    assert.equal(result.stdout.includes("MemoryPort"), false);
  });

  it("lists formats with verification notes", () => {
    const result = cli(["formats"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /chatgpt/);
    assert.match(result.stdout, /observed-export/);
    assert.match(result.stdout, /generic/);
    assert.match(result.stdout, /hermes/);
  });

  it("previews without writing files", () => {
    const dir = mkdtempSync(join(tmpdir(), "recallferry-preview-"));
    const result = cli(["preview", join(fixtures, "chatgpt"), "--out", dir]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /Nothing was written/);
    assert.match(result.stdout, /--write/);
    assert.equal(existsSync(join(dir, "portable/MEMORY.md")), false);
  });

  it("refuses to write on convert without --write", () => {
    const dir = mkdtempSync(join(tmpdir(), "recallferry-nowrite-"));
    const result = cli(["convert", join(fixtures, "claude"), "--out", dir]);
    assert.equal(result.status, 0);
    assert.equal(existsSync(join(dir, "portable/MEMORY.md")), false);
  });

  it("writes files only with convert --write", () => {
    const dir = mkdtempSync(join(tmpdir(), "recallferry-write-"));
    mkdirSync(dir, { recursive: true });
    const result = cli([
      "convert",
      join(fixtures, "chatgpt"),
      join(fixtures, "gemini"),
      "--target",
      "portable,hermes",
      "--write",
      "--out",
      dir,
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(join(dir, "portable/MEMORY.md")), true);
    assert.equal(existsSync(join(dir, "portable/AGENTS.md")), true);
    assert.equal(existsSync(join(dir, "hermes/memories/USER.md")), true);
    assert.equal(existsSync(join(dir, "redaction-report.md")), true);
    const memory = readFileSync(join(dir, "portable/MEMORY.md"), "utf8");
    assert.equal(memory.includes("alex.gardener@example.com"), false);
    const report = readFileSync(join(dir, "redaction-report.md"), "utf8");
    assert.equal(report.includes("alex.gardener@example.com"), false);
    assert.match(report, /email/);
  });
});
