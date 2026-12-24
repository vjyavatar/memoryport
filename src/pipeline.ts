import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { importPath } from "./import.js";
import { mergeImports } from "./merge.js";
import { formatRedactionReport, mergeHits, redactText } from "./redact.js";
import type { ConvertOptions, ConvertResult, MergedBundle, OutputFile, SourceImport } from "./types.js";
import { writeTargets } from "./writers.js";

function redactBundle(bundle: MergedBundle): { bundle: MergedBundle; hits: ReturnType<typeof redactText>["hits"][] } {
  const hits: ReturnType<typeof redactText>["hits"][] = [];
  const conversations = bundle.conversations.map((conversation) => ({
    ...conversation,
    title: take(conversation.title, hits),
    messages: conversation.messages.map((message) => ({
      ...message,
      text: take(message.text, hits),
    })),
  }));
  const memories = bundle.memories.map((memory) => ({
    ...memory,
    text: take(memory.text, hits),
  }));
  return { bundle: { ...bundle, conversations, memories }, hits };
}

function take(text: string, hits: ReturnType<typeof redactText>["hits"][]): string {
  const result = redactText(text);
  if (result.hits.length) hits.push(result.hits);
  return result.text;
}

export function inspectPaths(paths: string[]): SourceImport[] {
  return paths.flatMap((path) => importPath(path));
}

export function convertPaths(paths: string[], options: ConvertOptions): ConvertResult {
  const imports = inspectPaths(paths);
  const merged = mergeImports(imports);
  const redacted = redactBundle(merged);
  const written = writeTargets(redacted.bundle, options);
  const redaction = mergeHits(redacted.hits);
  const files: OutputFile[] = [
    ...written.files,
    { relativePath: "redaction-report.md", contents: formatRedactionReport(redaction) },
  ];
  return {
    bundle: redacted.bundle,
    redaction,
    files,
    warnings: [...redacted.bundle.warnings, ...written.warnings],
  };
}

export function writeOutput(outDir: string, files: OutputFile[]): void {
  for (const file of files) {
    const full = join(outDir, file.relativePath);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, file.contents, "utf8");
  }
}
