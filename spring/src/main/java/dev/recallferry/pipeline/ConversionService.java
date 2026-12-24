package dev.recallferry.pipeline;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Service;

import dev.recallferry.ai.MemoryEnricher;
import dev.recallferry.io.ExportLoader;
import dev.recallferry.io.ExportLoader.LoadedFile;
import dev.recallferry.merge.Merger;
import dev.recallferry.model.Models.Conversation;
import dev.recallferry.model.Models.ConvertResult;
import dev.recallferry.model.Models.MemoryFact;
import dev.recallferry.model.Models.MergedBundle;
import dev.recallferry.model.Models.Message;
import dev.recallferry.model.Models.OutputFile;
import dev.recallferry.model.Models.RedactionHit;
import dev.recallferry.model.Models.SourceImport;
import dev.recallferry.parse.ExportParser;
import dev.recallferry.redact.Redactor;
import dev.recallferry.write.MemoryWriter;

@Service
public class ConversionService {

	private final MemoryEnricher enricher;

	public ConversionService(MemoryEnricher enricher) {
		this.enricher = enricher;
	}

	public List<SourceImport> inspect(List<Path> paths) throws IOException {
		List<SourceImport> imports = new ArrayList<>();
		for (Path path : paths) {
			imports.addAll(importPath(path));
		}
		return imports;
	}

	public ConvertResult convert(List<Path> paths, List<String> targets, boolean includeTranscripts, boolean enrich)
			throws IOException {
		List<SourceImport> imports = inspect(paths);
		if (enrich) {
			MergedBundle preview = Merger.merge(imports);
			List<MemoryFact> extracted = enricher.enrich(preview.conversations());
			imports = new ArrayList<>(imports);
			imports.add(new SourceImport("spring-ai", "spring-ai", "enrichment", "optional", List.of(), extracted,
					List.of("Spring AI enrichment ran against the configured chat model.")));
		}
		MergedBundle merged = Merger.merge(imports);
		Redacted redacted = redact(merged);
		MemoryWriter.WriteResult written = MemoryWriter.write(redacted.bundle(), targets, includeTranscripts);
		List<String> warnings = new ArrayList<>(redacted.bundle().warnings());
		warnings.addAll(written.warnings());
		List<OutputFile> files = new ArrayList<>(written.files());
		files.add(new OutputFile("redaction-report.md", Redactor.reportMarkdown(redacted.report())));
		return new ConvertResult(redacted.bundle(), redacted.report(), files, warnings);
	}

	public void write(Path outDir, List<OutputFile> files) throws IOException {
		Path base = outDir.toAbsolutePath().normalize();
		Files.createDirectories(base);
		for (OutputFile file : files) {
			Path target = base.resolve(file.relativePath()).normalize();
			if (!target.startsWith(base)) {
				throw new IOException("Refusing to write outside the output directory: " + file.relativePath());
			}
			Files.createDirectories(target.getParent());
			Files.writeString(target, file.contents(), StandardCharsets.UTF_8);
		}
	}

	private List<SourceImport> importPath(Path path) throws IOException {
		List<LoadedFile> files = ExportLoader.load(path);
		if (files.isEmpty()) {
			return List.of(new SourceImport(path.toString(), "unknown", "empty", "generic", List.of(), List.of(),
					List.of(path + ": no JSON or Markdown files were found.")));
		}
		List<SourceImport> imports = new ArrayList<>();
		for (LoadedFile file : files) {
			SourceImport imported = ExportParser.parseFile(path.toString(), file.path(), file.name(), file.text());
			if (imported != null) {
				imports.add(imported);
			}
		}
		return imports;
	}

	private record Redacted(MergedBundle bundle, dev.recallferry.model.Models.RedactionReport report) {
	}

	private Redacted redact(MergedBundle bundle) {
		List<List<RedactionHit>> hits = new ArrayList<>();
		List<Conversation> conversations = new ArrayList<>();
		for (Conversation conversation : bundle.conversations()) {
			List<Message> messages = new ArrayList<>();
			for (Message message : conversation.messages()) {
				Redactor.Result result = Redactor.redact(message.text());
				if (!result.hits().isEmpty()) {
					hits.add(result.hits());
				}
				messages.add(new Message(message.role(), result.text(), message.createdAt()));
			}
			Redactor.Result title = Redactor.redact(conversation.title());
			if (!title.hits().isEmpty()) {
				hits.add(title.hits());
			}
			conversations.add(new Conversation(conversation.id(), title.text(), conversation.source(),
					conversation.createdAt(), conversation.updatedAt(), messages));
		}
		List<MemoryFact> memories = new ArrayList<>();
		for (MemoryFact memory : bundle.memories()) {
			Redactor.Result result = Redactor.redact(memory.text());
			if (!result.hits().isEmpty()) {
				hits.add(result.hits());
			}
			memories.add(new MemoryFact(result.text(), memory.kind(), memory.source(), memory.createdAt()));
		}
		return new Redacted(new MergedBundle(bundle.imports(), conversations, memories, bundle.duplicatesRemoved(),
				bundle.warnings()), Redactor.merge(hits));
	}

}
