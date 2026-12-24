package dev.recallferry.parse;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import dev.recallferry.io.CsvParser;
import dev.recallferry.json.JsonSupport;
import dev.recallferry.model.Models.Conversation;
import dev.recallferry.model.Models.MemoryFact;
import dev.recallferry.model.Models.Message;
import dev.recallferry.model.Models.SourceImport;
import tools.jackson.databind.JsonNode;

final class ExtraParsers {

	private ExtraParsers() {
	}

	static boolean looksLikeGrok(JsonNode root) {
		JsonNode first = first(root.get("conversations"));
		return first != null && JsonSupport.isObject(first.get("conversation")) && first.has("responses")
				&& first.get("responses").isArray();
	}

	static SourceImport parseGrok(JsonNode root, String label) {
		List<Conversation> conversations = new ArrayList<>();
		int index = 0;
		for (JsonNode item : JsonSupport.array(root.get("conversations"))) {
			index++;
			JsonNode meta = item.get("conversation");
			if (!JsonSupport.isObject(meta)) {
				continue;
			}
			List<Message> messages = new ArrayList<>();
			for (JsonNode responseItem : JsonSupport.array(item.get("responses"))) {
				JsonNode response = JsonSupport.isObject(responseItem.get("response")) ? responseItem.get("response")
						: responseItem;
				String sender = text(response, "sender").toLowerCase(Locale.ROOT);
				String body = JsonSupport.normalize(text(response, "message"));
				if (sender.isEmpty() || body.isEmpty()) {
					continue;
				}
				String role = sender.equals("human") || sender.equals("user") ? "user" : "assistant";
				messages.add(new Message(role, body, grokTime(response.get("create_time"))));
			}
			if (messages.isEmpty()) {
				continue;
			}
			conversations.add(new Conversation(firstNonBlank(text(meta, "id"), "grok-" + index),
					firstNonBlank(text(meta, "title"), "Grok conversation " + index), "grok", grokTime(meta.get("create_time")),
					grokTime(meta.get("modify_time")), messages));
		}
		return new SourceImport(label, "grok", "grok-backend", "observed-export", conversations, List.of(),
				List.of(label
						+ ": Grok account export layout is observed from public descriptions of prod-grok-backend.json. The download is documented; the JSON schema is not."));
	}

	static boolean looksLikePerplexity(JsonNode root, String fileName) {
		JsonNode first = first(root.get("conversations"));
		JsonNode message = first == null ? null : first(first.get("messages"));
		if (message != null && message.has("query") && message.get("query").isString() && message.has("answer")
				&& message.get("answer").isString()) {
			return true;
		}
		return fileName.toLowerCase(Locale.ROOT).matches("conversations-\\d.*") && root.has("conversations");
	}

	static SourceImport parsePerplexity(JsonNode root, String label) {
		List<Conversation> conversations = new ArrayList<>();
		JsonNode items = root.has("conversations") ? root.get("conversations") : root;
		int index = 0;
		for (JsonNode item : JsonSupport.array(items)) {
			index++;
			List<Message> messages = new ArrayList<>();
			for (JsonNode pair : JsonSupport.array(item.get("messages"))) {
				String query = JsonSupport.normalize(text(pair, "query"));
				String answer = JsonSupport.normalize(text(pair, "answer"));
				String created = JsonSupport.iso(pair.get("created_at"));
				if (!query.isEmpty()) {
					messages.add(new Message("user", query, created));
				}
				if (!answer.isEmpty()) {
					messages.add(new Message("assistant", answer, created));
				}
			}
			if (messages.isEmpty()) {
				continue;
			}
			String firstQuery = messages.stream().filter(message -> message.role().equals("user")).map(Message::text)
				.findFirst()
				.orElse("");
			conversations.add(new Conversation(firstNonBlank(text(item, "id"), "perplexity-" + index),
					firstNonBlank(text(item, "title"), clip(firstQuery, 80), "Perplexity conversation " + index), "perplexity",
					JsonSupport.iso(item.get("created_at")), null, messages));
		}
		return new SourceImport(label, "perplexity", "perplexity-conversations", "observed-export", conversations, List.of(),
				List.of(label
						+ ": Perplexity documents Export my data, not the JSON schema. RecallFerry reads the observed conversations[].messages[].query/answer layout."));
	}

	static boolean looksLikeDeepSeekSession(JsonNode root) {
		JsonNode message = first(root.get("messages"));
		return JsonSupport.isObject(root) && root.has("id") && root.get("id").isString() && root.has("messages")
				&& root.get("messages").isArray() && message != null && message.has("fragments")
				&& message.get("fragments").isArray();
	}

	static SourceImport parseDeepSeekSession(JsonNode root, String label) {
		List<Message> messages = new ArrayList<>();
		for (JsonNode raw : visibleDeepSeek(root)) {
			String roleName = text(raw, "role");
			String role = "USER".equals(roleName) ? "user" : "ASSISTANT".equals(roleName) ? "assistant" : null;
			if (role == null) {
				continue;
			}
			String body = deepSeekText(raw, role);
			if (!body.isEmpty()) {
				messages.add(new Message(role, body, JsonSupport.iso(raw.get("inserted_at"))));
			}
		}
		List<Conversation> conversations = messages.isEmpty() ? List.of()
				: List.of(new Conversation(firstNonBlank(text(root, "id"), "deepseek-session"),
						firstNonBlank(text(root, "title"), "DeepSeek conversation"), "deepseek",
						JsonSupport.iso(root.get("inserted_at")), null, messages));
		return new SourceImport(label, "deepseek", "deepseek-session", "official-docs", conversations, List.of(),
				List.of(label
						+ ": read with the DeepSeek export_format_version 3 session layout published in deepseek-ai source. THINK fragments are skipped."));
	}

	static boolean looksLikeDeepSeekLegacy(JsonNode root) {
		JsonNode first = first(root);
		if (first == null || !JsonSupport.isObject(first.get("mapping"))) {
			return false;
		}
		for (JsonNode node : first.get("mapping")) {
			for (JsonNode fragment : JsonSupport.array(node.path("message").get("fragments"))) {
				String type = text(fragment, "type");
				if (type.equals("REQUEST") || type.equals("RESPONSE") || type.equals("THINK")) {
					return true;
				}
			}
		}
		return false;
	}

	static SourceImport parseDeepSeekLegacy(JsonNode root, String label) {
		List<Conversation> conversations = new ArrayList<>();
		int index = 0;
		for (JsonNode item : JsonSupport.array(root)) {
			index++;
			if (!JsonSupport.isObject(item.get("mapping"))) {
				continue;
			}
			List<JsonNode> nodes = new ArrayList<>();
			item.get("mapping").forEach(nodes::add);
			nodes.sort((left, right) -> text(left.path("message"), "inserted_at")
				.compareTo(text(right.path("message"), "inserted_at")));
			List<Message> messages = new ArrayList<>();
			for (JsonNode node : nodes) {
				JsonNode message = node.get("message");
				if (!JsonSupport.isObject(message)) {
					continue;
				}
				boolean request = false;
				boolean response = false;
				for (JsonNode fragment : JsonSupport.array(message.get("fragments"))) {
					String type = text(fragment, "type");
					request = request || type.equals("REQUEST");
					response = response || type.equals("RESPONSE");
				}
				String role = request ? "user" : response ? "assistant" : null;
				if (role == null) {
					continue;
				}
				String body = deepSeekText(message, role);
				if (!body.isEmpty()) {
					messages.add(new Message(role, body, JsonSupport.iso(message.get("inserted_at"))));
				}
			}
			if (messages.isEmpty()) {
				continue;
			}
			conversations.add(new Conversation(firstNonBlank(text(item, "id"), "deepseek-" + index),
					firstNonBlank(text(item, "title"), "DeepSeek conversation " + index), "deepseek",
					JsonSupport.iso(item.get("inserted_at")), JsonSupport.iso(item.get("updated_at")), messages));
		}
		return new SourceImport(label, "deepseek", "deepseek-conversations", "observed-export", conversations, List.of(),
				List.of(label
						+ ": older DeepSeek conversations.json mapping layout, observed from public descriptions. Current DeepSeek exports use chat_sessions files."));
	}

	static boolean looksLikeMistral(JsonNode root, String fileName) {
		JsonNode first = first(root);
		return fileName.toLowerCase(Locale.ROOT).matches("chat-.+\\.json") && first != null && first.has("role")
				&& first.get("role").isString()
				&& ((first.has("content") && first.get("content").isString())
						|| (first.has("contentChunks") && first.get("contentChunks").isArray()));
	}

	static SourceImport parseMistral(JsonNode root, String label, String fileName) {
		List<Message> messages = new ArrayList<>();
		String chatId = fileName.replaceFirst("(?i)^chat-", "").replaceFirst("(?i)\\.json$", "");
		for (JsonNode item : JsonSupport.array(root)) {
			if (text(item, "chatId") != null && !text(item, "chatId").isBlank()) {
				chatId = text(item, "chatId");
			}
			String roleName = text(item, "role").toLowerCase(Locale.ROOT);
			String role = roleName.equals("user") ? "user" : roleName.equals("assistant") ? "assistant" : null;
			if (role == null) {
				continue;
			}
			String body = text(item, "content");
			if (body.isBlank()) {
				List<String> chunks = new ArrayList<>();
				for (JsonNode chunk : JsonSupport.array(item.get("contentChunks"))) {
					String type = firstNonBlank(text(chunk, "type"), "text").toLowerCase(Locale.ROOT);
					if (!type.equals("text") && !type.equals("markdown")) {
						continue;
					}
					String piece = firstNonBlank(text(chunk, "text"), text(chunk, "content"));
					if (!piece.isBlank()) {
						chunks.add(piece);
					}
				}
				body = String.join("\n\n", chunks);
			}
			body = JsonSupport.normalize(body);
			if (!body.isEmpty()) {
				JsonNode created = item.has("createdAt") ? item.get("createdAt") : item.get("created_at");
				messages.add(new Message(role, body, JsonSupport.iso(created)));
			}
		}
		String firstUser = messages.stream().filter(message -> message.role().equals("user")).map(Message::text).findFirst()
			.orElse("");
		List<Conversation> conversations = messages.isEmpty() ? List.of()
				: List.of(new Conversation(firstNonBlank(chatId, "mistral-chat"),
						firstNonBlank(clip(firstUser, 80), "Mistral conversation"), "mistral",
						messages.get(0).createdAt(), null, messages));
		return new SourceImport(label, "mistral", "mistral-chat", "observed-export", conversations, List.of(),
				List.of(label
						+ ": Mistral documents the export download, not the JSON schema. RecallFerry reads observed chat-<id>.json message arrays. Tool and system roles are skipped."));
	}

	static boolean looksLikeMetaAiJson(JsonNode root) {
		List<String[]> found = new ArrayList<>();
		collectMeta(root, found);
		return !found.isEmpty();
	}

	static SourceImport parseMetaAiJson(JsonNode root, String label) {
		List<String[]> found = new ArrayList<>();
		collectMeta(root, found);
		List<Conversation> conversations = new ArrayList<>();
		int index = 0;
		for (String[] item : found) {
			index++;
			List<Message> messages = metaTurns(item[1]);
			if (messages.isEmpty()) {
				continue;
			}
			conversations.add(new Conversation("meta-" + index, item[0].replaceFirst("(?i)\\.txt$", ""), "meta-ai", null,
					null, messages));
		}
		return new SourceImport(label, "meta-ai", "meta-ai-json", "observed-export", conversations, List.of(),
				List.of(label
						+ ": Meta documents an HTML or JSON export, not the JSON schema. RecallFerry reads observed label_values conversation text with You: and Meta AI: turns."));
	}

	static SourceImport parseMetaAiHtml(String html, String label) {
		List<Message> messages = metaTurns(JsonSupport.stripHtml(html));
		List<Conversation> conversations = messages.isEmpty() ? List.of()
				: List.of(new Conversation("meta-html", "Meta AI conversation", "meta-ai", null, null, messages));
		return new SourceImport(label, "meta-ai", "meta-ai-html", "observed-export", conversations, List.of(),
				List.of(label + ": Meta documents an HTML export. RecallFerry splits observed You: and Meta AI: turns from the page text."));
	}

	static SourceImport parseCopilotCsv(String text, String label) {
		List<String> header = CsvParser.header(text);
		List<List<String>> rows = CsvParser.parse(text);
		if (!rows.isEmpty()) {
			rows = rows.subList(1, rows.size());
		}
		int conversationCol = column(header, "Conversation");
		int timeCol = column(header, "Time");
		int authorCol = column(header, "Author");
		int messageCol = column(header, "Message");
		int chatNameCol = column(header, "ChatName");
		int createdCol = column(header, "CreatedAt");
		int contentCol = column(header, "MessageContent");
		int promptCol = column(header, "Prompt");
		int stampCol = column(header, "Timestamp");
		Map<String, List<Message>> grouped = new LinkedHashMap<>();
		if (conversationCol >= 0 && authorCol >= 0 && messageCol >= 0) {
			for (List<String> row : rows) {
				String author = cell(row, authorCol).toLowerCase(Locale.ROOT);
				String role = author.equals("human") || author.equals("user") ? "user" : "assistant";
				String body = JsonSupport.normalize(cell(row, messageCol));
				if (!body.isEmpty()) {
					add(grouped, blankTo(cell(row, conversationCol), "Copilot conversation"),
							new Message(role, body, isoCell(row, timeCol)));
				}
			}
		}
		else if (chatNameCol >= 0 && contentCol >= 0 && authorCol >= 0) {
			for (List<String> row : rows) {
				String author = cell(row, authorCol).toLowerCase(Locale.ROOT);
				String role = author.equals("user") || author.equals("human") ? "user" : "assistant";
				String body = JsonSupport.normalize(cell(row, contentCol));
				if (!body.isEmpty()) {
					add(grouped, blankTo(cell(row, chatNameCol), "Copilot conversation"),
							new Message(role, body, isoCell(row, createdCol)));
				}
			}
		}
		else if (promptCol >= 0) {
			for (List<String> row : rows) {
				String body = JsonSupport.normalize(cell(row, promptCol));
				if (!body.isEmpty()) {
					add(grouped, "Copilot prompts", new Message("user", body, isoCell(row, stampCol)));
				}
			}
		}
		else {
			return null;
		}
		List<Conversation> conversations = new ArrayList<>();
		int index = 0;
		for (Map.Entry<String, List<Message>> entry : grouped.entrySet()) {
			index++;
			conversations.add(new Conversation("copilot-" + index, entry.getKey(), "copilot",
					entry.getValue().isEmpty() ? null : entry.getValue().get(0).createdAt(), null, entry.getValue()));
		}
		return new SourceImport(label, "copilot", "copilot-csv", "observed-export", conversations, List.of(),
				List.of(label
						+ ": Microsoft documents a CSV activity-history export, not the column names. RecallFerry reads observed Copilot CSV headers and keeps the row order from the file."));
	}

	static boolean looksLikeRecallFerry(JsonNode root) {
		String format = text(root, "format");
		return JsonSupport.isObject(root) && ("recallferry".equals(format) || "memoryport".equals(format));
	}

	static SourceImport parseRecallFerry(JsonNode root, String label) {
		List<Conversation> conversations = new ArrayList<>();
		int index = 0;
		for (JsonNode item : JsonSupport.array(root.get("conversations"))) {
			index++;
			List<Message> messages = new ArrayList<>();
			for (JsonNode message : JsonSupport.array(item.get("messages"))) {
				String role = text(message, "role");
				String body = JsonSupport.normalize(text(message, "text"));
				if ((role.equals("user") || role.equals("assistant")) && !body.isEmpty()) {
					messages.add(new Message(role, body, JsonSupport.iso(message.get("createdAt"))));
				}
			}
			conversations.add(new Conversation(firstNonBlank(text(item, "id"), "recallferry-" + index),
					firstNonBlank(text(item, "title"), "Imported conversation " + index),
					firstNonBlank(text(item, "source"), "recallferry"), JsonSupport.iso(item.get("createdAt")),
					JsonSupport.iso(item.get("updatedAt")), messages));
		}
		List<MemoryFact> memories = new ArrayList<>();
		for (JsonNode item : JsonSupport.array(root.get("memories"))) {
			String body = text(item, "text").trim();
			if (body.isEmpty()) {
				continue;
			}
			String kind = text(item, "kind");
			if (!List.of("preference", "profile", "project", "instruction").contains(kind)) {
				kind = "fact";
			}
			memories.add(new MemoryFact(body, kind, firstNonBlank(text(item, "source"), "recallferry"),
					JsonSupport.iso(item.get("createdAt"))));
		}
		return new SourceImport(label, "recallferry", "recallferry-json", "generic", conversations, memories, List.of());
	}

	static boolean looksLikePi(JsonNode root) {
		JsonNode first = first(root.path("user_data").get("messages"));
		return first != null && first.has("text") && first.get("text").isString() && first.has("sender")
				&& first.get("sender").isString();
	}

	static SourceImport parsePi(JsonNode root, String label) {
		List<Message> messages = new ArrayList<>();
		for (JsonNode item : JsonSupport.array(root.path("user_data").get("messages"))) {
			String sender = text(item, "sender").toUpperCase(Locale.ROOT);
			String role = sender.equals("HUMAN") ? "user" : sender.equals("AI") ? "assistant" : null;
			String body = JsonSupport.normalize(text(item, "text"));
			if (role != null && !body.isEmpty()) {
				messages.add(new Message(role, body, JsonSupport.iso(item.get("sent_at"))));
			}
		}
		List<Conversation> conversations = messages.isEmpty() ? List.of()
				: List.of(new Conversation("pi-history", "Pi chat history", "pi", messages.get(0).createdAt(), null,
						messages));
		return new SourceImport(label, "pi", "pi-history", "official-docs", conversations, List.of(),
				List.of(label
						+ ": read with the Pi takeout layout published by Inflection. Account details and identifiers in user_data.details are skipped."));
	}

	static boolean looksLikeCharacterAi(JsonNode root, String fileName) {
		JsonNode first = first(root);
		return fileName.equalsIgnoreCase("message.json") && first != null && first.has("chat_id")
				&& first.get("chat_id").isString() && first.has("raw_content") && first.get("raw_content").isString();
	}

	static SourceImport parseCharacterAi(JsonNode root, String label) {
		List<JsonNode> rows = new ArrayList<>(JsonSupport.array(root));
		rows.sort((left, right) -> text(left, "create_time").compareTo(text(right, "create_time")));
		Map<String, List<String>> grouped = new LinkedHashMap<>();
		for (JsonNode row : rows) {
			String chatId = text(row, "chat_id");
			String body = text(row, "raw_content").trim();
			if (!chatId.isBlank() && !body.isEmpty()) {
				grouped.computeIfAbsent(chatId, key -> new ArrayList<>()).add(body);
			}
		}
		List<MemoryFact> memories = new ArrayList<>();
		int index = 0;
		for (Map.Entry<String, List<String>> entry : grouped.entrySet()) {
			index++;
			memories.add(new MemoryFact(
					"Character.AI chat " + index + " (" + entry.getKey() + "):\n" + String.join("\n", entry.getValue()),
					"fact", "character-ai", null));
		}
		return new SourceImport(label, "character-ai", "character-ai-messages", "observed-export", List.of(), memories,
				List.of(label
						+ ": Character.AI documents the export request, not the JSON schema. message.json has no speaker field, so each chat is kept as one note. Unzip the password-protected archive first."));
	}

	static SourceImport parseRule(String text, String label) {
		String body = text.replaceFirst("(?s)^---\\n.*?\\n---\\n?", "").trim();
		List<MemoryFact> memories = body.isEmpty() ? List.of()
				: List.of(new MemoryFact(body, "instruction", "rules", null));
		return new SourceImport(label, "rules", "rule-file", "official-docs", List.of(), memories,
				List.of(label + ": imported as an instruction file. Frontmatter was removed and the rule text was kept."));
	}

	static boolean isRulePath(String path, String name) {
		String normalized = path.replace('\\', '/').toLowerCase(Locale.ROOT);
		String lower = name.toLowerCase(Locale.ROOT);
		if (lower.endsWith(".mdc") || lower.endsWith(".instructions.md")) {
			return true;
		}
		if (List.of("agents.md", "claude.md", "gemini.md", "conventions.md", "copilot-instructions.md", ".roorules",
				".windsurfrules", ".cursorrules")
			.contains(lower)) {
			return true;
		}
		return normalized.matches(".*(?:^|/)(?:\\.cursor/rules|\\.grok/rules|\\.clinerules|\\.cline/rules|\\.roo/rules|\\.continue/rules|\\.devin/rules|\\.windsurf/rules)/.*")
				&& (lower.endsWith(".md") || lower.endsWith(".txt"));
	}

	private static List<JsonNode> visibleDeepSeek(JsonNode record) {
		Map<Integer, JsonNode> byId = new LinkedHashMap<>();
		for (JsonNode message : JsonSupport.array(record.get("messages"))) {
			if (message.has("id") && message.get("id").isNumber()) {
				byId.put(message.get("id").asInt(), message);
			}
		}
		Integer current = record.has("current_message_id") && record.get("current_message_id").isNumber()
				? record.get("current_message_id").asInt()
				: byId.keySet().stream().max(Integer::compareTo).orElse(null);
		if (current == null || !byId.containsKey(current)) {
			return JsonSupport.array(record.get("messages"));
		}
		List<JsonNode> chain = new ArrayList<>();
		List<Integer> seen = new ArrayList<>();
		Integer cursor = current;
		while (cursor != null && byId.containsKey(cursor) && !seen.contains(cursor)) {
			seen.add(cursor);
			JsonNode message = byId.get(cursor);
			chain.add(message);
			cursor = message.has("parent_id") && message.get("parent_id").isNumber() ? message.get("parent_id").asInt()
					: null;
		}
		java.util.Collections.reverse(chain);
		return chain;
	}

	private static String deepSeekText(JsonNode message, String role) {
		List<String> parts = new ArrayList<>();
		for (JsonNode fragment : JsonSupport.array(message.get("fragments"))) {
			String type = text(fragment, "type");
			String content = text(fragment, "content");
			if (content.isBlank()) {
				continue;
			}
			if (role.equals("user") && type.equals("REQUEST")) {
				parts.add(content);
			}
			if (role.equals("assistant") && (type.equals("RESPONSE") || type.equals("TEMPLATE_RESPONSE"))) {
				parts.add(content);
			}
		}
		return JsonSupport.normalize(String.join("\n\n", parts));
	}

	private static void collectMeta(JsonNode node, List<String[]> out) {
		if (node == null || node.isNull()) {
			return;
		}
		if (node.isArray()) {
			node.forEach(child -> collectMeta(child, out));
			return;
		}
		if (!node.isObject()) {
			return;
		}
		String label = text(node, "label");
		String value = text(node, "value");
		if (!value.isBlank() && (label + "\n" + value).toLowerCase(Locale.ROOT).contains("conversation with meta ai")) {
			out.add(new String[] { label.isBlank() ? "Meta AI conversation" : label, value });
		}
		if (node.has("dict")) {
			collectMeta(node.get("dict"), out);
		}
		if (node.has("label_values")) {
			collectMeta(node.get("label_values"), out);
		}
	}

	private static List<Message> metaTurns(String text) {
		List<Message> messages = new ArrayList<>();
		java.util.regex.Pattern pattern = java.util.regex.Pattern.compile("(?:^|\\n)\\s*(You|Meta AI)\\s*:\\s*");
		java.util.regex.Matcher matcher = pattern.matcher(text);
		List<int[]> spans = new ArrayList<>();
		List<String> roles = new ArrayList<>();
		while (matcher.find()) {
			spans.add(new int[] { matcher.start(), matcher.end() });
			roles.add(matcher.group(1));
		}
		for (int i = 0; i < spans.size(); i++) {
			int start = spans.get(i)[1];
			int end = i + 1 < spans.size() ? spans.get(i + 1)[0] : text.length();
			String body = JsonSupport.normalize(text.substring(start, end));
			if (!body.isEmpty()) {
				messages.add(new Message(roles.get(i).equals("You") ? "user" : "assistant", body, null));
			}
		}
		return messages;
	}

	private static String grokTime(JsonNode node) {
		if (node != null && node.has("$date")) {
			JsonNode nested = node.get("$date");
			String millis = nested.has("$numberLong") ? nested.get("$numberLong").asString("") : "";
			if (millis.matches("\\d+")) {
				return java.time.Instant.ofEpochMilli(Long.parseLong(millis)).toString();
			}
		}
		return JsonSupport.iso(node);
	}

	private static JsonNode first(JsonNode node) {
		List<JsonNode> items = JsonSupport.array(node);
		return items.isEmpty() ? null : items.get(0);
	}

	private static String text(JsonNode node, String field) {
		String value = JsonSupport.text(node, field);
		return value == null ? "" : value;
	}

	private static int column(List<String> header, String name) {
		for (int i = 0; i < header.size(); i++) {
			if (header.get(i).equalsIgnoreCase(name)) {
				return i;
			}
		}
		return -1;
	}

	private static String cell(List<String> row, int index) {
		return index >= 0 && index < row.size() ? row.get(index).trim() : "";
	}

	private static String isoCell(List<String> row, int index) {
		String value = cell(row, index);
		if (value.isEmpty()) {
			return null;
		}
		try {
			return java.time.Instant.parse(value).toString();
		}
		catch (RuntimeException ex) {
			return value;
		}
	}

	private static void add(Map<String, List<Message>> grouped, String title, Message message) {
		grouped.computeIfAbsent(title, key -> new ArrayList<>()).add(message);
	}

	private static String blankTo(String value, String fallback) {
		return value == null || value.isBlank() ? fallback : value;
	}

	private static String clip(String value, int max) {
		if (value == null) {
			return "";
		}
		return value.length() <= max ? value : value.substring(0, max);
	}

	private static String firstNonBlank(String... values) {
		for (String value : values) {
			if (value != null && !value.isBlank()) {
				return value.trim();
			}
		}
		return "";
	}

}
