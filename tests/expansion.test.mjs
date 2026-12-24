import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { convertPaths, inspectPaths } from "../dist/pipeline.js";
import { writeTar } from "../dist/tar.js";
import { ALL_TARGETS } from "../dist/writers.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "tests/fixtures");

const sources = [
  ["chatgpt", join(fixtures, "chatgpt")],
  ["claude", join(fixtures, "claude")],
  ["gemini", join(fixtures, "gemini/MyActivity.json")],
  ["grok", join(fixtures, "grok/prod-grok-backend.json")],
  ["copilot", join(fixtures, "copilot/copilot-activity-history.csv")],
  ["perplexity", join(fixtures, "perplexity")],
  ["deepseek", join(fixtures, "deepseek")],
  ["deepseek-legacy", join(fixtures, "deepseek-legacy/conversations.json")],
  ["mistral", join(fixtures, "mistral/chat-synth-1.json")],
  ["meta-ai", join(fixtures, "meta-ai/conversations.json")],
  ["pi", join(fixtures, "pi/pi-user-history.json")],
  ["character-ai", join(fixtures, "character-ai/message.json")],
  ["cursor", join(fixtures, "cursor")],
  ["recallferry", join(fixtures, "recallferry/recallferry.json")],
  ["generic-json", join(fixtures, "generic/notes.json")],
  ["markdown", join(fixtures, "generic/note.md")],
];

const markers = {
  portable: "portable/MEMORY.md",
  "portable-json": "portable-json/recallferry.json",
  "claude-code": "claude-code/CLAUDE.md",
  codex: "codex/AGENTS.md",
  openclaw: "openclaw/USER.md",
  hermes: "hermes/memories/MEMORY.md",
  cursor: "cursor/.cursor/rules/imported-memory.mdc",
  "gemini-cli": "gemini-cli/GEMINI.md",
  "github-copilot": "github-copilot/.github/copilot-instructions.md",
  windsurf: "windsurf/.devin/rules/imported-memory.md",
  cline: "cline/.clinerules/imported-memory.md",
  roo: "roo/.roo/rules/imported-memory.md",
  continue: "continue/.continue/rules/imported-memory.md",
  aider: "aider/CONVENTIONS.md",
  "grok-build": "grok-build/AGENTS.md",
};

function cli(args, options = {}) {
  return spawnSync(process.execPath, [join(root, "dist/cli.js"), ...args], {
    cwd: root,
    encoding: "utf8",
    ...options,
  });
}

describe("new importers", () => {
  it("reads Grok, Copilot, Perplexity, DeepSeek, Mistral, Meta AI, Pi, Character.AI, Cursor rules, and RecallFerry JSON", () => {
    const grok = inspectPaths([join(fixtures, "grok/prod-grok-backend.json")])[0];
    assert.equal(grok.format, "grok-backend");
    assert.match(grok.conversations[0].messages.map((message) => message.text).join("\n"), /balcony herbs/);
    assert.equal(grok.conversations[0].messages[1].role, "assistant");
    assert.equal(grok.conversations[0].messages[2].role, "assistant");

    const copilot = inspectPaths([join(fixtures, "copilot")])[0];
    assert.equal(copilot.format, "copilot-csv");
    assert.match(copilot.conversations[0].messages[0].text, /synthetic fixtures/);

    const perplexity = inspectPaths([join(fixtures, "perplexity")])[0];
    assert.equal(perplexity.format, "perplexity-conversations");
    assert.equal(perplexity.conversations[0].messages.length, 2);

    const deepseek = inspectPaths([join(fixtures, "deepseek")]);
    const session = deepseek.find((item) => item.format === "deepseek-session");
    assert.ok(session);
    const deepseekText = session.conversations[0].messages.map((message) => message.text).join("\n");
    assert.match(deepseekText, /tomatoes/);
    assert.equal(deepseekText.includes("hidden reasoning"), false);
    assert.equal(deepseekText.includes("abandoned branch"), false);
    assert.equal(deepseek.some((item) => item.warnings.some((warning) => warning.includes("deepseek.user@example.com"))), false);

    const legacy = inspectPaths([join(fixtures, "deepseek-legacy/conversations.json")])[0];
    assert.equal(legacy.format, "deepseek-conversations");
    assert.match(legacy.conversations[0].messages[0].text, /Call me Sam/);

    const mistral = inspectPaths([join(fixtures, "mistral/chat-synth-1.json")])[0];
    assert.equal(mistral.format, "mistral-chat");
    assert.match(mistral.conversations[0].messages[1].text, /centimeters/);
    assert.equal(mistral.conversations[0].messages.some((message) => message.text.includes("hidden tool")), false);

    const meta = inspectPaths([join(fixtures, "meta-ai/conversations.json")])[0];
    assert.equal(meta.format, "meta-ai-json");
    assert.match(meta.conversations[0].messages[0].text, /raised beds/);

    const metaHtml = inspectPaths([join(fixtures, "meta-ai/your_ai_conversations.html")])[0];
    assert.equal(metaHtml.format, "meta-ai-html");
    assert.match(metaHtml.conversations[0].messages[1].text, /Morning watering/);

    const pi = inspectPaths([join(fixtures, "pi/pi-user-history.json")])[0];
    assert.equal(pi.format, "pi-history");
    assert.equal(pi.verification, "official-docs");
    assert.match(pi.conversations[0].messages[0].text, /community garden/);
    assert.equal(JSON.stringify(pi).includes("pi.user@example.com"), false);

    const character = inspectPaths([join(fixtures, "character-ai")])[0];
    assert.equal(character.format, "character-ai-messages");
    assert.match(character.memories[0].text, /synthetic character chat/);
    assert.equal(character.conversations.length, 0);

    const cursor = inspectPaths([join(fixtures, "cursor")]);
    assert.ok(cursor.every((item) => item.format === "rule-file"));
    assert.match(cursor.map((item) => item.memories[0]?.text ?? "").join("\n"), /raised beds/);

    const portable = inspectPaths([join(fixtures, "recallferry/recallferry.json")])[0];
    assert.equal(portable.format, "recallferry-json");
    assert.match(portable.memories[0].text, /shed key/);

    const legacyPortable = inspectPaths([join(fixtures, "memoryport/memoryport.json")])[0];
    assert.equal(legacyPortable.format, "recallferry-json");
    assert.equal(legacyPortable.source, "recallferry");
    assert.match(legacyPortable.memories[0].text, /shed key/);
  });

  it("reads a tgz archive", () => {
    const dir = mkdtempSync(join(tmpdir(), "recallferry-tgz-"));
    const archive = join(dir, "grok.tgz");
    const tar = writeTar([
      { name: "prod-grok-backend.json", data: readFileSync(join(fixtures, "grok/prod-grok-backend.json")) },
    ]);
    writeFileSync(archive, gzipSync(tar));
    const imports = inspectPaths([archive]);
    assert.equal(imports[0].format, "grok-backend");
    assert.equal(imports[0].conversations.length, 1);
  });
});

describe("new targets and all-source conversion", () => {
  it("writes every target layout", () => {
    const result = convertPaths([join(fixtures, "chatgpt")], { targets: ALL_TARGETS, includeTranscripts: false });
    for (const target of ALL_TARGETS) {
      assert.ok(result.files.some((file) => file.relativePath === markers[target]), target);
    }
    const cursorRule = result.files.find((file) => file.relativePath === markers.cursor);
    assert.match(cursorRule.contents, /alwaysApply: true/);
    const continueRule = result.files.find((file) => file.relativePath === markers.continue);
    assert.match(continueRule.contents, /name: Imported assistant memory/);
    const aider = result.files.find((file) => file.relativePath === "aider/.aider.conf.yml");
    assert.match(aider.contents, /read: CONVENTIONS.md/);
    const json = result.files.find((file) => file.relativePath === markers["portable-json"]);
    assert.equal(JSON.parse(json.contents).format, "recallferry");
  });

  it("converts each supported source to every target", () => {
    for (const [name, path] of sources) {
      const result = convertPaths([path], { targets: ALL_TARGETS, includeTranscripts: false });
      assert.ok(result.bundle.conversations.length + result.bundle.memories.length > 0, name);
      for (const target of ALL_TARGETS) {
        assert.ok(result.files.some((file) => file.relativePath === markers[target]), `${name} -> ${target}`);
      }
      const rendered = result.files.map((file) => file.contents).join("\n");
      assert.equal(rendered.includes("alex.gardener@example.com"), false, name);
      assert.equal(rendered.includes("pi.user@example.com"), false, name);
    }
  });
});

describe("guided mode and --all", () => {
  it("writes every target when --all and --write are set", () => {
    const dir = mkdtempSync(join(tmpdir(), "recallferry-all-"));
    const result = cli(["convert", join(fixtures, "grok/prod-grok-backend.json"), "--all", "--write", "--out", dir, "--no-transcripts"]);
    assert.equal(result.status, 0, result.stderr);
    for (const target of ALL_TARGETS) {
      assert.equal(existsSync(join(dir, markers[target])), true, target);
    }
  });

  it("runs the guide from piped answers and writes only after yes", () => {
    const dir = mkdtempSync(join(tmpdir(), "recallferry-guide-"));
    const input = [join(fixtures, "pi/pi-user-history.json"), "portable", dir, "yes", ""].join("\n");
    const result = cli(["guide"], { input });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.match(result.stdout, /guided setup/);
    assert.equal(existsSync(join(dir, "portable/MEMORY.md")), true);
  });

  it("does not write when the guide is not confirmed", () => {
    const dir = mkdtempSync(join(tmpdir(), "recallferry-guide-no-"));
    const input = [join(fixtures, "generic/note.md"), "portable", dir, "no", ""].join("\n");
    const result = cli(["guide"], { input });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(existsSync(join(dir, "portable/MEMORY.md")), false);
  });
});
