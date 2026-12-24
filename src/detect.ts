import {
  looksLikeCharacterAiMessages,
  looksLikeDeepSeekLegacy,
  looksLikeDeepSeekSession,
  looksLikeGrokExport,
  looksLikeMetaAiJson,
  looksLikeMistralChat,
  looksLikePerplexityExport,
  looksLikePiHistory,
} from "./parsers/extra.js";
import { asArray, asRecord, asString } from "./text.js";
import type { LoadedFile } from "./io.js";

export type DetectedFormat =
  | "chatgpt-conversations"
  | "chatgpt-memory"
  | "claude-conversations"
  | "claude-memories"
  | "claude-projects"
  | "claude-manifest"
  | "gemini-activity"
  | "grok-backend"
  | "perplexity-conversations"
  | "deepseek-session"
  | "deepseek-conversations"
  | "deepseek-manifest"
  | "deepseek-index"
  | "mistral-chat"
  | "meta-ai-json"
  | "pi-history"
  | "character-ai-messages"
  | "recallferry-json"
  | "generic-json"
  | "markdown"
  | "rule-file"
  | "copilot-csv"
  | "meta-ai-html"
  | "unknown";

export interface Detection {
  format: DetectedFormat;
  source: string;
  verification: "observed-export" | "official-docs" | "generic";
}

function looksLikeChatGptConversation(value: unknown): boolean {
  const record = asRecord(value);
  if (!record) return false;
  return Boolean(asRecord(record.mapping)) && ("current_node" in record || "title" in record);
}

function looksLikeClaudeConversation(value: unknown): boolean {
  const record = asRecord(value);
  if (!record) return false;
  return Array.isArray(record.chat_messages);
}

function looksLikeGeminiEntry(value: unknown): boolean {
  const record = asRecord(value);
  if (!record) return false;
  const header = asString(record.header) ?? "";
  const products = asArray(record.products)?.map((item) => String(item)) ?? [];
  const productHit =
    /gemini|bard/i.test(header) || products.some((product) => /gemini|bard/i.test(product));
  if (!productHit) return false;
  return Boolean(record.title || record.time || record.safeHtmlItem || record.userInteractions || record.details);
}

function looksLikeChatGptMemory(value: unknown): boolean {
  const record = asRecord(value);
  if (!record) return false;
  return typeof record.content === "string" && ("enabled" in record || "id" in record);
}

function looksLikeClaudeMemories(value: unknown): boolean {
  const record = asRecord(value);
  if (!record) return false;
  return "conversations_memory" in record || "project_memories" in record;
}

export function detectJson(value: unknown, fileName: string): Detection {
  const array = asArray(value);
  const sample = array?.[0];
  const record = asRecord(value);

  if (record?.format === "recallferry" || record?.format === "memoryport") {
    return { format: "recallferry-json", source: "recallferry", verification: "generic" };
  }
  if (looksLikePiHistory(value)) {
    return { format: "pi-history", source: "pi", verification: "official-docs" };
  }
  if (looksLikeGrokExport(value)) {
    return { format: "grok-backend", source: "grok", verification: "observed-export" };
  }
  if (looksLikePerplexityExport(value, fileName)) {
    return { format: "perplexity-conversations", source: "perplexity", verification: "observed-export" };
  }
  if (looksLikeDeepSeekSession(value)) {
    return { format: "deepseek-session", source: "deepseek", verification: "official-docs" };
  }
  if (looksLikeDeepSeekLegacy(value)) {
    return { format: "deepseek-conversations", source: "deepseek", verification: "observed-export" };
  }
  if (looksLikeMistralChat(value, fileName)) {
    return { format: "mistral-chat", source: "mistral", verification: "observed-export" };
  }
  if (looksLikeMetaAiJson(value)) {
    return { format: "meta-ai-json", source: "meta-ai", verification: "observed-export" };
  }
  if (looksLikeCharacterAiMessages(value, fileName)) {
    return { format: "character-ai-messages", source: "character-ai", verification: "observed-export" };
  }
  if (record && typeof record.export_format_version === "number" && /manifest\.json$/i.test(fileName)) {
    return { format: "deepseek-manifest", source: "deepseek", verification: "official-docs" };
  }
  if (array && /chat_session_index\.json$/i.test(fileName) && array.every((item) => typeof asRecord(item)?.id === "string")) {
    return { format: "deepseek-index", source: "deepseek", verification: "official-docs" };
  }
  if (array && array.some(looksLikeChatGptConversation)) {
    return { format: "chatgpt-conversations", source: "chatgpt", verification: "observed-export" };
  }
  if (array && array.some(looksLikeClaudeConversation)) {
    return { format: "claude-conversations", source: "claude", verification: "observed-export" };
  }
  if (array && array.some(looksLikeGeminiEntry)) {
    return { format: "gemini-activity", source: "gemini", verification: "observed-export" };
  }
  if (array && array.some(looksLikeChatGptMemory) && /memor/i.test(fileName)) {
    return { format: "chatgpt-memory", source: "chatgpt", verification: "observed-export" };
  }
  if (array && array.some(looksLikeClaudeMemories)) {
    return { format: "claude-memories", source: "claude", verification: "observed-export" };
  }
  if (record && looksLikeClaudeMemories(record)) {
    return { format: "claude-memories", source: "claude", verification: "observed-export" };
  }
  if (array && /projects\.json$/i.test(fileName) && array.some((item) => asRecord(item)?.prompt_template !== undefined || asRecord(item)?.docs !== undefined)) {
    return { format: "claude-projects", source: "claude", verification: "observed-export" };
  }
  if (record && Array.isArray(record.data_files) && /manifest\.json$/i.test(fileName)) {
    return { format: "claude-manifest", source: "claude", verification: "observed-export" };
  }
  if (array || record) {
    return { format: "generic-json", source: "generic-json", verification: "generic" };
  }
  void sample;
  return { format: "unknown", source: "unknown", verification: "generic" };
}

export function isRulePath(file: LoadedFile): boolean {
  const path = file.path.replace(/\\/g, "/").toLowerCase();
  const name = file.name.toLowerCase();
  if (name.endsWith(".mdc")) return true;
  if (name.endsWith(".instructions.md")) return true;
  if (["agents.md", "claude.md", "gemini.md", "conventions.md", "copilot-instructions.md", ".roorules", ".windsurfrules", ".cursorrules"].includes(name)) {
    return true;
  }
  return /(?:^|\/)(?:\.cursor\/rules|\.grok\/rules|\.clinerules|\.cline\/rules|\.roo\/rules|\.continue\/rules|\.devin\/rules|\.windsurf\/rules)\//.test(path)
    && (name.endsWith(".md") || name.endsWith(".txt"));
}

export function detectFile(file: LoadedFile, parsed?: unknown): Detection {
  const lower = file.name.toLowerCase();
  if (isRulePath(file)) {
    return { format: "rule-file", source: "rules", verification: "official-docs" };
  }
  if (lower.endsWith(".csv")) {
    return { format: "copilot-csv", source: "copilot", verification: "observed-export" };
  }
  if (lower.endsWith(".html") || lower.endsWith(".htm")) {
    return { format: "meta-ai-html", source: "meta-ai", verification: "observed-export" };
  }
  if (lower.endsWith(".md") || lower.endsWith(".markdown") || lower.endsWith(".txt")) {
    return { format: "markdown", source: "markdown", verification: "generic" };
  }
  if (parsed !== undefined) return detectJson(parsed, file.name);
  return { format: "unknown", source: "unknown", verification: "generic" };
}
