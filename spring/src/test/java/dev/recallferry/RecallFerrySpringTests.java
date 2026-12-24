package dev.recallferry;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import dev.recallferry.ai.MemoryEnricher;
import dev.recallferry.cli.CliRunner;
import dev.recallferry.model.Models.ConvertResult;
import dev.recallferry.model.Models.SourceImport;
import dev.recallferry.pipeline.ConversionService;
import dev.recallferry.redact.Redactor;

@SpringBootTest
class RecallFerrySpringTests {

	@Autowired
	ConversionService conversionService;

	@Autowired
	MemoryEnricher enricher;

	@Autowired
	CliRunner cliRunner;

	private final Path fixtures = Path.of("..", "tests", "fixtures");

	@Test
	void contextStartsWithNoChatModel() {
		assertThat(enricher.modelAvailable()).isFalse();
	}

	@Test
	void redactsSecretsWithoutEchoingThem() {
		Redactor.Result result = Redactor
			.redact("Email alex.gardener@example.com phone 415-555-0100 key sk-test-SYNTHETICKEY0001 password: hunter2");
		assertThat(result.text()).doesNotContain("alex.gardener@example.com", "415-555-0100", "sk-test-SYNTHETICKEY0001",
				"hunter2");
		assertThat(result.text()).contains("[REDACTED_EMAIL]", "[REDACTED_PHONE]", "[REDACTED_SECRET]");
	}

	@Test
	void readsChatGptVisibleBranch() throws Exception {
		List<SourceImport> imports = conversionService.inspect(List.of(fixtures.resolve("chatgpt/conversations.json")));
		String texts = conversationText(imports.get(0));
		assertThat(imports.get(0).format()).isEqualTo("chatgpt-conversations");
		assertThat(texts).contains("raised beds");
		assertThat(texts).doesNotContain("abandoned branch");
	}

	@Test
	void readsClaudeContentBlocksAndGeminiTurns() throws Exception {
		List<SourceImport> claude = conversionService.inspect(List.of(fixtures.resolve("claude")));
		String claudeText = claude.stream()
			.filter(item -> item.format().equals("claude-conversations"))
			.findFirst()
			.orElseThrow()
			.conversations()
			.get(0)
			.messages()
			.stream()
			.map(message -> message.text())
			.reduce("", (left, right) -> left + "\n" + right);
		assertThat(claudeText).contains("Two minutes is a solid starting point");
		assertThat(claudeText).doesNotContain("older retry", "hidden reasoning");

		List<SourceImport> gemini = conversionService.inspect(List.of(fixtures.resolve("gemini/MyActivity.json")));
		assertThat(gemini.get(0).conversations()).hasSize(1);
		assertThat(gemini.get(0).conversations().get(0).messages()).hasSize(4);
		assertThat(gemini.get(0).conversations().get(0).messages().get(1).text()).contains("Pinch the top leaves");
	}

	@Test
	void readsGenericJsonMarkdownAndZip() throws Exception {
		List<SourceImport> generic = conversionService.inspect(List.of(fixtures.resolve("generic")));
		assertThat(generic).extracting(SourceImport::format).contains("generic-json", "markdown");

		Path zip = Files.createTempFile("recallferry-spring-", ".zip");
		try (ZipOutputStream out = new ZipOutputStream(Files.newOutputStream(zip))) {
			out.putNextEntry(new ZipEntry("notes.json"));
			out.write(Files.readAllBytes(fixtures.resolve("generic/notes.json")));
			out.closeEntry();
		}
		List<SourceImport> zipped = conversionService.inspect(List.of(zip));
		assertThat(zipped.get(0).conversations()).isNotEmpty();
		assertThat(conversationText(zipped.get(0))).contains("dark mode");
	}

	@Test
	void previewConversionRedactsAndDoesNotNeedAModel() throws Exception {
		ConvertResult result = conversionService.convert(
				List.of(fixtures.resolve("chatgpt"), fixtures.resolve("claude"), fixtures.resolve("gemini")),
				List.of("portable", "hermes"), true, false);
		String rendered = result.files().stream().map(file -> file.contents()).reduce("", String::concat);
		assertThat(rendered).doesNotContain("alex.gardener@example.com", "sk-test-SYNTHETICKEY0001", "415-555-0100");
		assertThat(result.redaction().total()).isGreaterThan(0);
		assertThat(result.files()).anyMatch(file -> file.relativePath().equals("portable/MEMORY.md"));
		assertThat(result.files()).anyMatch(file -> file.relativePath().equals("hermes/memories/USER.md"));
		assertThat(result.bundle().conversations()).isNotEmpty();
	}

	@Test
	void enrichWithoutAChatModelFailsClearly() {
		assertThatThrownBy(() -> conversionService.convert(List.of(fixtures.resolve("generic/note.md")),
				List.of("portable"), false, true))
			.isInstanceOf(IllegalStateException.class)
			.hasMessageContaining("no chat model is configured");
	}

	@Test
	void previewDoesNotWriteAndConvertWriteStaysInsideTheOutputDirectory() throws Exception {
		Path previewOut = Files.createTempDirectory("recallferry-spring-preview-").resolve("out");
		int previewCode = cliRunner.execute(new String[] { "preview", fixtures.resolve("generic/notes.json").toString(),
				"--out", previewOut.toString(), "--target", "portable" });
		assertThat(previewCode).isZero();
		assertThat(previewOut).doesNotExist();

		Path out = Files.createTempDirectory("recallferry-spring-write-");
		int writeCode = cliRunner.execute(new String[] { "convert", fixtures.resolve("chatgpt").toString(), "--target",
				"portable", "--write", "--out", out.toString(), "--no-transcripts" });
		assertThat(writeCode).isZero();
		assertThat(out.resolve("portable/MEMORY.md")).exists();
		String memory = Files.readString(out.resolve("portable/MEMORY.md"), StandardCharsets.UTF_8);
		assertThat(memory).doesNotContain("alex.gardener@example.com", "sk-test-SYNTHETICKEY0001");
		assertThat(out.resolve("redaction-report.md")).exists();
	}

	@Test
	void cliEnrichWithoutAModelExitsWithAnError() {
		int code = cliRunner.execute(
				new String[] { "convert", fixtures.resolve("generic/notes.json").toString(), "--enrich", "--target",
						"portable" });
		assertThat(code).isEqualTo(1);
	}

	private static String conversationText(SourceImport imported) {
		return imported.conversations()
			.get(0)
			.messages()
			.stream()
			.map(message -> message.text())
			.reduce("", (left, right) -> left + "\n" + right);
	}

}
