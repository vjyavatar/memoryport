package dev.recallferry.merge;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import dev.recallferry.json.JsonSupport;
import dev.recallferry.model.Models.Conversation;
import dev.recallferry.model.Models.MemoryFact;
import dev.recallferry.model.Models.MergedBundle;
import dev.recallferry.model.Models.Message;
import dev.recallferry.model.Models.SourceImport;

public final class Merger {

	private Merger() {
	}

	public static MergedBundle merge(List<SourceImport> imports) {
		List<Conversation> conversations = new ArrayList<>();
		List<MemoryFact> memories = new ArrayList<>();
		Set<String> seenConversations = new LinkedHashSet<>();
		Set<String> seenMemories = new LinkedHashSet<>();
		int duplicates = 0;
		List<String> warnings = new ArrayList<>();
		for (SourceImport item : imports) {
			warnings.addAll(item.warnings());
			for (Conversation conversation : item.conversations()) {
				String key = conversationKey(conversation);
				if (!seenConversations.add(key)) {
					duplicates++;
					continue;
				}
				conversations.add(conversation);
			}
			for (MemoryFact memory : item.memories()) {
				String key = JsonSupport.normalize(memory.text()).toLowerCase();
				if (key.isEmpty()) {
					continue;
				}
				if (!seenMemories.add(key)) {
					duplicates++;
					continue;
				}
				memories.add(memory);
			}
		}
		conversations.sort(Comparator.comparing(conversation -> conversation.createdAt() == null ? "" : conversation.createdAt()));
		return new MergedBundle(imports, conversations, memories, duplicates, warnings);
	}

	private static String conversationKey(Conversation conversation) {
		String firstUser = conversation.messages()
			.stream()
			.filter(message -> "user".equals(message.role()))
			.map(Message::text)
			.findFirst()
			.orElse("");
		return conversation.source() + "|" + conversation.id() + "|"
				+ JsonSupport.normalize(conversation.title()).toLowerCase() + "|"
				+ JsonSupport.normalize(firstUser).toLowerCase();
	}

}
