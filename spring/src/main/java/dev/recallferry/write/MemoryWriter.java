package dev.recallferry.write;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import dev.recallferry.model.Models.Conversation;
import dev.recallferry.model.Models.MemoryFact;
import dev.recallferry.model.Models.MergedBundle;
import dev.recallferry.model.Models.Message;
import dev.recallferry.model.Models.OutputFile;

public final class MemoryWriter {

	public static final List<String> ALL_TARGETS = List.of("portable", "portable-json", "claude-code", "codex", "openclaw",
			"hermes", "cursor", "gemini-cli", "github-copilot", "windsurf", "cline", "roo", "continue", "aider",
			"grok-build");

	private MemoryWriter() {
	}

	public record WriteResult(List<OutputFile> files, List<String> warnings) {
	}

	public static WriteResult write(MergedBundle bundle, List<String> targets, boolean includeTranscripts) {
		List<OutputFile> files = new ArrayList<>();
		List<String> warnings = new ArrayList<>();
		Set<String> selected = new LinkedHashSet<>(targets);
		if (selected.contains("portable")) {
			files.addAll(portable(bundle, includeTranscripts));
		}
		if (selected.contains("portable-json")) {
			files.add(portableJson(bundle));
		}
		if (selected.contains("claude-code")) {
			files.addAll(claudeCode(bundle));
		}
		if (selected.contains("codex")) {
			files.addAll(codex(bundle));
		}
		if (selected.contains("openclaw")) {
			files.addAll(openClaw(bundle));
		}
		if (selected.contains("hermes")) {
			WriteResult hermes = hermes(bundle);
			files.addAll(hermes.files());
			warnings.addAll(hermes.warnings());
		}
		if (selected.contains("cursor")) {
			files.addAll(cursor(bundle));
		}
		if (selected.contains("gemini-cli")) {
			files.add(new OutputFile("gemini-cli/GEMINI.md", "# GEMINI.md\n\n" + memoryBody(bundle)));
		}
		if (selected.contains("github-copilot")) {
			files.addAll(githubCopilot(bundle));
		}
		if (selected.contains("windsurf")) {
			WriteResult windsurf = windsurf(bundle);
			files.addAll(windsurf.files());
			warnings.addAll(windsurf.warnings());
		}
		if (selected.contains("cline")) {
			String body = memoryBody(bundle);
			files.add(new OutputFile("cline/.clinerules/imported-memory.md", "# Imported memory\n\n" + body));
			files.add(new OutputFile("cline/AGENTS.md", "# AGENTS.md\n\n" + body));
		}
		if (selected.contains("roo")) {
			String body = memoryBody(bundle);
			files.add(new OutputFile("roo/.roo/rules/imported-memory.md", "# Imported memory\n\n" + body));
			files.add(new OutputFile("roo/AGENTS.md", "# AGENTS.md\n\n" + body));
		}
		if (selected.contains("continue")) {
			files.add(new OutputFile("continue/.continue/rules/imported-memory.md",
					"---\nname: Imported assistant memory\nalwaysApply: true\n---\n\n" + memoryBody(bundle)));
		}
		if (selected.contains("aider")) {
			files.add(new OutputFile("aider/CONVENTIONS.md", "# Conventions\n\n" + memoryBody(bundle)));
			files.add(new OutputFile("aider/.aider.conf.yml", "read: CONVENTIONS.md\n"));
		}
		if (selected.contains("grok-build")) {
			files.addAll(grokBuild(bundle));
		}
		return new WriteResult(files, warnings);
	}

	private static String memoryBody(MergedBundle bundle) {
		return "Imported by RecallFerry from local AI exports. Review before use.\n\n## Preferences and instructions\n\n"
				+ bullets(preferenceTexts(bundle)).trim() + "\n\n## Facts and projects\n\n" + bullets(otherTexts(bundle)).trim()
				+ "\n";
	}

	private static OutputFile portableJson(MergedBundle bundle) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("format", "recallferry");
		payload.put("version", 1);
		payload.put("conversations", bundle.conversations());
		payload.put("memories", bundle.memories());
		try {
			String json = tools.jackson.databind.json.JsonMapper.builder().build().writeValueAsString(payload);
			return new OutputFile("portable-json/recallferry.json", json + "\n");
		}
		catch (RuntimeException ex) {
			throw new IllegalStateException("Could not write portable JSON: " + ex.getMessage(), ex);
		}
	}

	private static List<OutputFile> cursor(MergedBundle bundle) {
		String body = memoryBody(bundle);
		return List.of(
				new OutputFile("cursor/.cursor/rules/imported-memory.mdc",
						"---\ndescription: Imported assistant memory\nalwaysApply: true\n---\n\n" + body),
				new OutputFile("cursor/AGENTS.md", "# AGENTS.md\n\n" + body));
	}

	private static List<OutputFile> githubCopilot(MergedBundle bundle) {
		String body = memoryBody(bundle);
		return List.of(new OutputFile("github-copilot/.github/copilot-instructions.md", body),
				new OutputFile("github-copilot/AGENTS.md", "# AGENTS.md\n\n" + body),
				new OutputFile("github-copilot/.github/instructions/imported-memory.instructions.md",
						"---\napplyTo: \"**\"\n---\n\n" + body));
	}

	private static WriteResult windsurf(MergedBundle bundle) {
		String body = memoryBody(bundle);
		String rule = "---\ndescription: \"Imported assistant memory\"\ntrigger: always_on\n---\n\n" + body;
		List<String> warnings = new ArrayList<>();
		String clipped = clipPreservingLines(rule, 12000);
		if (clipped.length() < rule.length()) {
			warnings.add("Windsurf workspace rule was clipped to the 12,000-character limit published for .windsurf/rules files.");
		}
		String globalSource = "# Global rules\n\n" + body;
		String global = clipPreservingLines(globalSource, 6000);
		if (global.length() < globalSource.length()) {
			warnings.add("Windsurf global rules were clipped to the 6,000-character limit published for global_rules.md.");
		}
		return new WriteResult(List.of(
				new OutputFile("windsurf/.devin/rules/imported-memory.md", clipped.endsWith("\n") ? clipped : clipped + "\n"),
				new OutputFile("windsurf/.devin/global_rules.md", global.endsWith("\n") ? global : global + "\n"),
				new OutputFile("windsurf/.windsurf/rules/imported-memory.md",
						clipped.endsWith("\n") ? clipped : clipped + "\n"),
				new OutputFile("windsurf/.windsurf/global_rules.md", global.endsWith("\n") ? global : global + "\n"),
				new OutputFile("windsurf/AGENTS.md", "# AGENTS.md\n\n" + body)), warnings);
	}

	private static List<OutputFile> grokBuild(MergedBundle bundle) {
		String body = memoryBody(bundle);
		return List.of(new OutputFile("grok-build/AGENTS.md", "# AGENTS.md\n\n" + body),
				new OutputFile("grok-build/.grok/rules/imported-memory.md", "# Imported memory\n\n" + body),
				new OutputFile("grok-build/.cursor/rules/imported-memory.mdc",
						"---\ndescription: Imported assistant memory\nalwaysApply: true\n---\n\n" + body),
				new OutputFile("grok-build/memory/MEMORY.md", "# Memory\n\n" + body),
				new OutputFile("grok-build/memory-v2/topics/imported-memory.md", "# Imported memory\n\n" + body));
	}

	private static List<OutputFile> portable(MergedBundle bundle, boolean includeTranscripts) {
		List<String> prefs = preferenceTexts(bundle);
		List<String> facts = otherTexts(bundle);
		String memory = "# Memory\n\nPortable memory exported by RecallFerry. Review this file before loading it into an assistant.\n\n"
				+ "## Preferences and profile\n\n" + bullets(prefs) + "\n## Facts and projects\n\n" + bullets(facts)
				+ "\n## Conversations\n\n"
				+ bullets(bundle.conversations().stream().map(c -> c.title() + " (" + c.source() + ")").toList());
		String agents = "# AGENTS.md\n\nThis folder was generated by RecallFerry from local AI exports.\n\n"
				+ "## How to use this memory\n\n- Read MEMORY.md for durable facts and preferences.\n"
				+ "- Read files in conversations/ only when transcript detail is needed.\n"
				+ "- Treat [REDACTED_SECRET], [REDACTED_EMAIL], and [REDACTED_PHONE] as removed values.\n"
				+ "- Do not invent missing personal details.\n\n## Recovered working preferences\n\n" + bullets(prefs);
		List<OutputFile> files = new ArrayList<>();
		files.add(new OutputFile("portable/MEMORY.md", memory));
		files.add(new OutputFile("portable/AGENTS.md", agents));
		if (includeTranscripts) {
			files.addAll(transcripts(bundle, "portable/"));
		}
		return files;
	}

	private static List<OutputFile> claudeCode(MergedBundle bundle) {
		List<MemoryFact> selected = new ArrayList<>();
		selected.addAll(preferences(bundle));
		selected.addAll(others(bundle));
		if (selected.size() > 180) {
			selected = selected.subList(0, 180);
		}
		StringBuilder claude = new StringBuilder("# CLAUDE.md\n\nPersonal context imported by RecallFerry. Keep this file short and edit it after review.\n\n## Preferences\n\n");
		claude.append(bullets(preferenceTexts(bundle)));
		claude.append("\n## Project and background notes\n\n").append(bullets(otherTexts(bundle)));
		List<OutputFile> files = new ArrayList<>();
		files.add(new OutputFile("claude-code/CLAUDE.md", claude.toString()));
		StringBuilder index = new StringBuilder("# Memory index\n\n");
		int i = 1;
		for (MemoryFact memory : selected) {
			String file = memory.kind() + "-" + i + ".md";
			String type = memory.kind().equals("preference") || memory.kind().equals("profile") ? "user"
					: memory.kind().equals("project") ? "project" : "reference";
			files.add(new OutputFile("claude-code/memory/" + file,
					"---\nname: " + clip(memory.text(), 60) + "\ndescription: " + clip(memory.text(), 140) + "\ntype: "
							+ type + "\n---\n\n" + memory.text() + "\n"));
			index.append("- [").append(clip(memory.text(), 40)).append("](").append(file).append(") — ")
				.append(clip(memory.text(), 90)).append("\n");
			i++;
		}
		if (selected.isEmpty()) {
			index.append("- No imported memories.\n");
		}
		files.add(1, new OutputFile("claude-code/memory/MEMORY.md", index.toString()));
		return files;
	}

	private static List<OutputFile> codex(MergedBundle bundle) {
		List<String> prefs = preferenceTexts(bundle);
		List<String> facts = otherTexts(bundle);
		String agents = "# AGENTS.md\n\nGuidance imported by RecallFerry from local AI exports. Review before use.\n\n## Working agreements\n\n"
				+ bullets(prefs);
		String memory = "# Task Group: imported assistant memory\n"
				+ "scope: durable preferences and facts imported from ChatGPT, Claude, Gemini, or generic notes\n"
				+ "applies_to: cwd=imported-memory; reuse_rule=review before applying outside the original context\n\n"
				+ "## Task 1: load imported user memory\n\n### rollout_summary_files\n\n"
				+ "- rollout_summaries/recallferry-import.md (cwd=imported-memory, rollout_path=recallferry, updated_at=imported, thread_id=recallferry,)\n\n"
				+ "### keywords\n\n- recallferry, imported memory, user preferences, chatgpt, claude, gemini\n\n"
				+ "## User preferences\n\n" + bullets(prefs) + "\n## Reusable knowledge\n\n" + bullets(facts)
				+ "\n## Failures and how to do differently\n\n"
				+ "- Imported chat history can omit tool output, images, and abandoned branches. Ask before assuming a missing detail.\n";
		String summary = "v1\n\n## User Profile\n\n" + bullets(prefs.stream().limit(12).toList()) + "\n## User preferences\n\n"
				+ bullets(prefs.stream().limit(20).toList())
				+ "\n## General Tips\n\n- Prefer the imported preferences in this file over guessing.\n"
				+ "- Detailed imported notes live in MEMORY.md.\n\n## What's in Memory\n\n"
				+ "- imported assistant memory: preferences and facts converted by RecallFerry\n";
		return List.of(new OutputFile("codex/AGENTS.md", agents), new OutputFile("codex/memories/MEMORY.md", memory),
				new OutputFile("codex/memories/memory_summary.md", summary));
	}

	private static List<OutputFile> openClaw(MergedBundle bundle) {
		String user = clip("# USER.md\n\nStable preferences imported by RecallFerry.\n\n" + bullets(preferenceTexts(bundle)),
				4000);
		String memory = "# MEMORY.md\n\nCurated long-term facts imported by RecallFerry. Keep this file short.\n\n"
				+ bullets(otherTexts(bundle).stream().limit(40).toList());
		String agents = "# AGENTS.md\n\nOperating notes imported by RecallFerry.\n\n"
				+ "- Read USER.md for preferences and MEMORY.md for durable facts.\n"
				+ "- Daily import notes live under memory/.\n";
		List<OutputFile> files = new ArrayList<>();
		files.add(new OutputFile("openclaw/AGENTS.md", agents));
		files.add(new OutputFile("openclaw/USER.md", user.endsWith("\n") ? user : user + "\n"));
		files.add(new OutputFile("openclaw/MEMORY.md", memory));
		Map<String, List<String>> byDay = new LinkedHashMap<>();
		for (Conversation conversation : bundle.conversations()) {
			String stamp = conversation.updatedAt() != null ? conversation.updatedAt()
					: conversation.createdAt() != null ? conversation.createdAt() : "undated";
			String day = stamp.length() >= 10 ? stamp.substring(0, 10) : "undated";
			if (!day.matches("\\d{4}-\\d{2}-\\d{2}")) {
				day = "undated";
			}
			byDay.computeIfAbsent(day, key -> new ArrayList<>())
				.add(conversation.title() + " (" + conversation.source() + ", " + conversation.messages().size()
						+ " messages)");
		}
		for (Map.Entry<String, List<String>> entry : byDay.entrySet()) {
			files.add(new OutputFile("openclaw/memory/" + entry.getKey() + ".md",
					"# " + entry.getKey() + "\n\nImported conversation summaries.\n\n" + bullets(entry.getValue())));
		}
		return files;
	}

	private static WriteResult hermes(MergedBundle bundle) {
		Pack user = pack(preferenceTexts(bundle), 1375);
		List<String> memoryEntries = otherTexts(bundle).isEmpty() ? preferenceTexts(bundle) : otherTexts(bundle);
		Pack memory = pack(memoryEntries, 2200);
		List<String> warnings = new ArrayList<>();
		if (user.omitted() > 0) {
			warnings.add("Hermes USER.md omitted " + user.omitted()
					+ " entries to stay within the 1,375-character default limit.");
		}
		if (memory.omitted() > 0) {
			warnings.add("Hermes MEMORY.md omitted " + memory.omitted()
					+ " entries to stay within the 2,200-character default limit.");
		}
		return new WriteResult(List.of(new OutputFile("hermes/memories/USER.md", user.text()),
				new OutputFile("hermes/memories/MEMORY.md", memory.text())), warnings);
	}

	private record Pack(String text, int omitted) {
	}

	private static Pack pack(List<String> entries, int limit) {
		List<String> kept = new ArrayList<>();
		int omitted = 0;
		for (String entry : entries) {
			String cleaned = entry.replace("\n§\n", "\n");
			List<String> next = new ArrayList<>(kept);
			next.add(cleaned);
			if (String.join("\n§\n", next).length() > limit) {
				omitted++;
				continue;
			}
			kept.add(cleaned);
		}
		return new Pack(kept.isEmpty() ? "" : String.join("\n§\n", kept) + "\n", omitted);
	}

	private static List<OutputFile> transcripts(MergedBundle bundle, String prefix) {
		List<OutputFile> files = new ArrayList<>();
		Set<String> used = new LinkedHashSet<>();
		int index = 1;
		for (Conversation conversation : bundle.conversations()) {
			String slug = unique(slug(conversation.title(), "conversation-" + index), used);
			StringBuilder body = new StringBuilder("# ").append(conversation.title()).append("\n\n- Source: ")
				.append(conversation.source())
				.append("\n- Conversation id: ")
				.append(conversation.id())
				.append("\n");
			if (conversation.createdAt() != null) {
				body.append("- Created: ").append(conversation.createdAt()).append("\n");
			}
			body.append("\n");
			for (Message message : conversation.messages()) {
				body.append("## ").append(message.role()).append("\n\n").append(message.text()).append("\n\n");
			}
			files.add(new OutputFile(prefix + "conversations/" + slug + ".md", body.toString()));
			index++;
		}
		return files;
	}

	private static List<MemoryFact> preferences(MergedBundle bundle) {
		return bundle.memories()
			.stream()
			.filter(memory -> memory.kind().equals("preference") || memory.kind().equals("profile")
					|| memory.kind().equals("instruction"))
			.toList();
	}

	private static List<MemoryFact> others(MergedBundle bundle) {
		return bundle.memories()
			.stream()
			.filter(memory -> memory.kind().equals("fact") || memory.kind().equals("project"))
			.toList();
	}

	private static List<String> preferenceTexts(MergedBundle bundle) {
		return preferences(bundle).stream().map(MemoryFact::text).toList();
	}

	private static List<String> otherTexts(MergedBundle bundle) {
		return others(bundle).stream().map(MemoryFact::text).toList();
	}

	private static String bullets(List<String> items) {
		if (items.isEmpty()) {
			return "- None recovered.\n";
		}
		StringBuilder out = new StringBuilder();
		for (String item : items) {
			out.append("- ").append(item).append("\n");
		}
		return out.toString();
	}

	private static String clip(String value, int max) {
		String flat = value.replace('\n', ' ');
		if (flat.length() <= max) {
			return flat;
		}
		return flat.substring(0, Math.max(0, max - 1)).trim() + "…";
	}

	private static String clipPreservingLines(String value, int max) {
		if (value.length() <= max) {
			return value;
		}
		return value.substring(0, Math.max(0, max - 1)).trim() + "…";
	}

	private static String slug(String value, String fallback) {
		String slug = value.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
		if (slug.length() > 60) {
			slug = slug.substring(0, 60);
		}
		return slug.isBlank() ? fallback : slug;
	}

	private static String unique(String base, Set<String> used) {
		if (used.add(base)) {
			return base;
		}
		int i = 2;
		while (!used.add(base + "-" + i)) {
			i++;
		}
		return base + "-" + i;
	}

}
