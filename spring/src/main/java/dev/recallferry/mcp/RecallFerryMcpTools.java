package dev.recallferry.mcp;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Service;

import dev.recallferry.model.Models.ConvertResult;
import dev.recallferry.model.Models.SourceImport;
import dev.recallferry.pipeline.ConversionService;
import dev.recallferry.write.MemoryWriter;
import tools.jackson.databind.json.JsonMapper;

@Service
public class RecallFerryMcpTools {

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	private final ConversionService conversionService;

	public RecallFerryMcpTools(ConversionService conversionService) {
		this.conversionService = conversionService;
	}

	@McpTool(name = "list_formats",
			description = "List the AI export sources and memory-file targets RecallFerry can convert. This tool reads no user files.",
			annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, idempotentHint = true))
	public String listFormats() {
		return json(Map.of("sources", MemoryWriterSources.SOURCES, "targets", MemoryWriter.ALL_TARGETS));
	}

	@McpTool(name = "inspect_export", description = "Detect the format of local export files and count conversations and memories. Writes nothing.",
			annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, idempotentHint = true))
	public String inspectExport(
			@McpToolParam(description = "Local ZIP, tgz, folder, JSON, CSV, HTML, Markdown, or rule file paths",
					required = true) List<String> paths) {
		try {
			List<Map<String, Object>> imports = new ArrayList<>();
			for (SourceImport item : conversionService.inspect(localPaths(paths))) {
				Map<String, Object> row = new LinkedHashMap<>();
				row.put("inputPath", item.inputPath());
				row.put("source", item.source());
				row.put("format", item.format());
				row.put("verification", item.verification());
				row.put("conversations", item.conversations().size());
				row.put("memories", item.memories().size());
				row.put("warnings", item.warnings());
				imports.add(row);
			}
			return json(Map.of("imports", imports));
		}
		catch (Exception ex) {
			return error(ex);
		}
	}

	@McpTool(name = "preview_conversion",
			description = "Convert local exports in memory, redact secrets, and list the files that would be written. Writes nothing.",
			annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, idempotentHint = true))
	public String previewConversion(
			@McpToolParam(description = "Local export paths", required = true) List<String> paths,
			@McpToolParam(description = "Target ids, or omit for every target", required = false) List<String> targets,
			@McpToolParam(description = "Include portable conversation Markdown. Default true.",
					required = false) Boolean includeTranscripts) {
		try {
			return json(summary(localPaths(paths), selectedTargets(targets), includeTranscripts == null || includeTranscripts,
					false, null));
		}
		catch (Exception ex) {
			return error(ex);
		}
	}

	@McpTool(name = "convert_memory",
			description = "Convert local exports to memory files. Preview is the default. Files are written only when write is true.",
			annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false))
	public String convertMemory(@McpToolParam(description = "Local export paths", required = true) List<String> paths,
			@McpToolParam(description = "Target ids, or omit for every target", required = false) List<String> targets,
			@McpToolParam(description = "Output directory. Used only when write is true.", required = false) String out,
			@McpToolParam(description = "Set true to save files. Any other value leaves the disk unchanged.",
					required = false) Boolean write,
			@McpToolParam(description = "Include portable conversation Markdown. Default true.",
					required = false) Boolean includeTranscripts) {
		try {
			boolean shouldWrite = Boolean.TRUE.equals(write);
			return json(summary(localPaths(paths), selectedTargets(targets), includeTranscripts == null || includeTranscripts,
					shouldWrite, out));
		}
		catch (Exception ex) {
			return error(ex);
		}
	}

	private Map<String, Object> summary(List<Path> paths, List<String> targets, boolean transcripts, boolean write,
			String out) throws Exception {
		ConvertResult result = conversionService.convert(paths, targets, transcripts, false);
		Path output = Path.of(out == null || out.isBlank() ? "./recallferry-out" : out).toAbsolutePath().normalize();
		if (write) {
			conversionService.write(output, result.files());
		}
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("wrote", write);
		body.put("out", write ? output.toString() : null);
		body.put("conversations", result.bundle().conversations().size());
		body.put("memories", result.bundle().memories().size());
		body.put("duplicatesRemoved", result.bundle().duplicatesRemoved());
		body.put("redaction", result.redaction());
		body.put("files", result.files().stream().map(file -> file.relativePath()).toList());
		body.put("warnings", result.warnings());
		return body;
	}

	private static List<Path> localPaths(List<String> paths) {
		if (paths == null || paths.isEmpty()) {
			throw new IllegalArgumentException("Provide at least one local export path.");
		}
		List<Path> resolved = new ArrayList<>();
		for (String path : paths) {
			if (path != null && path.matches("(?i)^[a-z][a-z0-9+.-]*://.*")) {
				throw new IllegalArgumentException("RecallFerry reads local files only. Pass a file or folder path, not a URL.");
			}
			Path resolvedPath = Path.of(path).toAbsolutePath().normalize();
			if (!Files.exists(resolvedPath)) {
				throw new IllegalArgumentException("Path not found: " + resolvedPath);
			}
			resolved.add(resolvedPath);
		}
		return resolved;
	}

	private static List<String> selectedTargets(List<String> targets) {
		if (targets == null || targets.isEmpty() || targets.contains("all")) {
			return new ArrayList<>(MemoryWriter.ALL_TARGETS);
		}
		List<String> selected = new ArrayList<>();
		for (String target : targets) {
			if (!MemoryWriter.ALL_TARGETS.contains(target)) {
				throw new IllegalArgumentException("Unknown target \"" + target + "\". Use list_formats to see targets.");
			}
			selected.add(target);
		}
		return selected;
	}

	private static String json(Object value) {
		return MAPPER.writeValueAsString(value);
	}

	private static String error(Exception ex) {
		return json(Map.of("error", ex.getMessage() == null ? ex.toString() : ex.getMessage()));
	}

	static final class MemoryWriterSources {
		static final List<String> SOURCES = List.of("chatgpt", "claude", "gemini", "grok", "copilot", "perplexity",
				"deepseek", "mistral", "meta-ai", "pi", "character-ai", "cursor", "rules", "recallferry", "generic-json",
				"markdown");
	}

}
