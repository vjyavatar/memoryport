package dev.recallferry.io;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public final class ExportLoader {

	private static final long MAX_FILE_BYTES = 100L * 1024 * 1024;
	private static final long MAX_TOTAL_BYTES = 250L * 1024 * 1024;

	private ExportLoader() {
	}

	public record LoadedFile(String path, String name, String text) {
	}

	public static List<LoadedFile> load(Path input) throws IOException {
		if (!Files.exists(input)) {
			throw new IOException("Path not found: " + input);
		}
		if (Files.isDirectory(input)) {
			return loadDirectory(input);
		}
		String lower = input.getFileName().toString().toLowerCase(Locale.ROOT);
		if (lower.endsWith(".zip")) {
			return loadZip(input);
		}
		if (lower.endsWith(".tgz") || lower.endsWith(".tar.gz")) {
			return loadTarGz(input);
		}
		if (!isTextName(lower)) {
			throw new IOException(
					"Unsupported file type: " + input + ". Use a ZIP, .tgz, folder, JSON, CSV, HTML, Markdown, or rule file.");
		}
		return List.of(new LoadedFile(input.getFileName().toString(), input.getFileName().toString(),
				Files.readString(input, StandardCharsets.UTF_8)));
	}

	private static List<LoadedFile> loadDirectory(Path root) throws IOException {
		List<LoadedFile> files = new ArrayList<>();
		Files.walkFileTree(root, new SimpleFileVisitor<>() {
			@Override
			public FileVisitResult preVisitDirectory(Path dir, BasicFileAttributes attrs) {
				String name = dir.getFileName() == null ? "" : dir.getFileName().toString();
				if (name.equals("node_modules") || name.equals(".git") || name.equals("target")) {
					return FileVisitResult.SKIP_SUBTREE;
				}
				return FileVisitResult.CONTINUE;
			}

			@Override
			public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
				if (!isTextName(file.getFileName().toString())) {
					return FileVisitResult.CONTINUE;
				}
				if (attrs.size() > MAX_FILE_BYTES) {
					throw new IOException("File is too large: " + file);
				}
				files.add(new LoadedFile(root.relativize(file).toString(), file.getFileName().toString(),
						Files.readString(file, StandardCharsets.UTF_8)));
				return FileVisitResult.CONTINUE;
			}
		});
		return files;
	}

	private static List<LoadedFile> loadZip(Path zip) throws IOException {
		List<LoadedFile> files = new ArrayList<>();
		long total = 0;
		try (InputStream in = Files.newInputStream(zip); ZipInputStream zipIn = new ZipInputStream(in)) {
			ZipEntry entry;
			while ((entry = zipIn.getNextEntry()) != null) {
				String name = safeName(entry.getName());
				if (name == null || entry.isDirectory() || !isTextName(name)) {
					continue;
				}
				byte[] data = zipIn.readAllBytes();
				if (data.length > MAX_FILE_BYTES) {
					throw new IOException("ZIP entry is too large: " + name);
				}
				total += data.length;
				if (total > MAX_TOTAL_BYTES) {
					throw new IOException("ZIP archive expands beyond the size limit.");
				}
				files.add(new LoadedFile(name, Path.of(name).getFileName().toString(),
						new String(data, StandardCharsets.UTF_8)));
			}
		}
		return files;
	}

	private static List<LoadedFile> loadTarGz(Path archive) throws IOException {
		List<LoadedFile> files = new ArrayList<>();
		for (TarReader.Entry entry : TarReader.readTarGz(Files.readAllBytes(archive))) {
			if (!isTextName(entry.name())) {
				continue;
			}
			files.add(new LoadedFile(entry.name(), Path.of(entry.name()).getFileName().toString(),
					new String(entry.data(), StandardCharsets.UTF_8)));
		}
		return files;
	}

	private static boolean isTextName(String name) {
		String lower = name.toLowerCase(Locale.ROOT);
		String file = Path.of(lower).getFileName().toString();
		return lower.endsWith(".json") || lower.endsWith(".md") || lower.endsWith(".markdown") || lower.endsWith(".txt")
				|| lower.endsWith(".csv") || lower.endsWith(".html") || lower.endsWith(".htm") || lower.endsWith(".mdc")
				|| file.equals(".roorules") || file.equals(".windsurfrules") || file.equals(".cursorrules");
	}

	private static String safeName(String name) {
		String normalized = name.replace('\\', '/');
		if (normalized.isBlank() || normalized.startsWith("/") || normalized.contains("\0")) {
			return null;
		}
		for (String part : normalized.split("/")) {
			if (part.equals("..") || part.isEmpty()) {
				return null;
			}
		}
		return normalized;
	}

}
