import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { FORMAT_CATALOG } from "./formats.js";
import { convertPaths, inspectPaths, writeOutput } from "./pipeline.js";
import type { TargetId } from "./types.js";
import { ALL_TARGETS } from "./writers.js";

const VERSION = "0.3.0";

function textResult(value: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
    isError,
  };
}

function localPaths(paths: string[]): string[] {
  if (paths.length === 0) throw new Error("Provide at least one local export path.");
  return paths.map((path) => {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(path)) {
      throw new Error("RecallFerry reads local files only. Pass a file or folder path, not a URL.");
    }
    const resolved = resolve(path);
    if (!existsSync(resolved)) throw new Error(`Path not found: ${resolved}`);
    return resolved;
  });
}

function selectedTargets(targets?: string[]): TargetId[] {
  if (!targets || targets.length === 0 || targets.includes("all")) return [...ALL_TARGETS];
  const selected: TargetId[] = [];
  for (const target of targets) {
    if (!ALL_TARGETS.includes(target as TargetId)) {
      throw new Error(`Unknown target "${target}". Use list_formats to see targets.`);
    }
    selected.push(target as TargetId);
  }
  return selected;
}

function summarize(paths: string[], targets: TargetId[], includeTranscripts: boolean) {
  const result = convertPaths(paths, { targets, includeTranscripts });
  return {
    conversations: result.bundle.conversations.length,
    memories: result.bundle.memories.length,
    duplicatesRemoved: result.bundle.duplicatesRemoved,
    redaction: result.redaction,
    sources: result.bundle.imports.map((item) => ({
      inputPath: item.inputPath,
      source: item.source,
      format: item.format,
      verification: item.verification,
      conversations: item.conversations.length,
      memories: item.memories.length,
    })),
    files: result.files.map((file) => file.relativePath),
    warnings: result.warnings,
    result,
  };
}

export function createRecallFerryServer(): McpServer {
  const server = new McpServer({ name: "recallferry", version: VERSION });

  server.registerTool(
    "list_formats",
    {
      description: "List the AI export sources and memory-file targets RecallFerry can convert. This tool reads no user files.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async () => textResult(FORMAT_CATALOG),
  );

  server.registerTool(
    "inspect_export",
    {
      description: "Detect the format of local export files and count conversations and memories. Writes nothing.",
      inputSchema: z.object({
        paths: z.array(z.string()).min(1).describe("Local ZIP, tgz, folder, JSON, CSV, HTML, Markdown, or rule file paths"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ paths }) => {
      try {
        const imports = inspectPaths(localPaths(paths));
        return textResult({
          imports: imports.map((item) => ({
            inputPath: item.inputPath,
            source: item.source,
            format: item.format,
            verification: item.verification,
            conversations: item.conversations.length,
            memories: item.memories.length,
            warnings: item.warnings,
          })),
        });
      } catch (error) {
        return textResult(error instanceof Error ? error.message : String(error), true);
      }
    },
  );

  server.registerTool(
    "preview_conversion",
    {
      description: "Convert local exports in memory, redact secrets, and list the files that would be written. Writes nothing.",
      inputSchema: z.object({
        paths: z.array(z.string()).min(1).describe("Local export paths"),
        targets: z.array(z.string()).optional().describe("Target ids, or omit for every target"),
        includeTranscripts: z.boolean().optional().describe("Include portable conversation Markdown. Default true."),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ paths, targets, includeTranscripts }) => {
      try {
        const summary = summarize(localPaths(paths), selectedTargets(targets), includeTranscripts ?? true);
        const { result: _result, ...preview } = summary;
        return textResult({ wrote: false, ...preview });
      } catch (error) {
        return textResult(error instanceof Error ? error.message : String(error), true);
      }
    },
  );

  server.registerTool(
    "convert_memory",
    {
      description:
        "Convert local exports to memory files. Preview is the default. Files are written only when write is true.",
      inputSchema: z.object({
        paths: z.array(z.string()).min(1).describe("Local export paths"),
        targets: z.array(z.string()).optional().describe("Target ids, or omit for every target"),
        out: z.string().optional().describe("Output directory. Used only when write is true. Default ./recallferry-out"),
        write: z.boolean().optional().describe("Set true to save files. Any other value leaves the disk unchanged."),
        includeTranscripts: z.boolean().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async ({ paths, targets, out, write, includeTranscripts }) => {
      try {
        const summary = summarize(localPaths(paths), selectedTargets(targets), includeTranscripts ?? true);
        const shouldWrite = write === true;
        if (shouldWrite) writeOutput(resolve(out ?? "./recallferry-out"), summary.result.files);
        const { result: _result, ...preview } = summary;
        return textResult({
          wrote: shouldWrite,
          out: shouldWrite ? resolve(out ?? "./recallferry-out") : null,
          ...preview,
        });
      } catch (error) {
        return textResult(error instanceof Error ? error.message : String(error), true);
      }
    },
  );

  return server;
}

export function startMcpServer(): void {
  serveStdio(() => createRecallFerryServer(), { legacy: "serve" });
  console.error("RecallFerry MCP server running on stdio");
}
