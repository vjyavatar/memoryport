package dev.recallferry.ai;

import java.util.ArrayList;
import java.util.List;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import dev.recallferry.model.Models.Conversation;
import dev.recallferry.model.Models.ExtractedMemories;
import dev.recallferry.model.Models.ExtractedMemory;
import dev.recallferry.model.Models.MemoryFact;
import dev.recallferry.model.Models.Message;
import dev.recallferry.redact.Redactor;

@Service
public class MemoryEnricher {

	private final ObjectProvider<ChatModel> chatModels;

	public MemoryEnricher(ObjectProvider<ChatModel> chatModels) {
		this.chatModels = chatModels;
	}

	public boolean modelAvailable() {
		return chatModels.getIfAvailable() != null;
	}

	public List<MemoryFact> enrich(List<Conversation> conversations) {
		ChatModel chatModel = chatModels.getIfAvailable();
		if (chatModel == null) {
			throw new IllegalStateException(
					"Spring AI enrichment is on, but no chat model is configured. Set spring.ai.model.chat to a provider such as ollama. See docs/spring.md.");
		}
		ChatClient chatClient = ChatClient.create(chatModel);
		List<MemoryFact> memories = new ArrayList<>();
		int limit = Math.min(conversations.size(), 12);
		for (int i = 0; i < limit; i++) {
			Conversation conversation = conversations.get(i);
			String transcript = transcript(conversation);
			if (transcript.isBlank()) {
				continue;
			}
			ExtractedMemories extracted = chatClient.prompt()
				.system("Extract durable user memory from a chat transcript. Return only lasting preferences, profile facts, and project facts. Do not invent details. Do not include secrets, emails, or phone numbers.")
				.user(transcript)
				.call()
				.entity(ExtractedMemories.class, spec -> spec.validateSchema());
			if (extracted == null || extracted.memories() == null) {
				continue;
			}
			for (ExtractedMemory memory : extracted.memories()) {
				if (memory == null || memory.text() == null || memory.text().isBlank()) {
					continue;
				}
				String kind = normalizeKind(memory.kind());
				String text = Redactor.redact(memory.text().trim()).text();
				memories.add(new MemoryFact(text, kind, "spring-ai", conversation.updatedAt()));
			}
		}
		return memories;
	}

	private static String transcript(Conversation conversation) {
		StringBuilder out = new StringBuilder();
		out.append("Title: ").append(Redactor.redact(conversation.title()).text()).append("\n");
		int chars = 0;
		for (Message message : conversation.messages()) {
			String line = message.role() + ": " + Redactor.redact(message.text()).text() + "\n";
			if (chars + line.length() > 6000) {
				break;
			}
			out.append(line);
			chars += line.length();
		}
		return out.toString();
	}

	private static String normalizeKind(String kind) {
		if (kind == null) {
			return "fact";
		}
		return switch (kind.toLowerCase()) {
			case "preference", "profile", "project", "instruction", "fact" -> kind.toLowerCase();
			default -> "fact";
		};
	}

}
