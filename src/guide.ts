import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { convertPaths, inspectPaths, writeOutput } from "./pipeline.js";
import type { TargetId } from "./types.js";
import { ALL_TARGETS } from "./writers.js";

export interface GuideIo {
  question(prompt: string): Promise<string>;
  write(text: string): void;
}

function defaultIo(): GuideIo & { close(): void } {
  const rl = createInterface({ input: stdin, output: stdout, terminal: stdin.isTTY === true });
  const lines = rl[Symbol.asyncIterator]();
  return {
    async question(prompt) {
      stdout.write(prompt);
      const next = await lines.next();
      return next.done ? "" : String(next.value);
    },
    write: (text) => stdout.write(text),
    close: () => rl.close(),
  };
}

function parseTargetAnswer(answer: string): TargetId[] {
  const trimmed = answer.trim().toLowerCase();
  if (!trimmed || trimmed === "all") return [...ALL_TARGETS];
  const targets: TargetId[] = [];
  for (const part of trimmed.split(",").map((item) => item.trim()).filter(Boolean)) {
    if (!ALL_TARGETS.includes(part as TargetId)) {
      throw new Error(`Unknown target "${part}". Type all, or a comma-separated list from: ${ALL_TARGETS.join(", ")}`);
    }
    targets.push(part as TargetId);
  }
  return targets;
}

export async function runGuide(io?: GuideIo): Promise<number> {
  const session = io ?? defaultIo();
  const owned = io === undefined;
  try {
    session.write("RecallFerry guided setup\n");
    session.write("This stays on your computer. Nothing is uploaded, and nothing is saved until you confirm.\n\n");
    const pathAnswer = (await session.question("Where is the export? Enter a ZIP, .tgz, folder, or file path: ")).trim();
    if (!pathAnswer) {
      session.write("No path entered. Nothing was changed.\n");
      return 1;
    }
    const inputPath = resolve(pathAnswer);
    if (!existsSync(inputPath)) {
      session.write(`Path not found: ${inputPath}\n`);
      return 1;
    }

    const imports = inspectPaths([inputPath]);
    session.write("\nWhat RecallFerry found:\n");
    for (const item of imports) {
      session.write(`- ${item.source}: ${item.conversations.length} conversations, ${item.memories.length} memories (${item.format})\n`);
    }

    session.write(`\nDestinations: ${ALL_TARGETS.join(", ")}\n`);
    const targetAnswer = await session.question("Where should the memory go? Type all, or a comma-separated list [all]: ");
    const targets = parseTargetAnswer(targetAnswer);
    const outAnswer = (await session.question("Output folder [./recallferry-out]: ")).trim() || "./recallferry-out";

    const result = convertPaths([inputPath], { targets, includeTranscripts: true });
    session.write("\nPreview. Nothing has been written yet.\n");
    session.write(`Conversations: ${result.bundle.conversations.length}\n`);
    session.write(`Memories: ${result.bundle.memories.length}\n`);
    session.write(`Duplicates removed: ${result.bundle.duplicatesRemoved}\n`);
    session.write(`Redactions: ${result.redaction.total}\n`);
    session.write("Files:\n");
    for (const file of result.files) session.write(`  ${file.relativePath}\n`);
    if (result.warnings.length) {
      session.write("Notes:\n");
      for (const warning of result.warnings) session.write(`  ${warning}\n`);
    }

    const confirm = (await session.question("\nSave these files? Type yes to write, or anything else to stop: ")).trim().toLowerCase();
    if (confirm !== "yes" && confirm !== "y") {
      session.write("Stopped. No files were written.\n");
      return 0;
    }
    writeOutput(resolve(outAnswer), result.files);
    session.write(`Saved ${result.files.length} files to ${resolve(outAnswer)}\n`);
    session.write("Review the files before loading them into an assistant.\n");
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    session.write(`RecallFerry error: ${message}\n`);
    return 1;
  } finally {
    if (owned && "close" in session && typeof session.close === "function") session.close();
  }
}
