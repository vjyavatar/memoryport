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
import {
  parseCharacterAiMessages,
  parseCopilotCsv,
  parseDeepSeekLegacy,
  parseDeepSeekSession,
  parseGrokExport,
  parseRecallFerryJson,
  parseMetaAiHtml,
  parseMetaAiJson,
  parseMistralChat,
  parsePerplexityExport,
  parsePiHistory,
  parseRuleFile,
} from "./parsers/extra.js";
import { parseGeminiActivity } from "./parsers/gemini.js";
import { parseGenericJson, parseMarkdown } from "./parsers/generic.js";
import type { SourceImport } from "./types.js";

function skipped(label: string, warning: string): SourceImport {
  return {
    inputPath: label,
    source: "account-metadata",
    format: "skipped-account-file",
    verification: "observed-export",
    conversations: [],
    memories: [],
    warnings: [warning],
  };
}

function importFile(file: LoadedFile, inputPath: string): SourceImport | null {
  const lower = file.name.toLowerCase();
  const label = `${inputPath}:${file.path}`;
  if (lower === "user.json" || lower === "users.json" || lower === "message_feedback.json") {
    return skipped(
      label,
      `${file.path}: skipped account metadata so emails, names, and phone numbers from the export profile are not copied into memory files.`,
    );
  }

  const detectionHint = detectFile(file);
  if (detectionHint.format === "rule-file") {
    return parseRuleFile(file.text, label, "rules");
  }
  if (lower.endsWith(".csv")) {
    const parsed = parseCopilotCsv(file.text, label);
    if (parsed) return parsed;
    return {
      inputPath: label,
      source: "generic-csv",
      format: "generic-csv",
      verification: "generic",
      conversations: [],
      memories: file.text.trim() ? [{ text: file.text.trim(), kind: "fact", source: "generic-csv" }] : [],
      warnings: [`${label}: CSV headers were not a recognized Copilot export. The file was kept as one generic note.`],
    };
  }
  if (lower.endsWith(".html") || lower.endsWith(".htm")) {
    if (/meta ai|conversation with meta ai/i.test(file.text)) return parseMetaAiHtml(file.text, label);
    return {
      inputPath: label,
      source: "generic-html",
      format: "generic-html",
      verification: "generic",
      conversations: [],
      memories: [],
      warnings: [`${label}: HTML file was not recognized as a Meta AI conversation export and was skipped.`],
    };
  }
  if (lower.endsWith(".md") || lower.endsWith(".markdown") || lower.endsWith(".txt")) {
    return parseMarkdown(file.text, label);
  }

  if (!lower.endsWith(".json")) return null;

  let parsed: unknown;
  try {
    parsed = parseJsonFile(file);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      inputPath: label,
      source: "unknown",
      format: "invalid-json",
      verification: "generic",
      conversations: [],
      memories: [],
      warnings: [message],
    };
  }

  const detection = detectFile(file, parsed);
  switch (detection.format) {
    case "recallferry-json":
      return parseRecallFerryJson(parsed, label);
    case "pi-history":
      return parsePiHistory(parsed, label);
    case "grok-backend":
      return parseGrokExport(parsed, label);
    case "perplexity-conversations":
      return parsePerplexityExport(parsed, label);
    case "deepseek-session":
      return parseDeepSeekSession(parsed, label);
    case "deepseek-conversations":
      return parseDeepSeekLegacy(parsed, label);
    case "deepseek-manifest":
    case "deepseek-index":
      return {
        inputPath: label,
        source: "deepseek",
        format: detection.format,
        verification: "official-docs",
        conversations: [],
        memories: [],
        warnings: [`${label}: DeepSeek export index file. Conversations are read from chat_sessions JSON files.`],
      };
    case "mistral-chat":
      return parseMistralChat(parsed, label, file.name);
    case "meta-ai-json":
      return parseMetaAiJson(parsed, label);
    case "character-ai-messages":
      return parseCharacterAiMessages(parsed, label);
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
        warnings: [`${inputPath}: no JSON, CSV, HTML, Markdown, or rule files were found.`],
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
