import type { Conversation, Message, SourceImport } from "../types.js";
import {
  asArray,
  asRecord,
  asString,
  collectStrings,
  isoFromUnknown,
  normalizeText,
  parseMaybeJson,
  stripHtml,
} from "../text.js";

const PROMPT_PREFIXES = [
  /^prompted\s+/i,
  /^asked:\s+/i,
  /^asked\s+/i,
  /^submitted query\s+/i,
  /^query submitted\s+/i,
];

function conversationIdFromUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const match = url.match(/gemini\.google\.com\/app\/(?:c\/)?([A-Za-z0-9_-]+)/i);
  return match?.[1];
}

function urlsFromEntry(entry: Record<string, unknown>): string[] {
  const urls: string[] = [];
  const titleUrl = asString(entry.titleUrl);
  if (titleUrl) urls.push(titleUrl);
  for (const detail of asArray(entry.details) ?? []) {
    const record = asRecord(detail);
    const url = asString(record?.url);
    if (url) urls.push(url);
  }
  return urls;
}

function promptFromTitle(title: string): string {
  let text = title.trim();
  for (const prefix of PROMPT_PREFIXES) text = text.replace(prefix, "");
  if (/^used gemini apps$/i.test(text)) return "";
  return text.trim();
}

function responseFromEntry(entry: Record<string, unknown>): string {
  const htmlItems = asArray(entry.safeHtmlItem) ?? [];
  const html = htmlItems
    .map((item) => asString(asRecord(item)?.html) ?? "")
    .filter(Boolean)
    .join("\n\n");
  if (html) return stripHtml(html);

  const details = asArray(entry.details) ?? [];
  for (const detail of details) {
    const record = asRecord(detail);
    const name = asString(record?.name) ?? "";
    const value = asString(record?.value);
    if (value && /response/i.test(name)) return value.trim();
  }
  return "";
}

function requestFromDetails(entry: Record<string, unknown>): string {
  for (const detail of asArray(entry.details) ?? []) {
    const record = asRecord(detail);
    const name = asString(record?.name) ?? "";
    const value = asString(record?.value);
    if (value && /request/i.test(name)) return value.trim();
  }
  return "";
}

function textsFromUserInteractions(entry: Record<string, unknown>): { request: string; response: string } {
  const interactions = asArray(entry.userInteractions) ?? [];
  const requests: string[] = [];
  const responses: string[] = [];
  for (const item of interactions) {
    const wrapper = asRecord(item);
    const interaction = asRecord(wrapper?.userInteraction) ?? wrapper;
    if (!interaction) continue;
    const requestRaw = interaction.request;
    const responseRaw = interaction.response;
    if (typeof requestRaw === "string") {
      requests.push(...collectStrings(parseMaybeJson(requestRaw)).filter((text) => text.length > 1));
    }
    if (typeof responseRaw === "string") {
      responses.push(...collectStrings(parseMaybeJson(responseRaw)).filter((text) => text.length > 1));
    }
  }
  return {
    request: requests.join("\n\n"),
    response: responses.join("\n\n"),
  };
}

interface Turn {
  id: string;
  time?: string;
  user: string;
  assistant: string;
}

export function parseGeminiActivity(value: unknown, inputPath: string): SourceImport {
  const array = asArray(value) ?? [];
  const turns: Turn[] = [];
  const warnings: string[] = [];
  let skipped = 0;

  for (const [index, item] of array.entries()) {
    const entry = asRecord(item);
    if (!entry) continue;
    const header = asString(entry.header) ?? "";
    const products = (asArray(entry.products) ?? []).map((product) => String(product));
    const isGemini =
      /gemini|bard/i.test(header) || products.some((product) => /gemini|bard/i.test(product));
    if (!isGemini) {
      skipped += 1;
      continue;
    }

    const interaction = textsFromUserInteractions(entry);
    const user = normalizeText(
      asString(entry.text) ||
        requestFromDetails(entry) ||
        interaction.request ||
        promptFromTitle(asString(entry.title) ?? ""),
    );
    const assistant = normalizeText(responseFromEntry(entry) || interaction.response);
    if (!user && !assistant) continue;

    const urlId = urlsFromEntry(entry).map(conversationIdFromUrl).find(Boolean);
    turns.push({
      id: urlId ?? `gemini-ungrouped-${index + 1}`,
      time: isoFromUnknown(entry.time),
      user,
      assistant,
    });
  }

  turns.sort((a, b) => String(a.time ?? "").localeCompare(String(b.time ?? "")));

  const grouped = new Map<string, Turn[]>();
  for (const turn of turns) {
    const list = grouped.get(turn.id) ?? [];
    list.push(turn);
    grouped.set(turn.id, list);
  }

  const conversations: Conversation[] = [];
  for (const [id, group] of grouped) {
    const messages: Message[] = [];
    for (const turn of group) {
      if (turn.user) messages.push({ role: "user", text: turn.user, createdAt: turn.time });
      if (turn.assistant) messages.push({ role: "assistant", text: turn.assistant, createdAt: turn.time });
    }
    if (messages.length === 0) continue;
    const firstUser = messages.find((message) => message.role === "user")?.text ?? "Gemini conversation";
    conversations.push({
      id,
      title: firstUser.slice(0, 80),
      source: "gemini",
      createdAt: group[0]?.time,
      updatedAt: group[group.length - 1]?.time,
      messages,
    });
  }

  if (skipped > 0) {
    warnings.push(`${inputPath}: skipped ${skipped} activity entries that were not Gemini Apps or Bard.`);
  }
  if (conversations.some((conversation) => conversation.id.startsWith("gemini-ungrouped-"))) {
    warnings.push(
      `${inputPath}: some Gemini entries had no conversation URL, so each of those turns was kept as its own conversation.`,
    );
  }
  if (conversations.length === 0) {
    warnings.push(`${inputPath}: no Gemini Apps activity records were found.`);
  } else {
    warnings.push(
      "Gemini Takeout is an activity log. Responses can be missing or truncated in the export, and RecallFerry cannot recover text Google omitted.",
    );
  }

  return {
    inputPath,
    source: "gemini",
    format: "gemini-activity",
    verification: "observed-export",
    conversations,
    memories: [],
    warnings,
  };
}
