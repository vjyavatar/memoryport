package dev.memoryport;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import dev.memoryport.cli.CliRunner;
import dev.memoryport.mcp.MemoryPortMcpTools;
import dev.memoryport.model.Models.ConvertResult;
import dev.memoryport.model.Models.SourceImport;
import dev.memoryport.pipeline.ConversionService;
import dev.memoryport.write.MemoryWriter;

@SpringBootTest
class MemoryPortExpansionTests {

	@Autowired
	ConversionService conversionService;

	@Autowired
	CliRunner cliRunner;

	@Autowired
	MemoryPortMcpTools mcpTools;

	private final Path fixtures = Path.of("..", "tests", "fixtures");

	@Test
	void readsNewSources() throws Exception {
		assertThat(conversionService.inspect(List.of(fixtures.resolve("grok/prod-grok-backend.json"))).get(0).format())
			.isEqualTo("grok-backend");
		assertThat(conversionService.inspect(List.of(fixtures.resolve("copilot/copilot-activity-history.csv"))).get(0).format())
			.isEqualTo("copilot-csv");
		assertThat(conversionService.inspect(List.of(fixtures.resolve("perplexity"))).get(0).format())
			.isEqualTo("perplexity-conversations");
		assertThat(conversionService.inspect(List.of(fixtures.resolve("deepseek")))
			.stream()
			.anyMatch(item -> item.format().equals("deepseek-session"))).isTrue();
		assertThat(conversionService.inspect(List.of(fixtures.resolve("mistral/chat-synth-1.json"))).get(0).format())
			.isEqualTo("mistral-chat");
		assertThat(conversionService.inspect(List.of(fixtures.resolve("meta-ai/your_ai_conversations.html"))).get(0).format())
			.isEqualTo("meta-ai-html");
		SourceImport pi = conversionService.inspect(List.of(fixtures.resolve("pi/pi-user-history.json"))).get(0);
		assertThat(pi.format()).isEqualTo("pi-history");
		assertThat(pi.toString()).doesNotContain("pi.user@example.com");
		assertThat(conversionService.inspect(List.of(fixtures.resolve("character-ai/message.json"))).get(0).format())
			.isEqualTo("character-ai-messages");
		assertThat(conversionService.inspect(List.of(fixtures.resolve("cursor")))
			.stream()
			.anyMatch(item -> item.format().equals("rule-file"))).isTrue();
	}

	@Test
	void writesEveryTargetAndAllFlag() throws Exception {
		ConvertResult result = conversionService.convert(List.of(fixtures.resolve("chatgpt")), MemoryWriter.ALL_TARGETS,
				false, false);
		assertThat(result.files()).anyMatch(file -> file.relativePath().equals("cursor/.cursor/rules/imported-memory.mdc"));
		assertThat(result.files()).anyMatch(file -> file.relativePath().equals("gemini-cli/GEMINI.md"));
		assertThat(result.files()).anyMatch(file -> file.relativePath().equals("portable-json/memoryport.json"));
		assertThat(result.files()).anyMatch(file -> file.relativePath().equals("grok-build/AGENTS.md"));

		Path out = Files.createTempDirectory("memoryport-spring-all-");
		int code = cliRunner.execute(new String[] { "convert", fixtures.resolve("grok/prod-grok-backend.json").toString(),
				"--all", "--write", "--out", out.toString(), "--no-transcripts" });
		assertThat(code).isZero();
		assertThat(out.resolve("continue/.continue/rules/imported-memory.md")).exists();
		assertThat(out.resolve("aider/CONVENTIONS.md")).exists();
	}

	@Test
	void mcpToolsPreviewByDefaultAndWriteOnlyWhenAsked() throws Exception {
		assertThat(mcpTools.listFormats()).contains("grok", "cursor");
		assertThat(mcpTools.inspectExport(List.of(fixtures.resolve("grok/prod-grok-backend.json").toString())))
			.contains("grok-backend");

		Path out = Files.createTempDirectory("memoryport-spring-mcp-");
		String preview = mcpTools.convertMemory(List.of(fixtures.resolve("pi/pi-user-history.json").toString()),
				List.of("portable"), out.toString(), false, false);
		assertThat(preview).contains("\"wrote\":false");
		assertThat(out.resolve("portable/MEMORY.md")).doesNotExist();

		String written = mcpTools.convertMemory(List.of(fixtures.resolve("pi/pi-user-history.json").toString()),
				List.of("portable", "cursor"), out.toString(), true, false);
		assertThat(written).contains("\"wrote\":true");
		assertThat(out.resolve("portable/MEMORY.md")).exists();
		assertThat(Files.readString(out.resolve("portable/MEMORY.md"))).doesNotContain("pi.user@example.com");
		assertThat(mcpTools.inspectExport(List.of("https://example.com/export.json"))).contains("local files only");
	}

}
