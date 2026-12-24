import type { Conversation, MemoryFact, Message, Role, SourceImport } from "../types.js";
import { asArray, asRecord, asString, isoFromUnknown, normalizeText } from "../text.js";

function roleOf(value: unknown): Role | null {
  const role = asString(value);
  if (role === "user" || role === "assistant" || role === "system" || role === "tool") return role;
  return null;
}

function textFromContent(content: unknown): string {
  const record = asRecord(content);
  if (!record) return typeof content === "string" ? content : "";
  const parts = asArray(record.parts);
  if (parts) {
    return parts
      .map((part) => {
        if (typeof part === "string") return part;
        const partRecord = asRecord(part);
        if (!partRecord) return "";
        if (typeof partRecord.text === "string") return partRecord.text;
        return "";
      })
      .filter(Boolean)
      .join("\n\n");
  }
  if (typeof record.text === "string") return record.text;
  return "";
}

function visibleNodes(conversation: Record<string, unknown>): Record<string, unknown>[] {
  const mapping = asRecord(conversation.mapping);
  if (!mapping) return [];
  const chain: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  let nodeId = asString(conversation.current_node);
  while (nodeId && mapping[nodeId] && !seen.has(nodeId)) {
    seen.add(nodeId);
    const node = asRecord(mapping[nodeId]);
    if (!node) break;
    chain.push(node);
    nodeId = asString(node.parent);
  }
  if (chain.length > 0) return chain.reverse();

  return Object.values(mapping)
    .map((node) => asRecord(node))
    .filter((node): node is Record<string, unknown> => Boolean(node))
    .sort((a, b) => {
      const aTime = asRecord(a.message)?.create_time;
      const bTime = asRecord(b.message)?.create_time;
      return Number(aTime ?? 0) - Number(bTime ?? 0);
    });
}

export function parseChatGptConversations(value: unknown, inputPath: string): SourceImport {
  const array = asArray(value) ?? [];
  const conversations: Conversation[] = [];
  const warnings: string[] = [];

  for (const [index, item] of array.entries()) {
    const record = asRecord(item);
    if (!record || !asRecord(record.mapping)) continue;
    const messages: Message[] = [];
    for (const node of visibleNodes(record)) {
      const message = asRecord(node.message);
      if (!message) continue;
      const metadata = asRecord(message.metadata);
      if (metadata?.is_visually_hidden_from_conversation === true) continue;
      const author = asRecord(message.author);
      const role = roleOf(author?.role);
      if (role !== "user" && role !== "assistant") continue;
      const text = normalizeText(textFromContent(message.content));
      if (!text) continue;
      messages.push({
        role,
        text,
        createdAt: isoFromUnknown(message.create_time),
      });
    }
    if (messages.length === 0) continue;
    conversations.push({
      id: asString(record.conversation_id) ?? asString(record.id) ?? `chatgpt-${index + 1}`,
      title: asString(record.title)?.trim() || "Untitled ChatGPT conversation",
      source: "chatgpt",
      createdAt: isoFromUnknown(record.create_time),
      updatedAt: isoFromUnknown(record.update_time),
      messages,
    });
  }

  if (conversations.length === 0) {
    warnings.push(`${inputPath}: ChatGPT conversations file contained no readable user or assistant messages.`);
  }

  return {
    inputPath,
    source: "chatgpt",
    format: "chatgpt-conversations",
    verification: "observed-export",
    conversations,
    memories: [],
    warnings,
  };
}

export function parseChatGptMemories(value: unknown, inputPath: string): SourceImport {
  const array = asArray(value) ?? [];
  const memories: MemoryFact[] = [];
  for (const item of array) {
    const record = asRecord(item);
    const content = asString(record?.content)?.trim();
    if (!content) continue;
    if (record?.enabled === false) continue;
    memories.push({
      text: content,
      kind: "fact",
      source: "chatgpt",
      createdAt: isoFromUnknown(record?.created_at),
    });
  }
  return {
    inputPath,
    source: "chatgpt",
    format: "chatgpt-memory",
    verification: "observed-export",
    conversations: [],
    memories,
    warnings:
      memories.length === 0
        ? [`${inputPath}: no enabled ChatGPT memory entries were found. OpenAI does not document this file.`]
        : ["ChatGPT memory files are an observed layout. OpenAI's export help page does not document memory.json."],
  };
}
