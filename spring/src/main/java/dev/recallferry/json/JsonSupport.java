package dev.recallferry.json;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

public final class JsonSupport {

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	private JsonSupport() {
	}

	public static JsonNode parse(String text) {
		return MAPPER.readTree(text);
	}

	public static String text(JsonNode node, String field) {
		if (node == null || !node.has(field) || node.get(field).isNull()) {
			return null;
		}
		JsonNode value = node.get(field);
		return value.isValueNode() ? value.asString() : null;
	}

	public static boolean isObject(JsonNode node) {
		return node != null && node.isObject();
	}

	public static boolean isArray(JsonNode node) {
		return node != null && node.isArray();
	}

	public static List<JsonNode> array(JsonNode node) {
		List<JsonNode> items = new ArrayList<>();
		if (isArray(node)) {
			node.forEach(items::add);
		}
		return items;
	}

	public static String normalize(String value) {
		if (value == null) {
			return "";
		}
		return value.replaceAll("\\s+", " ").trim();
	}

	public static String iso(JsonNode node) {
		if (node == null || node.isNull()) {
			return null;
		}
		if (node.isNumber()) {
			double raw = node.asDouble();
			long millis = raw > 1_000_000_000_000d ? (long) raw : (long) (raw * 1000);
			return Instant.ofEpochMilli(millis).toString();
		}
		if (node.isString()) {
			try {
				return Instant.parse(node.asString()).toString();
			}
			catch (RuntimeException ignored) {
				return null;
			}
		}
		return null;
	}

	public static String stripHtml(String html) {
		if (html == null) {
			return "";
		}
		return html.replaceAll("(?is)<script[\\s\\S]*?</script>", " ")
			.replaceAll("(?is)<style[\\s\\S]*?</style>", " ")
			.replaceAll("(?i)<br\\s*/?>", "\n")
			.replaceAll("(?i)</(?:p|div|li|h[1-6]|tr|section|article|header|blockquote)>", "\n")
			.replaceAll("<[^>]+>", " ")
			.replace("&nbsp;", " ")
			.replace("&amp;", "&")
			.replace("&lt;", "<")
			.replace("&gt;", ">")
			.replace("&quot;", "\"")
			.replace("&#39;", "'")
			.replaceAll("[ \\t]+\\n", "\n")
			.replaceAll("\\n{3,}", "\n\n")
			.replaceAll("[ \\t]{2,}", " ")
			.trim();
	}

	public static void collectStrings(JsonNode node, List<String> out, int depth) {
		if (node == null || depth > 8) {
			return;
		}
		if (node.isString()) {
			String value = node.asString().trim();
			if (!value.isEmpty()) {
				out.add(value);
			}
			return;
		}
		if (node.isArray() || node.isObject()) {
			node.forEach(child -> collectStrings(child, out, depth + 1));
		}
	}

	public static JsonNode parseMaybeJson(String value) {
		String trimmed = value == null ? "" : value.trim();
		if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
			return null;
		}
		try {
			return MAPPER.readTree(trimmed);
		}
		catch (RuntimeException ex) {
			return null;
		}
	}

}
