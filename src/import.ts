import { detectFile } from "./detect.js";
import { extractMemoriesFromConversations } from "./extract.js";
import { loadInput, parseJsonFile, type LoadedFile } from "./io.js";
import { parseChatGptConversations, parseChatGptMemories } from "./parsers/chatgpt.js";
import {
  parseClaudeConversations,
  parseClaudeManifest,
  parseClaudeMemories,
  parseClaudeProjects,
} from "./parsers/claude.js";
import { parseGeminiActivity } from "./parsers/gemini.js";
import { parseGenericJson, parseMarkdown } from "./parsers/generic.js";
import type { SourceImport } from "./types.js";

function importFile(file: LoadedFile, inputPath: string): SourceImport | null {
  const lower = file.name.toLowerCase();
  if (lower === "user.json" || lower === "users.json" || lower === "message_feedback.json") {
    return {
      inputPath: `${inputPath}:${file.path}`,
      source: "account-metadata",
      format: "skipped-account-file",
      verification: "observed-export",
      conversations: [],
      memories: [],
      warnings: [
        `${file.path}: skipped account metadata so emails, names, and phone numbers from the export profile are not copied into memory files.`,
      ],
    };
  }

  if (lower.endsWith(".md") || lower.endsWith(".markdown") || lower.endsWith(".txt")) {
    return parseMarkdown(file.text, `${inputPath}:${file.path}`);
  }

  if (!lower.endsWith(".json")) return null;

  let parsed: unknown;
  try {
    parsed = parseJsonFile(file);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      inputPath: `${inputPath}:${file.path}`,
      source: "unknown",
      format: "invalid-json",
      verification: "generic",
      conversations: [],
      memories: [],
      warnings: [message],
    };
  }

  const detection = detectFile(file, parsed);
  const label = `${inputPath}:${file.path}`;
  switch (detection.format) {
    case "chatgpt-conversations":
      return parseChatGptConversations(parsed, label);
    case "chatgpt-memory":
      return parseChatGptMemories(parsed, label);
    case "claude-conversations":
      return parseClaudeConversations(parsed, label);
    case "claude-memories":
      return parseClaudeMemories(parsed, label);
    case "claude-projects":
      return parseClaudeProjects(parsed, label);
    case "claude-manifest":
      return parseClaudeManifest(label);
    case "gemini-activity":
      return parseGeminiActivity(parsed, label);
    case "generic-json":
      return parseGenericJson(parsed, label);
    default:
      return {
        inputPath: label,
        source: "unknown",
        format: "unknown",
        verification: "generic",
        conversations: [],
        memories: [],
        warnings: [`${label}: could not detect a supported format.`],
      };
  }
}

export function importPath(inputPath: string): SourceImport[] {
  const files = loadInput(inputPath);
  if (files.length === 0) {
    return [
      {
        inputPath,
        source: "unknown",
        format: "empty",
        verification: "generic",
        conversations: [],
        memories: [],
        warnings: [`${inputPath}: no JSON or Markdown files were found.`],
      },
    ];
  }

  const imports: SourceImport[] = [];
  for (const file of files) {
    const imported = importFile(file, inputPath);
    if (!imported) continue;
    const extracted = extractMemoriesFromConversations(imported.conversations);
    imports.push({
      ...imported,
      memories: [...imported.memories, ...extracted],
    });
  }
  return imports;
}
