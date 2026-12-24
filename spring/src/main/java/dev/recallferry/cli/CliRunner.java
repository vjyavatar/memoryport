package dev.recallferry.cli;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.ExitCodeGenerator;
import org.springframework.stereotype.Component;

import dev.recallferry.model.Models.ConvertResult;
import dev.recallferry.model.Models.OutputFile;
import dev.recallferry.model.Models.RedactionHit;
import dev.recallferry.model.Models.SourceImport;
import dev.recallferry.pipeline.ConversionService;
import dev.recallferry.write.MemoryWriter;

@Component
public class CliRunner implements ApplicationRunner, ExitCodeGenerator {

	private final ConversionService conversionService;
	private final boolean cliEnabled;
	private int exitCode;

	public CliRunner(ConversionService conversionService,
			@Value("${recallferry.cli.enabled:true}") boolean cliEnabled) {
		this.conversionService = conversionService;
		this.cliEnabled = cliEnabled;
	}

	@Override
	public void run(ApplicationArguments args) {
		if (!cliEnabled) {
			return;
		}
		exitCode = execute(args.getSourceArgs());
	}

	@Override
	public int getExitCode() {
		return exitCode;
	}

	public int execute(String[] rawArgs) {
		try {
			return executeCommand(rawArgs);
		}
		catch (Exception ex) {
			System.err.println("RecallFerry error: " + ex.getMessage());
			return 1;
		}
	}

	private int executeCommand(String[] rawArgs) throws Exception {
		List<String> args = new ArrayList<>(List.of(rawArgs));
		args.removeIf(arg -> arg.startsWith("--spring.") || arg.startsWith("--recallferry."));
		String command = "preview";
		if (!args.isEmpty() && args.get(0).equals("mcp")) {
			return 0;
		}
		if (!args.isEmpty() && !args.get(0).startsWith("-")
				&& List.of("inspect", "preview", "convert", "formats", "help").contains(args.get(0))) {
			command = args.remove(0);
		}
		Path out = Path.of("./recallferry-out");
		List<String> targets = new ArrayList<>(MemoryWriter.ALL_TARGETS);
		boolean write = false;
		boolean transcripts = true;
		boolean enrich = false;
		List<Path> paths = new ArrayList<>();
		for (int i = 0; i < args.size(); i++) {
			String arg = args.get(i);
			switch (arg) {
				case "-h", "--help" -> command = "help";
				case "-v", "--version" -> {
					System.out.println("0.3.0");
					return 0;
				}
				case "--write" -> write = true;
				case "--enrich" -> enrich = true;
				case "--all" -> targets = new ArrayList<>(MemoryWriter.ALL_TARGETS);
				case "--no-transcripts" -> transcripts = false;
				case "-o", "--out" -> out = Path.of(requireValue(args, ++i, "--out"));
				case "-t", "--target" -> targets = parseTargets(requireValue(args, ++i, "--target"));
				default -> {
					if (arg.startsWith("-")) {
						throw new IllegalArgumentException("Unknown option: " + arg);
					}
					paths.add(Path.of(arg));
				}
			}
		}
		if (command.equals("help") || (paths.isEmpty() && !command.equals("formats"))) {
			System.out.println(help());
			return command.equals("help") ? 0 : 1;
		}
		if (command.equals("formats")) {
			System.out.println(formats());
			return 0;
		}
		for (Path path : paths) {
			if (!Files.exists(path)) {
				System.err.println("Path not found: " + path);
				return 1;
			}
		}
		if (command.equals("inspect")) {
			printInspect(conversionService.inspect(paths));
			return 0;
		}
		if (command.equals("preview") && write) {
			System.err.println("preview never writes files. Use convert --write to save output.");
			return 1;
		}
		boolean shouldWrite = command.equals("convert") && write;
		ConvertResult result = conversionService.convert(paths, targets, transcripts, enrich);
		if (shouldWrite) {
			conversionService.write(out, result.files());
		}
		printPreview(result, shouldWrite, out);
		return 0;
	}

	private static String requireValue(List<String> args, int index, String option) {
		if (index >= args.size()) {
			throw new IllegalArgumentException(option + " requires a value");
		}
		return args.get(index);
	}

	private static List<String> parseTargets(String value) {
		List<String> targets = new ArrayList<>();
		for (String part : value.split(",")) {
			String target = part.trim();
			if (target.equals("all")) {
				return new ArrayList<>(MemoryWriter.ALL_TARGETS);
			}
			if (!MemoryWriter.ALL_TARGETS.contains(target)) {
				throw new IllegalArgumentException("Unknown target \"" + target + "\". Use formats to list targets.");
			}
			targets.add(target);
		}
		if (targets.isEmpty()) {
			throw new IllegalArgumentException("No targets selected.");
		}
		return targets;
	}

	private static void printInspect(List<SourceImport> imports) {
		System.out.println("RecallFerry Spring inspect");
		System.out.println();
		for (SourceImport item : imports) {
			System.out.println("- " + item.inputPath());
			System.out.println("  source: " + item.source());
			System.out.println("  format: " + item.format());
			System.out.println("  verification: " + item.verification());
			System.out.println("  conversations: " + item.conversations().size());
			System.out.println("  memories: " + item.memories().size());
			for (String warning : item.warnings()) {
				System.out.println("  warning: " + warning);
			}
		}
	}

	private static void printPreview(ConvertResult result, boolean wrote, Path out) {
		System.out.println(wrote ? "RecallFerry Spring convert" : "RecallFerry Spring preview (dry run — nothing written)");
		System.out.println();
		System.out.println("Sources");
		for (SourceImport item : result.bundle().imports()) {
			System.out.println("  " + item.inputPath() + ": " + item.source() + " / " + item.format() + " ["
					+ item.verification() + "] — " + item.conversations().size() + " conversations, "
					+ item.memories().size() + " memories");
		}
		System.out.println();
		System.out.println("Merged");
		System.out.println("  conversations: " + result.bundle().conversations().size());
		System.out.println("  memories: " + result.bundle().memories().size());
		System.out.println("  duplicates removed: " + result.bundle().duplicatesRemoved());
		System.out.println();
		System.out.println("Redactions");
		if (result.redaction().total() == 0) {
			System.out.println("  none");
		}
		else {
			for (RedactionHit hit : result.redaction().hits()) {
				System.out.println("  " + hit.kind() + ": " + hit.count());
			}
		}
		System.out.println();
		System.out.println(wrote ? "Wrote " + result.files().size() + " files to " + out.toAbsolutePath() : "Would write");
		for (OutputFile file : result.files()) {
			System.out.println("  " + file.relativePath());
		}
		if (!result.warnings().isEmpty()) {
			System.out.println();
			System.out.println("Warnings");
			for (String warning : result.warnings()) {
				System.out.println("  " + warning);
			}
		}
		if (!wrote) {
			System.out.println();
			System.out.println("Review the preview, then re-run with --write to save these files.");
		}
	}

	private static String help() {
		return """
				RecallFerry Spring 0.3.0
				Local Spring Boot CLI for AI memory migration. Spring AI enrichment is optional and off by default.

				Usage:
				  java -jar recallferry-spring.jar [command] [options] <paths...>
				  java -jar recallferry-spring.jar mcp

				Commands:
				  inspect    Detect export formats and summarize what RecallFerry can read
				  preview    Convert in memory and show the files that would be written (default)
				  convert    Same review as preview; add --write to save files
				  formats    List supported sources and targets
				  mcp        Start the local MCP server on stdio

				Options:
				  -o, --out <dir>         Output directory (default: ./recallferry-out)
				  -t, --target <list>     One or more targets, or all. Default: all
				      --all               Write every supported target
				      --write             Write files. Without this flag, nothing is saved
				      --enrich            Optional Spring AI step that turns conversations into memory entries
				      --no-transcripts    Skip conversation Markdown files
				  -h, --help              Show this help

				Privacy:
				  The default path makes no model calls. --enrich sends redacted conversation text to the configured Spring AI chat model.
				""";
	}

	private static String formats() {
		return """
				RecallFerry Spring formats

				Sources
				- chatgpt, claude, gemini, grok, copilot, perplexity, deepseek, mistral, meta-ai, pi, character-ai
				- cursor and other agent rule files
				- recallferry portable JSON, including older memoryport.json files
				- generic-json, markdown, csv, and html fallbacks

				Targets
				- portable, portable-json, claude-code, codex, openclaw, hermes
				- cursor, gemini-cli, github-copilot, windsurf, cline, roo, continue, aider, grok-build

				See docs/sources.md, docs/targets.md, docs/spring.md, and docs/mcp.md.
				""";
	}

}
