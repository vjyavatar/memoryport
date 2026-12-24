import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "../src");

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (full.endsWith(".ts")) files.push(full);
  }
  return files;
}

describe("local only", () => {
  it("does not import network modules or call fetch", () => {
    const banned = [
      /from ["']node:http["']/,
      /from ["']node:https["']/,
      /from ["']node:net["']/,
      /from ["']node:dgram["']/,
      /from ["']node:dns["']/,
      /from ["']node:tls["']/,
      /\bfetch\s*\(/,
      /\bXMLHttpRequest\b/,
    ];
    for (const file of walk(srcRoot)) {
      const text = readFileSync(file, "utf8");
      for (const pattern of banned) {
        assert.equal(pattern.test(text), false, `${file} matched ${pattern}`);
      }
    }
  });
});
