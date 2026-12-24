import type { Conversation, MemoryFact, MergedBundle, SourceImport } from "./types.js";
import { normalizeText } from "./text.js";

function conversationKey(conversation: Conversation): string {
  const firstUser = conversation.messages.find((message) => message.role === "user")?.text ?? "";
  return `${conversation.source}|${conversation.id}|${normalizeText(conversation.title).toLowerCase()}|${normalizeText(firstUser).toLowerCase()}`;
}

export function mergeImports(imports: SourceImport[]): MergedBundle {
  const conversations: Conversation[] = [];
  const memories: MemoryFact[] = [];
  const seenConversations = new Set<string>();
  const seenMemories = new Set<string>();
  let duplicatesRemoved = 0;
  const warnings = imports.flatMap((item) => item.warnings);

  for (const item of imports) {
    for (const conversation of item.conversations) {
      const key = conversationKey(conversation);
      if (seenConversations.has(key)) {
        duplicatesRemoved += 1;
        continue;
      }
      seenConversations.add(key);
      conversations.push(conversation);
    }
    for (const memory of item.memories) {
      const key = normalizeText(memory.text).toLowerCase();
      if (!key) continue;
      if (seenMemories.has(key)) {
        duplicatesRemoved += 1;
        continue;
      }
      seenMemories.add(key);
      memories.push(memory);
    }
  }

  conversations.sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));
  return { imports, conversations, memories, duplicatesRemoved, warnings };
}
