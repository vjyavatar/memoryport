package dev.recallferry;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

import dev.recallferry.model.Models.ConvertResult;
import dev.recallferry.pipeline.ConversionService;
import reactor.core.publisher.Flux;

@SpringBootTest
class RecallFerryEnrichmentTests {

	@Autowired
	ConversionService conversionService;

	@Autowired
	RecordingChatModel chatModel;

	private final Path fixtures = Path.of("..", "tests", "fixtures");

	@Test
	void configuredModelIsNotCalledUnlessEnrichmentIsRequested() throws Exception {
		chatModel.reset();
		ConvertResult result = conversionService.convert(List.of(fixtures.resolve("generic/notes.json")),
				List.of("portable"), false, false);
		assertThat(chatModel.calls()).isZero();
		assertThat(result.bundle().memories()).noneMatch(memory -> memory.source().equals("spring-ai"));
	}

	@Test
	void optionalEnrichmentUsesSpringAiStructuredOutputAndSendsRedactedText() throws Exception {
		chatModel.reset();
		ConvertResult result = conversionService.convert(List.of(fixtures.resolve("chatgpt/conversations.json")),
				List.of("portable"), false, true);
		assertThat(chatModel.calls()).isGreaterThan(0);
		assertThat(chatModel.prompts()).isNotEmpty();
		assertThat(String.join("\n", chatModel.prompts())).doesNotContain("alex.gardener@example.com",
				"sk-test-SYNTHETICKEY0001", "415-555-0100");
		assertThat(String.join("\n", chatModel.prompts())).contains("[REDACTED_EMAIL]");
		assertThat(result.bundle().conversations()).isNotEmpty();
		assertThat(result.bundle().memories()).anyMatch(memory -> memory.text().contains("Prefers concise answers")
				&& memory.source().equals("spring-ai"));
		assertThat(result.files()
			.stream()
			.filter(file -> file.relativePath().equals("portable/MEMORY.md"))
			.findFirst()
			.orElseThrow()
			.contents()).contains("Prefers concise answers");
	}

	@TestConfiguration
	static class FakeModelConfig {

		@Bean
		RecordingChatModel chatModel() {
			return new RecordingChatModel();
		}

	}

	static class RecordingChatModel implements ChatModel {

		private final AtomicInteger calls = new AtomicInteger();

		private final List<String> prompts = new ArrayList<>();

		@Override
		public ChatResponse call(Prompt prompt) {
			calls.incrementAndGet();
			prompts.add(prompt.getContents());
			String json = """
					{"memories":[{"text":"Prefers concise answers.","kind":"preference"}]}
					""";
			return new ChatResponse(List.of(new Generation(new AssistantMessage(json))));
		}

		@Override
		public Flux<ChatResponse> stream(Prompt prompt) {
			return Flux.just(call(prompt));
		}

		void reset() {
			calls.set(0);
			prompts.clear();
		}

		int calls() {
			return calls.get();
		}

		List<String> prompts() {
			return List.copyOf(prompts);
		}

	}

}
