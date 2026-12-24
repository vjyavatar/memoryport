package dev.recallferry.model;

import java.util.ArrayList;
import java.util.List;

public final class Models {

	private Models() {
	}

	public record Message(String role, String text, String createdAt) {
	}

	public record Conversation(String id, String title, String source, String createdAt, String updatedAt,
			List<Message> messages) {
	}

	public record MemoryFact(String text, String kind, String source, String createdAt) {
	}

	public record SourceImport(String inputPath, String source, String format, String verification,
			List<Conversation> conversations, List<MemoryFact> memories, List<String> warnings) {
	}

	public record RedactionHit(String kind, int count) {
	}

	public record RedactionReport(List<RedactionHit> hits, int total) {
	}

	public record MergedBundle(List<SourceImport> imports, List<Conversation> conversations, List<MemoryFact> memories,
			int duplicatesRemoved, List<String> warnings) {
	}

	public record OutputFile(String relativePath, String contents) {
	}

	public record ConvertResult(MergedBundle bundle, RedactionReport redaction, List<OutputFile> files,
			List<String> warnings) {
	}

	public record ExtractedMemory(String text, String kind) {
	}

	public record ExtractedMemories(List<ExtractedMemory> memories) {
	}

	public static List<String> warnings(String... values) {
		List<String> list = new ArrayList<>();
		for (String value : values) {
			if (value != null && !value.isBlank()) {
				list.add(value);
			}
		}
		return list;
	}

}
