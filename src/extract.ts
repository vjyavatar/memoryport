import { redactText } from "./redact.js";
import type { Conversation, MemoryFact } from "./types.js";
import { normalizeText } from "./text.js";

const PREFERENCE = /\b(i prefer|i like|i usually|i always|i never|please always|please never|call me|my name is|i work (?:as|at|on)|remember that)\b/i;

export function extractMemoriesFromConversations(conversations: Conversation[]): MemoryFact[] {
  const memories: MemoryFact[] = [];
  for (const conversation of conversations) {
    for (const message of conversation.messages) {
      if (message.role !== "user") continue;
      const sentences = message.text.split(/(?<=[.!?])\s+/);
      for (const sentence of sentences) {
        const text = normalizeText(sentence);
        if (text.length < 12 || text.length > 400) continue;
        if (!PREFERENCE.test(text)) continue;
        if (redactText(text).hits.length > 0) continue;
        memories.push({
          text,
          kind: /prefer|like|always|never|call me/i.test(text) ? "preference" : "profile",
          source: conversation.source,
          createdAt: message.createdAt,
        });
      }
    }
  }
  return memories;
}
