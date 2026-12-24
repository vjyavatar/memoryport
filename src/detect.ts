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
  | "generic-json"
  | "markdown"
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
  return { format: "unknown", source: "unknown", verification: "generic" };
}

export function detectFile(file: LoadedFile, parsed?: unknown): Detection {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".md") || lower.endsWith(".markdown") || lower.endsWith(".txt")) {
    return { format: "markdown", source: "markdown", verification: "generic" };
  }
  if (parsed !== undefined) return detectJson(parsed, file.name);
  return { format: "unknown", source: "unknown", verification: "generic" };
}
