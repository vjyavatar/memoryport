#!/usr/bin/env node
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { formatCatalogText } from "./formats.js";
import { runGuide } from "./guide.js";
import { convertPaths, inspectPaths, writeOutput } from "./pipeline.js";
import type { TargetId } from "./types.js";
import { ALL_TARGETS } from "./writers.js";

const VERSION = "0.3.0";

interface CliOptions {
  command: "inspect" | "preview" | "convert" | "formats" | "guide" | "help" | "version";
  paths: string[];
  out: string;
  targets: TargetId[];
  write: boolean;
  includeTranscripts: boolean;
  json: boolean;
}

function helpText(): string {
  return `RecallFerry ${VERSION}
Move AI memory and chat history between assistants and coding agents.

Usage:
  recallferry
  recallferry [command] [options] <paths...>

Run with no arguments in a terminal to start the guided setup.
It asks for the export, shows what was detected, asks where the memory should go,
shows a preview, and writes files only after you type yes.

Commands:
  inspect    Detect export formats and summarize what RecallFerry can read
  preview    Convert in memory and show the files that would be written (default)
  convert    Same review as preview; add --write to save files
  formats    List supported sources and targets, with verification notes
  guide      Start the guided setup
  mcp        Start the local MCP server on stdio

Options:
  -o, --out <dir>         Output directory (default: ./recallferry-out)
  -t, --target <list>     One or more targets, or all
                          Default: all
      --all               Write every supported target
      --write             Write files. Without this flag, nothing is saved
      --no-transcripts    Skip conversation Markdown files
      --json              Print machine-readable JSON
  -h, --help              Show this help
  -v, --version           Show the version

Examples:
  recallferry
  recallferry inspect ./chatgpt-export.zip
  recallferry preview ./grok-export.zip ./claude-export
  recallferry convert ./gemini-takeout.zip --all --write --out ./memory
  recallferry mcp

Privacy:
  RecallFerry runs locally. It makes no network calls and writes nothing unless you pass --write
  or confirm the guided save. Secrets and obvious personal identifiers are redacted.
`;
}

function parseTargets(value: string): TargetId[] {
  const parts = value.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.includes("all")) return [...ALL_TARGETS];
  const targets: TargetId[] = [];
  for (const part of parts) {
    if (!ALL_TARGETS.includes(part as TargetId)) {
      throw new Error(`Unknown target "${part}". Use formats to list targets.`);
    }
    targets.push(part as TargetId);
  }
  if (targets.length === 0) throw new Error("No targets selected.");
  return targets;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    command: "preview",
    paths: [],
    out: "./recallferry-out",
    targets: [...ALL_TARGETS],
    write: false,
    includeTranscripts: true,
    json: false,
  };

  const args = [...argv];
  if (args[0] && !args[0].startsWith("-") && ["inspect", "preview", "convert", "formats", "guide", "help"].includes(args[0])) {
    options.command = args.shift() as CliOptions["command"];
  }

  while (args.length > 0) {
    const arg = args.shift();
    if (!arg) break;
    if (arg === "-h" || arg === "--help") options.command = "help";
    else if (arg === "-v" || arg === "--version") options.command = "version";
    else if (arg === "--write") options.write = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "--all") options.targets = [...ALL_TARGETS];
    else if (arg === "--guide") options.command = "guide";
    else if (arg === "--no-transcripts") options.includeTranscripts = false;
    else if (arg === "-o" || arg === "--out") {
      const value = args.shift();
      if (!value) throw new Error("--out requires a directory");
      options.out = value;
    } else if (arg === "-t" || arg === "--target") {
      const value = args.shift();
      if (!value) throw new Error("--target requires a value");
      options.targets = parseTargets(value);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      options.paths.push(arg);
    }
  }

  return options;
}

function printInspect(paths: string[], json: boolean): void {
  const imports = inspectPaths(paths);
  if (json) {
    console.log(JSON.stringify({ imports }, null, 2));
    return;
  }
  console.log("RecallFerry looked at your files.");
  console.log("");
  for (const item of imports) {
    console.log(`- ${item.inputPath}`);
    console.log(`  This looks like ${item.source} (${item.format}, ${item.verification}).`);
    console.log(`  Found ${item.conversations.length} conversations and ${item.memories.length} memory notes.`);
    for (const warning of item.warnings) console.log(`  Note: ${warning}`);
  }
}

function printPreview(paths: string[], options: CliOptions, wrote: boolean): void {
  const result = convertPaths(paths, {
    targets: options.targets,
    includeTranscripts: options.includeTranscripts,
  });

  if (wrote) writeOutput(resolve(options.out), result.files);

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          wrote,
          out: wrote ? resolve(options.out) : null,
          conversations: result.bundle.conversations.length,
          memories: result.bundle.memories.length,
          duplicatesRemoved: result.bundle.duplicatesRemoved,
          redaction: result.redaction,
          files: result.files.map((file) => file.relativePath),
          warnings: result.warnings,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(wrote ? "RecallFerry saved the converted memory files." : "RecallFerry preview. Nothing was written.");
  console.log("");
  console.log("Sources");
  for (const item of result.bundle.imports) {
    console.log(
      `  ${item.inputPath}: ${item.source} / ${item.format} [${item.verification}] — ${item.conversations.length} conversations, ${item.memories.length} memories`,
    );
  }
  console.log("");
  console.log("After merging");
  console.log(`  conversations: ${result.bundle.conversations.length}`);
  console.log(`  memories: ${result.bundle.memories.length}`);
  console.log(`  duplicates removed: ${result.bundle.duplicatesRemoved}`);
  console.log("");
  console.log("Redactions");
  if (result.redaction.total === 0) console.log("  none");
  else for (const hit of result.redaction.hits) console.log(`  ${hit.kind}: ${hit.count}`);
  console.log("");
  console.log(wrote ? `Wrote ${result.files.length} files to ${resolve(options.out)}` : "Would write");
  for (const file of result.files) console.log(`  ${file.relativePath}`);
  if (result.warnings.length) {
    console.log("");
    console.log("Notes");
    for (const warning of result.warnings) console.log(`  ${warning}`);
  }
  if (!wrote) {
    console.log("");
    console.log("Review this preview, then re-run with --write to save these files.");
  }
}

export async function run(argv: string[]): Promise<number> {
  try {
    if (argv[0] === "mcp") {
      const { startMcpServer } = await import("./mcp.js");
      startMcpServer();
      await new Promise(() => {});
      return 0;
    }
    if (argv.length === 0) {
      if (process.stdin.isTTY) return await runGuide();
      console.error("RecallFerry needs an export path when it is not running in a terminal.\n");
      console.log(helpText());
      return 1;
    }
    const options = parseArgs(argv);
    if (options.command === "help") {
      console.log(helpText());
      return 0;
    }
    if (options.command === "version") {
      console.log(VERSION);
      return 0;
    }
    if (options.command === "formats") {
      console.log(formatCatalogText());
      return 0;
    }
    if (options.command === "guide") {
      return await runGuide();
    }
    if (options.paths.length === 0) {
      console.error("RecallFerry needs at least one export path.\n");
      console.log(helpText());
      return 1;
    }
    for (const path of options.paths) {
      if (!existsSync(path)) {
        console.error(`Path not found: ${path}`);
        return 1;
      }
    }
    if (options.command === "inspect") {
      printInspect(options.paths, options.json);
      return 0;
    }
    const wrote = options.command === "convert" && options.write;
    if (options.command === "convert" && !options.write) {
      printPreview(options.paths, options, false);
      return 0;
    }
    if (options.command === "preview" && options.write) {
      console.error("preview never writes files. Use convert --write to save output.");
      return 1;
    }
    printPreview(options.paths, options, wrote);
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`RecallFerry error: ${message}`);
    return 1;
  }
}

const exitCode = await run(process.argv.slice(2));
process.exitCode = exitCode;
