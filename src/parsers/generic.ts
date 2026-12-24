import type { Conversation, MemoryFact, Message, Role, SourceImport } from "../types.js";
import { asArray, asRecord, asString, isoFromUnknown, normalizeText } from "../text.js";

function roleOf(value: unknown): Role | null {
  const role = asString(value)?.toLowerCase();
  if (role === "user" || role === "human") return "user";
  if (role === "assistant" || role === "model" || role === "bot") return "assistant";
  if (role === "system") return "system";
  if (role === "tool") return "tool";
  return null;
}

function messageText(record: Record<string, unknown>): string {
  if (typeof record.content === "string") return record.content;
  if (typeof record.text === "string") return record.text;
  const parts = asArray(record.content) ?? asArray(record.parts);
  if (parts) {
    return parts
      .map((part) => (typeof part === "string" ? part : asString(asRecord(part)?.text) ?? ""))
      .filter(Boolean)
      .join("\n\n");
  }
  return "";
}

function messagesFrom(value: unknown): Message[] {
  const array = asArray(value) ?? [];
  const messages: Message[] = [];
  for (const item of array) {
    const record = asRecord(item);
    if (!record) continue;
    const role = roleOf(record.role ?? record.sender);
    const text = normalizeText(messageText(record));
    if (!role || !text) continue;
    if (role !== "user" && role !== "assistant") continue;
    messages.push({ role, text, createdAt: isoFromUnknown(record.created_at ?? record.create_time ?? record.time) });
  }
  return messages;
}

export function parseGenericJson(value: unknown, inputPath: string): SourceImport {
  const conversations: Conversation[] = [];
  const memories: MemoryFact[] = [];
  const warnings = [
    `${inputPath}: imported with the generic JSON importer. This is not a verified vendor export layout.`,
  ];

  const root = asRecord(value);
  const array = asArray(value);

  const conversationCandidates =
    asArray(root?.conversations) ??
    (array && array.some((item) => asArray(asRecord(item)?.messages)) ? array : null);

  if (conversationCandidates) {
    for (const [index, item] of conversationCandidates.entries()) {
      const record = asRecord(item);
      if (!record) continue;
      const messages = messagesFrom(record.messages);
      if (messages.length === 0) continue;
      conversations.push({
        id: asString(record.id) ?? asString(record.uuid) ?? `generic-${index + 1}`,
        title: asString(record.title) ?? asString(record.name) ?? `Generic conversation ${index + 1}`,
        source: "generic-json",
        createdAt: isoFromUnknown(record.created_at ?? record.create_time),
        messages,
      });
    }
  } else if (array && array.some((item) => roleOf(asRecord(item)?.role ?? asRecord(item)?.sender))) {
    const messages = messagesFrom(array);
    if (messages.length > 0) {
      conversations.push({
        id: "generic-messages",
        title: "Generic message list",
        source: "generic-json",
        messages,
      });
    }
  }

  const memoryCandidates = asArray(root?.memories) ?? (array && conversations.length === 0 ? array : null);
  if (memoryCandidates) {
    for (const item of memoryCandidates) {
      if (typeof item === "string" && item.trim()) {
        memories.push({ text: item.trim(), kind: "fact", source: "generic-json" });
        continue;
      }
      const record = asRecord(item);
      const text = asString(record?.text) ?? asString(record?.content) ?? asString(record?.memory);
      if (text?.trim()) memories.push({ text: text.trim(), kind: "fact", source: "generic-json" });
    }
  }

  if (conversations.length === 0 && memories.length === 0) {
    warnings.push(`${inputPath}: generic JSON importer found no conversations or memory strings.`);
  }

  return {
    inputPath,
    source: "generic-json",
    format: "generic-json",
    verification: "generic",
    conversations,
    memories,
    warnings,
  };
}

export function parseMarkdown(text: string, inputPath: string): SourceImport {
  const trimmed = text.trim();
  return {
    inputPath,
    source: "markdown",
    format: "markdown",
    verification: "generic",
    conversations: [],
    memories: trimmed ? [{ text: trimmed, kind: "fact", source: "markdown" }] : [],
    warnings: [
      `${inputPath}: imported with the generic Markdown importer. The whole file is treated as one memory note.`,
    ],
  };
}
