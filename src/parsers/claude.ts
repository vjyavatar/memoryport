import type { Conversation, MemoryFact, Message, SourceImport } from "../types.js";
import { asArray, asRecord, asString, isoFromUnknown, normalizeText } from "../text.js";

const ROOT_PARENT = "00000000-0000-4000-8000-000000000000";

function textFromClaudeMessage(message: Record<string, unknown>): string {
  const blocks = asArray(message.content);
  if (blocks && blocks.length > 0) {
    const texts = blocks
      .map((block) => {
        const record = asRecord(block);
        if (!record) return "";
        if (record.type === "text" && typeof record.text === "string") return record.text;
        return "";
      })
      .filter(Boolean);
    if (texts.length > 0) return texts.join("\n\n");
  }
  return asString(message.text) ?? "";
}

function orderedMessages(raw: unknown[]): Record<string, unknown>[] {
  const messages = raw
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item));
  const byId = new Map<string, Record<string, unknown>>();
  for (const message of messages) {
    const id = asString(message.uuid);
    if (id) byId.set(id, message);
  }
  const newest = [...messages]
    .filter((message) => asString(message.uuid))
    .sort((a, b) => String(isoFromUnknown(a.created_at) ?? "").localeCompare(String(isoFromUnknown(b.created_at) ?? "")))
    .at(-1);
  if (!newest) return messages;

  const chain: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  let current: Record<string, unknown> | undefined = newest;
  while (current) {
    const id = asString(current.uuid);
    if (!id || seen.has(id)) break;
    seen.add(id);
    chain.push(current);
    const parent = asString(current.parent_message_uuid);
    if (!parent || parent === ROOT_PARENT) break;
    current = byId.get(parent);
    if (!current) return messages;
  }
  return chain.reverse();
}

export function parseClaudeConversations(value: unknown, inputPath: string): SourceImport {
  const array = asArray(value) ?? [];
  const conversations: Conversation[] = [];
  const warnings: string[] = [];

  for (const [index, item] of array.entries()) {
    const record = asRecord(item);
    const rawMessages = asArray(record?.chat_messages);
    if (!record || !rawMessages) continue;
    const messages: Message[] = [];
    for (const raw of orderedMessages(rawMessages)) {
      const sender = asString(raw.sender);
      const role = sender === "human" ? "user" : sender === "assistant" ? "assistant" : null;
      if (!role) continue;
      const text = normalizeText(textFromClaudeMessage(raw));
      if (!text) continue;
      messages.push({ role, text, createdAt: isoFromUnknown(raw.created_at) });
    }
    if (messages.length === 0) continue;
    conversations.push({
      id: asString(record.uuid) ?? `claude-${index + 1}`,
      title: asString(record.name)?.trim() || "Untitled Claude conversation",
      source: "claude",
      createdAt: isoFromUnknown(record.created_at),
      updatedAt: isoFromUnknown(record.updated_at),
      messages,
    });
  }

  if (conversations.length === 0) {
    warnings.push(`${inputPath}: Claude conversations file contained no readable messages.`);
  }

  return {
    inputPath,
    source: "claude",
    format: "claude-conversations",
    verification: "observed-export",
    conversations,
    memories: [],
    warnings,
  };
}

function splitMemoryBlock(text: string, source: string, kind: MemoryFact["kind"]): MemoryFact[] {
  return text
    .split(/\n+/)
    .map((line) => line.replace(/^\s*[-*]\s*/, "").trim())
    .filter((line) => line.length > 0)
    .map((line) => ({ text: line, kind, source }));
}

export function parseClaudeMemories(value: unknown, inputPath: string): SourceImport {
  const records = asArray(value) ?? (asRecord(value) ? [value] : []);
  const memories: MemoryFact[] = [];
  for (const item of records) {
    const record = asRecord(item);
    if (!record) continue;
    const conversationsMemory = asString(record.conversations_memory);
    if (conversationsMemory?.trim()) {
      memories.push(...splitMemoryBlock(conversationsMemory, "claude", "profile"));
    }
    const projects = asRecord(record.project_memories);
    if (projects) {
      for (const [projectId, memory] of Object.entries(projects)) {
        const text = asString(memory)?.trim();
        if (!text) continue;
        memories.push({
          text: `Project ${projectId}: ${text}`,
          kind: "project",
          source: "claude",
        });
      }
    }
  }
  return {
    inputPath,
    source: "claude",
    format: "claude-memories",
    verification: "observed-export",
    conversations: [],
    memories,
    warnings:
      memories.length === 0
        ? [`${inputPath}: Claude memories file contained no memory text.`]
        : [],
  };
}

export function parseClaudeProjects(value: unknown, inputPath: string): SourceImport {
  const array = asArray(value) ?? [];
  const memories: MemoryFact[] = [];
  for (const item of array) {
    const record = asRecord(item);
    if (!record) continue;
    const name = asString(record.name)?.trim();
    const description = asString(record.description)?.trim();
    const prompt = asString(record.prompt_template)?.trim();
    const bits = [name && `Project: ${name}`, description, prompt].filter(Boolean);
    if (bits.length === 0) continue;
    memories.push({ text: bits.join(" — "), kind: "project", source: "claude" });
  }
  return {
    inputPath,
    source: "claude",
    format: "claude-projects",
    verification: "observed-export",
    conversations: [],
    memories,
    warnings: [],
  };
}

export function parseClaudeManifest(inputPath: string): SourceImport {
  return {
    inputPath,
    source: "claude",
    format: "claude-manifest",
    verification: "observed-export",
    conversations: [],
    memories: [],
    warnings: [
      `${inputPath}: this looks like a Claude export manifest. RecallFerry does not download export links. Download each listed ZIP while signed in, then pass those local ZIP files or folders to RecallFerry.`,
    ],
  };
}
