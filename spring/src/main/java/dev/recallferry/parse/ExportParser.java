package dev.recallferry.parse;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import dev.recallferry.json.JsonSupport;
import dev.recallferry.model.Models.Conversation;
import dev.recallferry.model.Models.MemoryFact;
import dev.recallferry.model.Models.Message;
import dev.recallferry.model.Models.SourceImport;
import tools.jackson.databind.JsonNode;

public final class ExportParser {

	private static final String CLAUDE_ROOT = "00000000-0000-4000-8000-000000000000";
	private static final Pattern GEMINI_ID = Pattern.compile("gemini\\.google\\.com/app/(?:c/)?([A-Za-z0-9_-]+)",
			Pattern.CASE_INSENSITIVE);
	private static final Pattern PREFERENCE = Pattern.compile(
			"\\b(i prefer|i like|i usually|i always|i never|please always|please never|call me|my name is|i work (?:as|at|on)|remember that)\\b",
			Pattern.CASE_INSENSITIVE);

	private ExportParser() {
	}

	public static SourceImport parseFile(String inputPath, String relativePath, String fileName, String text) {
		String lower = fileName.toLowerCase(Locale.ROOT);
		String label = inputPath + ":" + relativePath;
		if (lower.equals("user.json") || lower.equals("users.json") || lower.equals("message_feedback.json")) {
			return new SourceImport(label, "account-metadata", "skipped-account-file", "observed-export", List.of(),
					List.of(), List.of(fileName
							+ ": skipped account metadata so emails, names, and phone numbers from the export profile are not copied into memory files."));
		}
		if (ExtraParsers.isRulePath(relativePath, fileName)) {
			return withExtracted(ExtraParsers.parseRule(text, label));
		}
		if (lower.endsWith(".csv")) {
			SourceImport csv = ExtraParsers.parseCopilotCsv(text, label);
			if (csv != null) {
				return withExtracted(csv);
			}
			String trimmed = text.trim();
			List<MemoryFact> memories = trimmed.isEmpty() ? List.of()
					: List.of(new MemoryFact(trimmed, "fact", "generic-csv", null));
			return new SourceImport(label, "generic-csv", "generic-csv", "generic", List.of(), memories, List.of(
					label + ": CSV headers were not a recognized Copilot export. The file was kept as one generic note."));
		}
		if (lower.endsWith(".html") || lower.endsWith(".htm")) {
			if (text.toLowerCase(Locale.ROOT).contains("meta ai")
					|| text.toLowerCase(Locale.ROOT).contains("conversation with meta ai")) {
				return withExtracted(ExtraParsers.parseMetaAiHtml(text, label));
			}
			return new SourceImport(label, "generic-html", "generic-html", "generic", List.of(), List.of(),
					List.of(label + ": HTML file was not recognized as a Meta AI conversation export and was skipped."));
		}
		if (lower.endsWith(".md") || lower.endsWith(".markdown") || lower.endsWith(".txt")) {
			String trimmed = text.trim();
			List<MemoryFact> memories = trimmed.isEmpty() ? List.of()
					: List.of(new MemoryFact(trimmed, "fact", "markdown", null));
			return new SourceImport(label, "markdown", "markdown", "generic", List.of(), memories, List.of(
					label + ": imported with the generic Markdown importer. The whole file is treated as one memory note."));
		}
		if (!lower.endsWith(".json")) {
			return null;
		}
		JsonNode root;
		try {
			root = JsonSupport.parse(text);
		}
		catch (RuntimeException ex) {
			return new SourceImport(label, "unknown", "invalid-json", "generic", List.of(), List.of(),
					List.of("Could not parse JSON in " + fileName + ": " + ex.getMessage()));
		}
		String format = detect(root, fileName);
		SourceImport imported = switch (format) {
			case "recallferry-json" -> ExtraParsers.parseRecallFerry(root, label);
			case "pi-history" -> ExtraParsers.parsePi(root, label);
			case "grok-backend" -> ExtraParsers.parseGrok(root, label);
			case "perplexity-conversations" -> ExtraParsers.parsePerplexity(root, label);
			case "deepseek-session" -> ExtraParsers.parseDeepSeekSession(root, label);
			case "deepseek-conversations" -> ExtraParsers.parseDeepSeekLegacy(root, label);
			case "deepseek-manifest", "deepseek-index" -> new SourceImport(label, "deepseek", format, "official-docs",
					List.of(), List.of(),
					List.of(label + ": DeepSeek export index file. Conversations are read from chat_sessions JSON files."));
			case "mistral-chat" -> ExtraParsers.parseMistral(root, label, fileName);
			case "meta-ai-json" -> ExtraParsers.parseMetaAiJson(root, label);
			case "character-ai-messages" -> ExtraParsers.parseCharacterAi(root, label);
			case "chatgpt-conversations" -> parseChatGpt(root, label);
			case "chatgpt-memory" -> parseChatGptMemory(root, label);
			case "claude-conversations" -> parseClaude(root, label);
			case "claude-memories" -> parseClaudeMemories(root, label);
			case "claude-projects" -> parseClaudeProjects(root, label);
			case "claude-manifest" -> new SourceImport(label, "claude", "claude-manifest", "observed-export", List.of(),
					List.of(), List.of(label
							+ ": this looks like a Claude export manifest. RecallFerry does not download export links. Download each listed ZIP while signed in, then pass those local ZIP files or folders."));
			case "gemini-activity" -> parseGemini(root, label);
			default -> parseGeneric(root, label);
		};
		List<MemoryFact> memories = new ArrayList<>(imported.memories());
		memories.addAll(extractPreferences(imported.conversations()));
		return new SourceImport(imported.inputPath(), imported.source(), imported.format(), imported.verification(),
				imported.conversations(), memories, imported.warnings());
	}

	private static SourceImport withExtracted(SourceImport imported) {
		List<MemoryFact> memories = new ArrayList<>(imported.memories());
		memories.addAll(extractPreferences(imported.conversations()));
		return new SourceImport(imported.inputPath(), imported.source(), imported.format(), imported.verification(),
				imported.conversations(), memories, imported.warnings());
	}

	static String detect(JsonNode root, String fileName) {
		List<JsonNode> items = JsonSupport.array(root);
		if (ExtraParsers.looksLikeRecallFerry(root)) {
			return "recallferry-json";
		}
		if (ExtraParsers.looksLikePi(root)) {
			return "pi-history";
		}
		if (ExtraParsers.looksLikeGrok(root)) {
			return "grok-backend";
		}
		if (ExtraParsers.looksLikePerplexity(root, fileName)) {
			return "perplexity-conversations";
		}
		if (ExtraParsers.looksLikeDeepSeekSession(root)) {
			return "deepseek-session";
		}
		if (ExtraParsers.looksLikeDeepSeekLegacy(root)) {
			return "deepseek-conversations";
		}
		if (ExtraParsers.looksLikeMistral(root, fileName)) {
			return "mistral-chat";
		}
		if (ExtraParsers.looksLikeMetaAiJson(root)) {
			return "meta-ai-json";
		}
		if (ExtraParsers.looksLikeCharacterAi(root, fileName)) {
			return "character-ai-messages";
		}
		if (JsonSupport.isObject(root) && root.has("export_format_version") && fileName.equalsIgnoreCase("manifest.json")) {
			return "deepseek-manifest";
		}
		if (fileName.equalsIgnoreCase("chat_session_index.json") && items.stream().allMatch(item -> item.has("id"))) {
			return "deepseek-index";
		}
		if (items.stream().anyMatch(ExportParser::looksLikeChatGpt)) {
			return "chatgpt-conversations";
		}
		if (items.stream().anyMatch(item -> item.has("chat_messages"))) {
			return "claude-conversations";
		}
		if (items.stream().anyMatch(ExportParser::looksLikeGemini)) {
			return "gemini-activity";
		}
		if (items.stream().anyMatch(item -> item.has("content") && (item.has("enabled") || item.has("id")))
				&& fileName.toLowerCase(Locale.ROOT).contains("memor")) {
			return "chatgpt-memory";
		}
		if (items.stream().anyMatch(item -> item.has("conversations_memory") || item.has("project_memories"))
				|| (JsonSupport.isObject(root) && (root.has("conversations_memory") || root.has("project_memories")))) {
			return "claude-memories";
		}
		if (fileName.equalsIgnoreCase("projects.json") && items.stream()
			.anyMatch(item -> item.has("prompt_template") || item.has("docs"))) {
			return "claude-projects";
		}
		if (JsonSupport.isObject(root) && root.has("data_files") && fileName.equalsIgnoreCase("manifest.json")) {
			return "claude-manifest";
		}
		return "generic-json";
	}

	private static boolean looksLikeChatGpt(JsonNode node) {
		return JsonSupport.isObject(node) && node.has("mapping") && (node.has("current_node") || node.has("title"));
	}

	private static boolean looksLikeGemini(JsonNode node) {
		if (!JsonSupport.isObject(node)) {
			return false;
		}
		String header = JsonSupport.text(node, "header");
		boolean product = header != null && header.toLowerCase(Locale.ROOT).matches(".*(gemini|bard).*");
		if (node.has("products")) {
			for (JsonNode productNode : JsonSupport.array(node.get("products"))) {
				if (productNode.asString("").toLowerCase(Locale.ROOT).matches(".*(gemini|bard).*")) {
					product = true;
				}
			}
		}
		return product && (node.has("title") || node.has("time") || node.has("safeHtmlItem") || node.has("userInteractions")
				|| node.has("details"));
	}

	private static SourceImport parseChatGpt(JsonNode root, String label) {
		List<Conversation> conversations = new ArrayList<>();
		int index = 0;
		for (JsonNode item : JsonSupport.array(root)) {
			index++;
			if (!item.has("mapping")) {
				continue;
			}
			List<Message> messages = new ArrayList<>();
			for (JsonNode node : visibleChatGptNodes(item)) {
				JsonNode message = node.get("message");
				if (message == null || message.isNull()) {
					continue;
				}
				JsonNode metadata = message.get("metadata");
				if (metadata != null && metadata.path("is_visually_hidden_from_conversation").asBoolean(false)) {
					continue;
				}
				String role = JsonSupport.text(message.path("author"), "role");
				if (!"user".equals(role) && !"assistant".equals(role)) {
					continue;
				}
				String text = JsonSupport.normalize(chatGptText(message.get("content")));
				if (text.isEmpty()) {
					continue;
				}
				messages.add(new Message(role, text, JsonSupport.iso(message.get("create_time"))));
			}
			if (messages.isEmpty()) {
				continue;
			}
			String id = firstNonBlank(JsonSupport.text(item, "conversation_id"), JsonSupport.text(item, "id"),
					"chatgpt-" + index);
			String title = firstNonBlank(JsonSupport.text(item, "title"), "Untitled ChatGPT conversation");
			conversations.add(new Conversation(id, title, "chatgpt", JsonSupport.iso(item.get("create_time")),
					JsonSupport.iso(item.get("update_time")), messages));
		}
		List<String> warnings = conversations.isEmpty()
				? List.of(label + ": ChatGPT conversations file contained no readable user or assistant messages.")
				: List.of();
		return new SourceImport(label, "chatgpt", "chatgpt-conversations", "observed-export", conversations, List.of(),
				warnings);
	}

	private static List<JsonNode> visibleChatGptNodes(JsonNode conversation) {
		JsonNode mapping = conversation.get("mapping");
		List<JsonNode> chain = new ArrayList<>();
		String nodeId = JsonSupport.text(conversation, "current_node");
		List<String> seen = new ArrayList<>();
		while (nodeId != null && mapping.has(nodeId) && !seen.contains(nodeId)) {
			seen.add(nodeId);
			JsonNode node = mapping.get(nodeId);
			chain.add(node);
			nodeId = JsonSupport.text(node, "parent");
		}
		if (!chain.isEmpty()) {
			List<JsonNode> reversed = new ArrayList<>(chain);
			java.util.Collections.reverse(reversed);
			return reversed;
		}
		List<JsonNode> nodes = new ArrayList<>();
		mapping.forEach(nodes::add);
		nodes.sort(Comparator.comparingDouble(node -> node.path("message").path("create_time").asDouble(0)));
		return nodes;
	}

	private static String chatGptText(JsonNode content) {
		if (content == null || content.isNull()) {
			return "";
		}
		if (content.isString()) {
			return content.asString();
		}
		if (content.has("parts")) {
			List<String> parts = new ArrayList<>();
			for (JsonNode part : JsonSupport.array(content.get("parts"))) {
				if (part.isString()) {
					parts.add(part.asString());
				}
				else if (part.has("text")) {
					parts.add(part.get("text").asString(""));
				}
			}
			return String.join("\n\n", parts);
		}
		return JsonSupport.text(content, "text") == null ? "" : JsonSupport.text(content, "text");
	}

	private static SourceImport parseChatGptMemory(JsonNode root, String label) {
		List<MemoryFact> memories = new ArrayList<>();
		for (JsonNode item : JsonSupport.array(root)) {
			String content = JsonSupport.text(item, "content");
			if (content == null || content.isBlank() || (item.has("enabled") && !item.get("enabled").asBoolean(true))) {
				continue;
			}
			memories.add(new MemoryFact(content.trim(), "fact", "chatgpt", JsonSupport.iso(item.get("created_at"))));
		}
		List<String> warnings = memories.isEmpty()
				? List.of(label + ": no enabled ChatGPT memory entries were found. OpenAI does not document this file.")
				: List.of("ChatGPT memory files are an observed layout. OpenAI's export help page does not document memory.json.");
		return new SourceImport(label, "chatgpt", "chatgpt-memory", "observed-export", List.of(), memories, warnings);
	}

	private static SourceImport parseClaude(JsonNode root, String label) {
		List<Conversation> conversations = new ArrayList<>();
		int index = 0;
		for (JsonNode item : JsonSupport.array(root)) {
			index++;
			if (!item.has("chat_messages")) {
				continue;
			}
			List<Message> messages = new ArrayList<>();
			for (JsonNode raw : orderedClaudeMessages(item.get("chat_messages"))) {
				String sender = JsonSupport.text(raw, "sender");
				String role = "human".equals(sender) ? "user" : "assistant".equals(sender) ? "assistant" : null;
				if (role == null) {
					continue;
				}
				String text = JsonSupport.normalize(claudeText(raw));
				if (text.isEmpty()) {
					continue;
				}
				messages.add(new Message(role, text, JsonSupport.iso(raw.get("created_at"))));
			}
			if (messages.isEmpty()) {
				continue;
			}
			conversations.add(new Conversation(firstNonBlank(JsonSupport.text(item, "uuid"), "claude-" + index),
					firstNonBlank(JsonSupport.text(item, "name"), "Untitled Claude conversation"), "claude",
					JsonSupport.iso(item.get("created_at")), JsonSupport.iso(item.get("updated_at")), messages));
		}
		List<String> warnings = conversations.isEmpty()
				? List.of(label + ": Claude conversations file contained no readable messages.")
				: List.of();
		return new SourceImport(label, "claude", "claude-conversations", "observed-export", conversations, List.of(),
				warnings);
	}

	private static List<JsonNode> orderedClaudeMessages(JsonNode rawMessages) {
		List<JsonNode> messages = JsonSupport.array(rawMessages);
		Map<String, JsonNode> byId = new LinkedHashMap<>();
		for (JsonNode message : messages) {
			String id = JsonSupport.text(message, "uuid");
			if (id != null) {
				byId.put(id, message);
			}
		}
		JsonNode newest = messages.stream()
			.filter(message -> JsonSupport.text(message, "uuid") != null)
			.max(Comparator.comparing(message -> {
				String iso = JsonSupport.iso(message.get("created_at"));
				return iso == null ? "" : iso;
			}))
			.orElse(null);
		if (newest == null) {
			return messages;
		}
		List<JsonNode> chain = new ArrayList<>();
		List<String> seen = new ArrayList<>();
		JsonNode current = newest;
		while (current != null) {
			String id = JsonSupport.text(current, "uuid");
			if (id == null || seen.contains(id)) {
				break;
			}
			seen.add(id);
			chain.add(current);
			String parent = JsonSupport.text(current, "parent_message_uuid");
			if (parent == null || CLAUDE_ROOT.equals(parent)) {
				break;
			}
			current = byId.get(parent);
			if (current == null) {
				return messages;
			}
		}
		java.util.Collections.reverse(chain);
		return chain;
	}

	private static String claudeText(JsonNode message) {
		if (message.has("content") && message.get("content").isArray() && !message.get("content").isEmpty()) {
			List<String> texts = new ArrayList<>();
			for (JsonNode block : JsonSupport.array(message.get("content"))) {
				if ("text".equals(JsonSupport.text(block, "type")) && block.has("text")) {
					texts.add(block.get("text").asString(""));
				}
			}
			if (!texts.isEmpty()) {
				return String.join("\n\n", texts);
			}
		}
		String text = JsonSupport.text(message, "text");
		return text == null ? "" : text;
	}

	private static SourceImport parseClaudeMemories(JsonNode root, String label) {
		List<JsonNode> records = JsonSupport.isArray(root) ? JsonSupport.array(root) : List.of(root);
		List<MemoryFact> memories = new ArrayList<>();
		for (JsonNode record : records) {
			String conversationsMemory = JsonSupport.text(record, "conversations_memory");
			if (conversationsMemory != null) {
				for (String line : conversationsMemory.split("\\n+")) {
					String cleaned = line.replaceFirst("^\\s*[-*]\\s*", "").trim();
					if (!cleaned.isEmpty()) {
						memories.add(new MemoryFact(cleaned, "profile", "claude", null));
					}
				}
			}
			JsonNode projects = record.get("project_memories");
			if (projects != null && projects.isObject()) {
				projects.properties().forEach(entry -> {
					String text = entry.getValue().asString("");
					if (!text.isBlank()) {
						memories.add(new MemoryFact("Project " + entry.getKey() + ": " + text.trim(), "project", "claude",
								null));
					}
				});
			}
		}
		List<String> warnings = memories.isEmpty() ? List.of(label + ": Claude memories file contained no memory text.")
				: List.of();
		return new SourceImport(label, "claude", "claude-memories", "observed-export", List.of(), memories, warnings);
	}

	private static SourceImport parseClaudeProjects(JsonNode root, String label) {
		List<MemoryFact> memories = new ArrayList<>();
		for (JsonNode item : JsonSupport.array(root)) {
			List<String> bits = new ArrayList<>();
			String name = JsonSupport.text(item, "name");
			String description = JsonSupport.text(item, "description");
			String prompt = JsonSupport.text(item, "prompt_template");
			if (name != null && !name.isBlank()) {
				bits.add("Project: " + name.trim());
			}
			if (description != null && !description.isBlank()) {
				bits.add(description.trim());
			}
			if (prompt != null && !prompt.isBlank()) {
				bits.add(prompt.trim());
			}
			if (!bits.isEmpty()) {
				memories.add(new MemoryFact(String.join(" — ", bits), "project", "claude", null));
			}
		}
		return new SourceImport(label, "claude", "claude-projects", "observed-export", List.of(), memories, List.of());
	}

	private static SourceImport parseGemini(JsonNode root, String label) {
		record Turn(String id, String time, String user, String assistant) {
		}
		List<Turn> turns = new ArrayList<>();
		int skipped = 0;
		int index = 0;
		for (JsonNode entry : JsonSupport.array(root)) {
			index++;
			if (!looksLikeGemini(entry)) {
				skipped++;
				continue;
			}
			String user = JsonSupport.normalize(firstNonBlank(JsonSupport.text(entry, "text"), geminiDetail(entry, "request"),
					geminiInteraction(entry, true), geminiPrompt(JsonSupport.text(entry, "title"))));
			String assistant = JsonSupport.normalize(firstNonBlank(geminiHtml(entry), geminiDetail(entry, "response"),
					geminiInteraction(entry, false)));
			if (user.isEmpty() && assistant.isEmpty()) {
				continue;
			}
			String id = geminiConversationId(entry);
			turns.add(new Turn(id == null ? "gemini-ungrouped-" + index : id, JsonSupport.iso(entry.get("time")), user,
					assistant));
		}
		turns.sort(Comparator.comparing(turn -> turn.time() == null ? "" : turn.time()));
		Map<String, List<Turn>> grouped = new LinkedHashMap<>();
		for (Turn turn : turns) {
			grouped.computeIfAbsent(turn.id(), key -> new ArrayList<>()).add(turn);
		}
		List<Conversation> conversations = new ArrayList<>();
		boolean ungrouped = false;
		for (Map.Entry<String, List<Turn>> group : grouped.entrySet()) {
			List<Message> messages = new ArrayList<>();
			for (Turn turn : group.getValue()) {
				if (!turn.user().isEmpty()) {
					messages.add(new Message("user", turn.user(), turn.time()));
				}
				if (!turn.assistant().isEmpty()) {
					messages.add(new Message("assistant", turn.assistant(), turn.time()));
				}
			}
			if (messages.isEmpty()) {
				continue;
			}
			if (group.getKey().startsWith("gemini-ungrouped-")) {
				ungrouped = true;
			}
			String title = messages.stream()
				.filter(message -> "user".equals(message.role()))
				.map(Message::text)
				.findFirst()
				.orElse("Gemini conversation");
			if (title.length() > 80) {
				title = title.substring(0, 80);
			}
			conversations.add(new Conversation(group.getKey(), title, "gemini", group.getValue().get(0).time(),
					group.getValue().get(group.getValue().size() - 1).time(), messages));
		}
		List<String> warnings = new ArrayList<>();
		if (skipped > 0) {
			warnings.add(label + ": skipped " + skipped + " activity entries that were not Gemini Apps or Bard.");
		}
		if (ungrouped) {
			warnings.add(label
					+ ": some Gemini entries had no conversation URL, so each of those turns was kept as its own conversation.");
		}
		if (conversations.isEmpty()) {
			warnings.add(label + ": no Gemini Apps activity records were found.");
		}
		else {
			warnings.add(
					"Gemini Takeout is an activity log. Responses can be missing or truncated in the export, and RecallFerry cannot recover text Google omitted.");
		}
		return new SourceImport(label, "gemini", "gemini-activity", "observed-export", conversations, List.of(), warnings);
	}

	private static String geminiPrompt(String title) {
		if (title == null) {
			return "";
		}
		String text = title.trim()
			.replaceFirst("(?i)^prompted\\s+", "")
			.replaceFirst("(?i)^asked:\\s+", "")
			.replaceFirst("(?i)^asked\\s+", "")
			.replaceFirst("(?i)^submitted query\\s+", "")
			.replaceFirst("(?i)^query submitted\\s+", "");
		return text.equalsIgnoreCase("used gemini apps") ? "" : text;
	}

	private static String geminiHtml(JsonNode entry) {
		List<String> html = new ArrayList<>();
		for (JsonNode item : JsonSupport.array(entry.get("safeHtmlItem"))) {
			String value = JsonSupport.text(item, "html");
			if (value != null) {
				html.add(value);
			}
		}
		return html.isEmpty() ? "" : JsonSupport.stripHtml(String.join("\n\n", html));
	}

	private static String geminiDetail(JsonNode entry, String kind) {
		for (JsonNode detail : JsonSupport.array(entry.get("details"))) {
			String name = JsonSupport.text(detail, "name");
			String value = JsonSupport.text(detail, "value");
			if (name != null && value != null && name.toLowerCase(Locale.ROOT).contains(kind)) {
				return value.trim();
			}
		}
		return "";
	}

	private static String geminiInteraction(JsonNode entry, boolean request) {
		List<String> texts = new ArrayList<>();
		for (JsonNode item : JsonSupport.array(entry.get("userInteractions"))) {
			JsonNode interaction = item.has("userInteraction") ? item.get("userInteraction") : item;
			String raw = JsonSupport.text(interaction, request ? "request" : "response");
			if (raw == null) {
				continue;
			}
			JsonNode parsed = JsonSupport.parseMaybeJson(raw);
			if (parsed != null) {
				JsonSupport.collectStrings(parsed, texts, 0);
			}
			else if (raw.trim().length() > 1) {
				texts.add(raw.trim());
			}
		}
		return String.join("\n\n", texts);
	}

	private static String geminiConversationId(JsonNode entry) {
		List<String> urls = new ArrayList<>();
		String titleUrl = JsonSupport.text(entry, "titleUrl");
		if (titleUrl != null) {
			urls.add(titleUrl);
		}
		for (JsonNode detail : JsonSupport.array(entry.get("details"))) {
			String url = JsonSupport.text(detail, "url");
			if (url != null) {
				urls.add(url);
			}
		}
		for (String url : urls) {
			Matcher matcher = GEMINI_ID.matcher(url);
			if (matcher.find()) {
				return matcher.group(1);
			}
		}
		return null;
	}

	private static SourceImport parseGeneric(JsonNode root, String label) {
		List<Conversation> conversations = new ArrayList<>();
		List<MemoryFact> memories = new ArrayList<>();
		List<String> warnings = new ArrayList<>();
		warnings.add(label + ": imported with the generic JSON importer. This is not a verified vendor export layout.");
		JsonNode conversationNodes = null;
		if (JsonSupport.isObject(root) && root.has("conversations")) {
			conversationNodes = root.get("conversations");
		}
		else if (JsonSupport.isArray(root) && JsonSupport.array(root).stream().anyMatch(item -> item.has("messages"))) {
			conversationNodes = root;
		}
		if (conversationNodes != null) {
			int index = 0;
			for (JsonNode item : JsonSupport.array(conversationNodes)) {
				index++;
				List<Message> messages = genericMessages(item.get("messages"));
				if (messages.isEmpty()) {
					continue;
				}
				conversations.add(new Conversation(firstNonBlank(JsonSupport.text(item, "id"), JsonSupport.text(item, "uuid"),
						"generic-" + index),
						firstNonBlank(JsonSupport.text(item, "title"), JsonSupport.text(item, "name"),
								"Generic conversation " + index),
						"generic-json", JsonSupport.iso(item.get("created_at")), null, messages));
			}
		}
		else if (JsonSupport.isArray(root)) {
			List<Message> messages = genericMessages(root);
			if (!messages.isEmpty()) {
				conversations.add(new Conversation("generic-messages", "Generic message list", "generic-json", null, null,
						messages));
			}
		}
		JsonNode memoryNodes = JsonSupport.isObject(root) && root.has("memories") ? root.get("memories")
				: conversations.isEmpty() && JsonSupport.isArray(root) ? root : null;
		if (memoryNodes != null) {
			for (JsonNode item : JsonSupport.array(memoryNodes)) {
				if (item.isString() && !item.asString().isBlank()) {
					memories.add(new MemoryFact(item.asString().trim(), "fact", "generic-json", null));
				}
				else {
					String text = firstNonBlank(JsonSupport.text(item, "text"), JsonSupport.text(item, "content"),
							JsonSupport.text(item, "memory"));
					if (text != null && !text.isBlank()) {
						memories.add(new MemoryFact(text.trim(), "fact", "generic-json", null));
					}
				}
			}
		}
		if (conversations.isEmpty() && memories.isEmpty()) {
			warnings.add(label + ": generic JSON importer found no conversations or memory strings.");
		}
		return new SourceImport(label, "generic-json", "generic-json", "generic", conversations, memories, warnings);
	}

	private static List<Message> genericMessages(JsonNode node) {
		List<Message> messages = new ArrayList<>();
		for (JsonNode item : JsonSupport.array(node)) {
			String role = JsonSupport.text(item, "role");
			if (role == null) {
				role = JsonSupport.text(item, "sender");
			}
			if (role != null) {
				role = role.toLowerCase(Locale.ROOT);
				if (role.equals("human")) {
					role = "user";
				}
				if (role.equals("model") || role.equals("bot")) {
					role = "assistant";
				}
			}
			if (!"user".equals(role) && !"assistant".equals(role)) {
				continue;
			}
			String text = JsonSupport.text(item, "content");
			if (text == null) {
				text = JsonSupport.text(item, "text");
			}
			text = JsonSupport.normalize(text);
			if (!text.isEmpty()) {
				messages.add(new Message(role, text, null));
			}
		}
		return messages;
	}

	private static List<MemoryFact> extractPreferences(List<Conversation> conversations) {
		List<MemoryFact> memories = new ArrayList<>();
		for (Conversation conversation : conversations) {
			for (Message message : conversation.messages()) {
				if (!"user".equals(message.role())) {
					continue;
				}
				for (String sentence : message.text().split("(?<=[.!?])\\s+")) {
					String text = JsonSupport.normalize(sentence);
					if (text.length() < 12 || text.length() > 400 || !PREFERENCE.matcher(text).find()) {
						continue;
					}
					if (dev.recallferry.redact.Redactor.redact(text).hits().stream().mapToInt(hit -> hit.count()).sum() > 0) {
						continue;
					}
					String kind = text.toLowerCase(Locale.ROOT).matches(".*(prefer|like|always|never|call me).*")
							? "preference"
							: "profile";
					memories.add(new MemoryFact(text, kind, conversation.source(), message.createdAt()));
				}
			}
		}
		return memories;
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
