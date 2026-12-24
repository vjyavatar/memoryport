import { csvHeader, parseCsv } from "../csv.js";
import type { Conversation, MemoryFact, Message, SourceImport } from "../types.js";
import { asArray, asRecord, asString, isoFromUnknown, normalizeText, stripHtml } from "../text.js";

function base(inputPath: string, source: string, format: string, verification: SourceImport["verification"], conversations: Conversation[], memories: MemoryFact[], warnings: string[]): SourceImport {
  return { inputPath, source, format, verification, conversations, memories, warnings };
}

function grokTime(value: unknown): string | undefined {
  const record = asRecord(value);
  const nested = asRecord(record?.$date);
  const millis = asString(nested?.$numberLong) ?? (typeof nested?.$numberLong === "number" ? String(nested.$numberLong) : undefined);
  if (millis && /^\d+$/.test(millis)) return new Date(Number(millis)).toISOString();
  return isoFromUnknown(value);
}

export function looksLikeGrokExport(value: unknown): boolean {
  const conversations = asArray(asRecord(value)?.conversations);
  const first = asRecord(conversations?.[0]);
  return Boolean(asRecord(first?.conversation) && Array.isArray(first?.responses));
}

export function parseGrokExport(value: unknown, inputPath: string): SourceImport {
  const conversations: Conversation[] = [];
  const items = asArray(asRecord(value)?.conversations) ?? [];
  for (const [index, item] of items.entries()) {
    const record = asRecord(item);
    const meta = asRecord(record?.conversation);
    if (!meta) continue;
    const messages: Message[] = [];
    for (const responseItem of asArray(record?.responses) ?? []) {
      const response = asRecord(asRecord(responseItem)?.response) ?? asRecord(responseItem);
      if (!response) continue;
      const sender = (asString(response.sender) ?? "").toLowerCase();
      const text = normalizeText(asString(response.message) ?? "");
      if (!sender || !text) continue;
      const role = sender === "human" || sender === "user" ? "user" : "assistant";
      messages.push({ role, text, createdAt: grokTime(response.create_time) });
    }
    if (messages.length === 0) continue;
    conversations.push({
      id: asString(meta.id) ?? `grok-${index + 1}`,
      title: asString(meta.title) || `Grok conversation ${index + 1}`,
      source: "grok",
      createdAt: grokTime(meta.create_time),
      updatedAt: grokTime(meta.modify_time),
      messages,
    });
  }
  return base(inputPath, "grok", "grok-backend", "observed-export", conversations, [], [
    `${inputPath}: Grok account export layout is observed from public descriptions of prod-grok-backend.json. xAI documents the download, not the JSON schema.`,
  ]);
}

export function looksLikePerplexityExport(value: unknown, fileName: string): boolean {
  const conversations = asArray(asRecord(value)?.conversations);
  const first = asRecord(conversations?.[0]);
  const message = asRecord(asArray(first?.messages)?.[0]);
  if (message && typeof message.query === "string" && typeof message.answer === "string") return true;
  return /^conversations-\d/i.test(fileName) && Boolean(conversations);
}

export function parsePerplexityExport(value: unknown, inputPath: string): SourceImport {
  const conversations: Conversation[] = [];
  const items = asArray(asRecord(value)?.conversations) ?? asArray(value) ?? [];
  for (const [index, item] of items.entries()) {
    const record = asRecord(item);
    if (!record) continue;
    const messages: Message[] = [];
    for (const pairValue of asArray(record.messages) ?? []) {
      const pair = asRecord(pairValue);
      if (!pair) continue;
      const query = normalizeText(asString(pair.query) ?? "");
      const answer = normalizeText(asString(pair.answer) ?? "");
      const createdAt = isoFromUnknown(pair.created_at);
      if (query) messages.push({ role: "user", text: query, createdAt });
      if (answer) messages.push({ role: "assistant", text: answer, createdAt });
    }
    if (messages.length === 0) continue;
    const firstQuery = messages.find((message) => message.role === "user")?.text;
    conversations.push({
      id: asString(record.id) ?? `perplexity-${index + 1}`,
      title: asString(record.title) || firstQuery?.slice(0, 80) || `Perplexity conversation ${index + 1}`,
      source: "perplexity",
      createdAt: isoFromUnknown(record.created_at),
      messages,
    });
  }
  return base(inputPath, "perplexity", "perplexity-conversations", "observed-export", conversations, [], [
    `${inputPath}: Perplexity documents Export my data, not the JSON schema. RecallFerry reads the observed conversations[].messages[].query/answer layout.`,
  ]);
}

function deepSeekText(message: Record<string, unknown>, role: "user" | "assistant"): string {
  const parts: string[] = [];
  for (const fragmentValue of asArray(message.fragments) ?? []) {
    const fragment = asRecord(fragmentValue);
    const type = asString(fragment?.type);
    const content = asString(fragment?.content);
    if (!content) continue;
    if (role === "user" && type === "REQUEST") parts.push(content);
    if (role === "assistant" && (type === "RESPONSE" || type === "TEMPLATE_RESPONSE")) parts.push(content);
  }
  return normalizeText(parts.join("\n\n"));
}

function visibleDeepSeekMessages(record: Record<string, unknown>): Record<string, unknown>[] {
  const messages = (asArray(record.messages) ?? []).map((item) => asRecord(item)).filter((item): item is Record<string, unknown> => Boolean(item));
  const byId = new Map<number, Record<string, unknown>>();
  for (const message of messages) {
    if (typeof message.id === "number") byId.set(message.id, message);
  }
  let current = typeof record.current_message_id === "number" ? record.current_message_id : undefined;
  if (current === undefined) {
    const ids = [...byId.keys()];
    current = ids.length ? Math.max(...ids) : undefined;
  }
  if (current === undefined || !byId.has(current)) return messages;
  const chain: Record<string, unknown>[] = [];
  const seen = new Set<number>();
  let cursor: number | null = current;
  while (cursor !== null && byId.has(cursor) && !seen.has(cursor)) {
    seen.add(cursor);
    const message = byId.get(cursor);
    if (!message) break;
    chain.push(message);
    cursor = typeof message.parent_id === "number" ? message.parent_id : null;
  }
  return chain.reverse();
}

export function looksLikeDeepSeekSession(value: unknown): boolean {
  const record = asRecord(value);
  const message = asRecord(asArray(record?.messages)?.[0]);
  return Boolean(record && typeof record.id === "string" && Array.isArray(record.messages) && Array.isArray(message?.fragments));
}

export function parseDeepSeekSession(value: unknown, inputPath: string): SourceImport {
  const record = asRecord(value);
  if (!record) return base(inputPath, "deepseek", "deepseek-session", "official-docs", [], [], [`${inputPath}: DeepSeek session file was not an object.`]);
  const messages: Message[] = [];
  for (const raw of visibleDeepSeekMessages(record)) {
    const roleName = asString(raw.role);
    const role = roleName === "USER" ? "user" : roleName === "ASSISTANT" ? "assistant" : null;
    if (!role) continue;
    const text = deepSeekText(raw, role);
    if (!text) continue;
    messages.push({ role, text, createdAt: isoFromUnknown(raw.inserted_at) });
  }
  const conversations = messages.length
    ? [{
        id: asString(record.id) ?? "deepseek-session",
        title: asString(record.title) || "DeepSeek conversation",
        source: "deepseek",
        createdAt: isoFromUnknown(record.inserted_at),
        messages,
      }]
    : [];
  return base(inputPath, "deepseek", "deepseek-session", "official-docs", conversations, [], [
    `${inputPath}: read with the DeepSeek export_format_version 3 session layout published in deepseek-ai source. THINK fragments are skipped.`,
  ]);
}

export function looksLikeDeepSeekLegacy(value: unknown): boolean {
  const first = asRecord(asArray(value)?.[0]);
  const mapping = asRecord(first?.mapping);
  if (!mapping) return false;
  return Object.values(mapping).some((node) => {
    const fragments = asArray(asRecord(asRecord(node)?.message)?.fragments);
    return Boolean(fragments?.some((fragment) => ["REQUEST", "RESPONSE", "THINK"].includes(asString(asRecord(fragment)?.type) ?? "")));
  });
}

export function parseDeepSeekLegacy(value: unknown, inputPath: string): SourceImport {
  const conversations: Conversation[] = [];
  for (const [index, item] of (asArray(value) ?? []).entries()) {
    const record = asRecord(item);
    const mapping = asRecord(record?.mapping);
    if (!record || !mapping) continue;
    const nodes = Object.values(mapping).map((node) => asRecord(node)).filter((node): node is Record<string, unknown> => Boolean(node));
    nodes.sort((left, right) => String(asRecord(left.message)?.inserted_at ?? "").localeCompare(String(asRecord(right.message)?.inserted_at ?? "")));
    const messages: Message[] = [];
    for (const node of nodes) {
      const message = asRecord(node.message);
      if (!message) continue;
      const fragments = asArray(message.fragments) ?? [];
      const types = fragments.map((fragment) => asString(asRecord(fragment)?.type));
      const role = types.includes("REQUEST") ? "user" : types.includes("RESPONSE") ? "assistant" : null;
      if (!role) continue;
      const text = deepSeekText(message, role);
      if (!text) continue;
      messages.push({ role, text, createdAt: isoFromUnknown(message.inserted_at) });
    }
    if (messages.length === 0) continue;
    conversations.push({
      id: asString(record.id) ?? `deepseek-${index + 1}`,
      title: asString(record.title) || `DeepSeek conversation ${index + 1}`,
      source: "deepseek",
      createdAt: isoFromUnknown(record.inserted_at),
      updatedAt: isoFromUnknown(record.updated_at),
      messages,
    });
  }
  return base(inputPath, "deepseek", "deepseek-conversations", "observed-export", conversations, [], [
    `${inputPath}: older DeepSeek conversations.json mapping layout, observed from public descriptions. Current DeepSeek exports use chat_sessions files.`,
  ]);
}

export function looksLikeMistralChat(value: unknown, fileName: string): boolean {
  const first = asRecord(asArray(value)?.[0]);
  if (!first) return false;
  const named = /^chat-.+\.json$/i.test(fileName);
  return named && typeof first.role === "string" && (typeof first.content === "string" || Array.isArray(first.contentChunks));
}

export function parseMistralChat(value: unknown, inputPath: string, fileName: string): SourceImport {
  const messages: Message[] = [];
  let chatId = fileName.replace(/^chat-/i, "").replace(/\.json$/i, "");
  for (const item of asArray(value) ?? []) {
    const record = asRecord(item);
    if (!record) continue;
    chatId = asString(record.chatId) ?? chatId;
    const roleName = (asString(record.role) ?? "").toLowerCase();
    const role = roleName === "user" ? "user" : roleName === "assistant" ? "assistant" : null;
    if (!role) continue;
    let text = asString(record.content) ?? "";
    if (!text) {
      const chunks = asArray(record.contentChunks) ?? [];
      text = chunks
        .map((chunk) => {
          const item = asRecord(chunk);
          const type = (asString(item?.type) ?? "text").toLowerCase();
          if (type !== "text" && type !== "markdown") return "";
          return asString(item?.text) ?? asString(item?.content) ?? "";
        })
        .filter(Boolean)
        .join("\n\n");
    }
    text = normalizeText(text);
    if (!text) continue;
    messages.push({ role, text, createdAt: isoFromUnknown(record.createdAt ?? record.created_at) });
  }
  const firstUser = messages.find((message) => message.role === "user")?.text;
  const conversations = messages.length
    ? [{
        id: chatId || "mistral-chat",
        title: firstUser?.slice(0, 80) || "Mistral conversation",
        source: "mistral",
        createdAt: messages[0]?.createdAt,
        messages,
      }]
    : [];
  return base(inputPath, "mistral", "mistral-chat", "observed-export", conversations, [], [
    `${inputPath}: Mistral documents the Vibe/Le Chat export download, not the JSON schema. RecallFerry reads observed chat-<id>.json message arrays. Tool and system roles are skipped.`,
  ]);
}

function collectMetaConversations(value: unknown, out: Array<{ title: string; text: string }>): void {
  const record = asRecord(value);
  if (!record) {
    for (const item of asArray(value) ?? []) collectMetaConversations(item, out);
    return;
  }
  const label = asString(record.label) ?? "";
  const text = asString(record.value);
  if (text && /conversation with meta ai/i.test(`${label}\n${text}`)) {
    out.push({ title: label || "Meta AI conversation", text });
  }
  if (record.dict) collectMetaConversations(record.dict, out);
  if (record.label_values) collectMetaConversations(record.label_values, out);
}

function metaTurns(text: string): Message[] {
  const messages: Message[] = [];
  const pattern = /(?:^|\n)\s*(You|Meta AI)\s*:\s*/g;
  const matches = [...text.matchAll(pattern)];
  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i];
    if (!match || match.index === undefined) continue;
    const start = match.index + match[0].length;
    const end = matches[i + 1]?.index ?? text.length;
    const body = normalizeText(text.slice(start, end));
    if (!body) continue;
    messages.push({ role: match[1] === "You" ? "user" : "assistant", text: body });
  }
  return messages;
}

export function looksLikeMetaAiJson(value: unknown): boolean {
  const found: Array<{ title: string; text: string }> = [];
  collectMetaConversations(value, found);
  return found.length > 0;
}

export function parseMetaAiJson(value: unknown, inputPath: string): SourceImport {
  const found: Array<{ title: string; text: string }> = [];
  collectMetaConversations(value, found);
  const conversations: Conversation[] = [];
  for (const [index, item] of found.entries()) {
    const messages = metaTurns(item.text);
    if (messages.length === 0) continue;
    conversations.push({
      id: `meta-${index + 1}`,
      title: item.title.replace(/\.txt$/i, ""),
      source: "meta-ai",
      messages,
    });
  }
  return base(inputPath, "meta-ai", "meta-ai-json", "observed-export", conversations, [], [
    `${inputPath}: Meta documents an HTML or JSON export, not the JSON schema. RecallFerry reads observed label_values conversation text with You: and Meta AI: turns.`,
  ]);
}

export function parseMetaAiHtml(html: string, inputPath: string): SourceImport {
  const text = stripHtml(html);
  const messages = metaTurns(text);
  const conversations = messages.length
    ? [{ id: "meta-html", title: "Meta AI conversation", source: "meta-ai", messages }]
    : [];
  return base(inputPath, "meta-ai", "meta-ai-html", "observed-export", conversations, [], [
    `${inputPath}: Meta documents an HTML export. RecallFerry splits observed You: and Meta AI: turns from the page text.`,
  ]);
}

function columnIndex(header: string[], name: string): number {
  return header.findIndex((cell) => cell.toLowerCase() === name.toLowerCase());
}

export function parseCopilotCsv(text: string, inputPath: string): SourceImport | null {
  const header = csvHeader(text);
  const rows = parseCsv(text).slice(1);
  const conversationCol = columnIndex(header, "Conversation");
  const timeCol = columnIndex(header, "Time");
  const authorCol = columnIndex(header, "Author");
  const messageCol = columnIndex(header, "Message");
  const chatNameCol = columnIndex(header, "ChatName");
  const createdCol = columnIndex(header, "CreatedAt");
  const contentCol = columnIndex(header, "MessageContent");
  const promptCol = columnIndex(header, "Prompt");
  const stampCol = columnIndex(header, "Timestamp");

  const grouped = new Map<string, Message[]>();
  const add = (title: string, message: Message) => {
    const list = grouped.get(title) ?? [];
    list.push(message);
    grouped.set(title, list);
  };

  if (conversationCol >= 0 && authorCol >= 0 && messageCol >= 0) {
    for (const row of rows) {
      const author = (row[authorCol] ?? "").trim().toLowerCase();
      const role = author === "human" || author === "user" ? "user" : "assistant";
      const body = normalizeText(row[messageCol] ?? "");
      if (!body) continue;
      add(row[conversationCol]?.trim() || "Copilot conversation", {
        role,
        text: body,
        createdAt: isoFromUnknown(timeCol >= 0 ? row[timeCol] : undefined),
      });
    }
  } else if (chatNameCol >= 0 && contentCol >= 0 && authorCol >= 0) {
    for (const row of rows) {
      const author = (row[authorCol] ?? "").trim().toLowerCase();
      const role = author === "user" || author === "human" ? "user" : "assistant";
      const body = normalizeText(row[contentCol] ?? "");
      if (!body) continue;
      add(row[chatNameCol]?.trim() || "Copilot conversation", {
        role,
        text: body,
        createdAt: isoFromUnknown(createdCol >= 0 ? row[createdCol] : undefined),
      });
    }
  } else if (promptCol >= 0) {
    for (const row of rows) {
      const body = normalizeText(row[promptCol] ?? "");
      if (!body) continue;
      add("Copilot prompts", {
        role: "user",
        text: body,
        createdAt: isoFromUnknown(stampCol >= 0 ? row[stampCol] : undefined),
      });
    }
  } else {
    return null;
  }

  const conversations: Conversation[] = [...grouped.entries()].map(([title, messages], index) => ({
    id: `copilot-${index + 1}`,
    title,
    source: "copilot",
    createdAt: messages[0]?.createdAt,
    messages,
  }));
  return base(inputPath, "copilot", "copilot-csv", "observed-export", conversations, [], [
    `${inputPath}: Microsoft documents a CSV activity-history export, not the column names. RecallFerry reads observed Copilot CSV headers and keeps the row order from the file. Messages are grouped by Conversation or ChatName because the CSV has no conversation id.`,
  ]);
}

export function parseRecallFerryJson(value: unknown, inputPath: string): SourceImport | null {
  const record = asRecord(value);
  if (!record || (record.format !== "recallferry" && record.format !== "memoryport")) return null;
  const conversations: Conversation[] = [];
  for (const [index, item] of (asArray(record.conversations) ?? []).entries()) {
    const conversation = asRecord(item);
    if (!conversation) continue;
    const messages: Message[] = [];
    for (const messageValue of asArray(conversation.messages) ?? []) {
      const message = asRecord(messageValue);
      const role = asString(message?.role);
      const text = normalizeText(asString(message?.text) ?? "");
      if ((role !== "user" && role !== "assistant") || !text) continue;
      messages.push({ role, text, createdAt: isoFromUnknown(message?.createdAt) });
    }
    conversations.push({
      id: asString(conversation.id) ?? `recallferry-${index + 1}`,
      title: asString(conversation.title) || `Imported conversation ${index + 1}`,
      source: asString(conversation.source) ?? "recallferry",
      createdAt: isoFromUnknown(conversation.createdAt),
      updatedAt: isoFromUnknown(conversation.updatedAt),
      messages,
    });
  }
  const memories: MemoryFact[] = [];
  for (const item of asArray(record.memories) ?? []) {
    const memory = asRecord(item);
    const text = asString(memory?.text)?.trim();
    if (!text) continue;
    const kind = asString(memory?.kind);
    memories.push({
      text,
      kind: kind === "preference" || kind === "profile" || kind === "project" || kind === "instruction" ? kind : "fact",
      source: asString(memory?.source) ?? "recallferry",
      createdAt: isoFromUnknown(memory?.createdAt),
    });
  }
  return base(inputPath, "recallferry", "recallferry-json", "generic", conversations, memories, []);
}

export function looksLikePiHistory(value: unknown): boolean {
  const messages = asArray(asRecord(asRecord(value)?.user_data)?.messages);
  const first = asRecord(messages?.[0]);
  return Boolean(first && typeof first.text === "string" && typeof first.sender === "string");
}

export function parsePiHistory(value: unknown, inputPath: string): SourceImport {
  const messages: Message[] = [];
  for (const item of asArray(asRecord(asRecord(value)?.user_data)?.messages) ?? []) {
    const record = asRecord(item);
    if (!record) continue;
    const sender = (asString(record.sender) ?? "").toUpperCase();
    const role = sender === "HUMAN" ? "user" : sender === "AI" ? "assistant" : null;
    const text = normalizeText(asString(record.text) ?? "");
    if (!role || !text) continue;
    messages.push({ role, text, createdAt: isoFromUnknown(record.sent_at) });
  }
  const conversations = messages.length
    ? [{
        id: "pi-history",
        title: "Pi chat history",
        source: "pi",
        createdAt: messages[0]?.createdAt,
        messages,
      }]
    : [];
  return base(inputPath, "pi", "pi-history", "official-docs", conversations, [], [
    `${inputPath}: read with the Pi takeout layout published by Inflection. Account details and identifiers in user_data.details are skipped.`,
  ]);
}

export function looksLikeCharacterAiMessages(value: unknown, fileName: string): boolean {
  if (!/^message\.json$/i.test(fileName)) return false;
  const first = asRecord(asArray(value)?.[0]);
  return Boolean(first && typeof first.chat_id === "string" && typeof first.raw_content === "string");
}

export function parseCharacterAiMessages(value: unknown, inputPath: string): SourceImport {
  const grouped = new Map<string, string[]>();
  const rows = (asArray(value) ?? [])
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .sort((left, right) => String(left.create_time ?? "").localeCompare(String(right.create_time ?? "")));
  for (const row of rows) {
    const chatId = asString(row.chat_id);
    const text = asString(row.raw_content)?.trim();
    if (!chatId || !text) continue;
    const list = grouped.get(chatId) ?? [];
    list.push(text);
    grouped.set(chatId, list);
  }
  const memories: MemoryFact[] = [...grouped.entries()].map(([chatId, lines], index) => ({
    text: `Character.AI chat ${index + 1} (${chatId}):\n${lines.join("\n")}`,
    kind: "fact",
    source: "character-ai",
  }));
  return base(inputPath, "character-ai", "character-ai-messages", "observed-export", [], memories, [
    `${inputPath}: Character.AI documents the export request, not the JSON schema. Public descriptions of message.json list chat_id, raw_content, and create_time, and say the file does not record who wrote each message. RecallFerry keeps each chat as one note and does not guess speakers. The export ZIP is password-protected; unzip it first. user.json is skipped.`,
  ]);
}

export function parseRuleFile(text: string, inputPath: string, source: string): SourceImport {
  const body = text.replace(/^---\n[\s\S]*?\n---\n?/, "").trim();
  return base(inputPath, source, "rule-file", "official-docs", [], body ? [{ text: body, kind: "instruction", source }] : [], [
    `${inputPath}: imported as an instruction file. Frontmatter was removed and the rule text was kept.`,
  ]);
}
