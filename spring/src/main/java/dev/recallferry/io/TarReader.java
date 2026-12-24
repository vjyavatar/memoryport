package dev.recallferry.io;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.GZIPInputStream;

public final class TarReader {

	private static final int MAX_ENTRIES = 20_000;
	private static final long MAX_TOTAL_BYTES = 250L * 1024 * 1024;
	private static final long MAX_FILE_BYTES = 100L * 1024 * 1024;

	private TarReader() {
	}

	public record Entry(String name, byte[] data) {
	}

	public static List<Entry> readTarGz(byte[] compressed) throws IOException {
		try (GZIPInputStream gzip = new GZIPInputStream(new ByteArrayInputStream(compressed));
				ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			gzip.transferTo(out);
			return readTar(out.toByteArray());
		}
	}

	public static List<Entry> readTar(byte[] buffer) throws IOException {
		List<Entry> entries = new ArrayList<>();
		int offset = 0;
		long total = 0;
		String pendingName = null;
		while (offset + 512 <= buffer.length) {
			boolean empty = true;
			for (int i = 0; i < 512; i++) {
				if (buffer[offset + i] != 0) {
					empty = false;
					break;
				}
			}
			if (empty) {
				break;
			}
			int size = readOctal(buffer, offset + 124, 12);
			char type = (char) (buffer[offset + 156] & 0xff);
			String prefix = readString(buffer, offset + 345, 155);
			String rawName = readString(buffer, offset, 100);
			String combined = prefix.isEmpty() ? rawName : prefix + "/" + rawName;
			offset += 512;
			int dataEnd = offset + size;
			if (dataEnd > buffer.length) {
				throw new IOException("Tar archive is truncated.");
			}
			byte[] data = new byte[size];
			System.arraycopy(buffer, offset, data, 0, size);
			offset += ((size + 511) / 512) * 512;
			if (type == 'x' || type == 'g' || type == 'L' || type == 'K') {
				if (type == 'L') {
					pendingName = new String(data, StandardCharsets.UTF_8).replace("\0", "").trim();
				}
				continue;
			}
			if (type != '0' && type != 0) {
				pendingName = null;
				continue;
			}
			String name = safeName(pendingName == null ? combined : pendingName);
			pendingName = null;
			if (name == null) {
				continue;
			}
			if (entries.size() >= MAX_ENTRIES) {
				throw new IOException("Tar archive has too many entries.");
			}
			if (data.length > MAX_FILE_BYTES) {
				throw new IOException("Tar entry is too large: " + name);
			}
			total += data.length;
			if (total > MAX_TOTAL_BYTES) {
				throw new IOException("Tar archive expands beyond the size limit.");
			}
			entries.add(new Entry(name, data));
		}
		return entries;
	}

	private static String readString(byte[] buffer, int start, int length) {
		int end = start;
		int limit = Math.min(buffer.length, start + length);
		while (end < limit && buffer[end] != 0) {
			end++;
		}
		return new String(buffer, start, end - start, StandardCharsets.UTF_8).trim();
	}

	private static int readOctal(byte[] buffer, int start, int length) throws IOException {
		String text = readString(buffer, start, length).replace("\0", "").trim();
		if (text.isEmpty()) {
			return 0;
		}
		try {
			int value = Integer.parseInt(text, 8);
			if (value < 0) {
				throw new IOException("Tar archive has an invalid size field.");
			}
			return value;
		}
		catch (NumberFormatException ex) {
			throw new IOException("Tar archive has an invalid size field.");
		}
	}

	private static String safeName(String name) {
		String normalized = name.replace('\\', '/');
		if (normalized.isBlank() || normalized.endsWith("/") || normalized.startsWith("/") || normalized.contains("\0")) {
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
