package dev.recallferry.io;

import java.util.ArrayList;
import java.util.List;

public final class CsvParser {

	private CsvParser() {
	}

	public static List<List<String>> parse(String text) {
		String input = text.startsWith("\uFEFF") ? text.substring(1) : text;
		List<List<String>> rows = new ArrayList<>();
		List<String> row = new ArrayList<>();
		StringBuilder field = new StringBuilder();
		boolean quoted = false;
		for (int i = 0; i < input.length(); i++) {
			char ch = input.charAt(i);
			if (quoted) {
				if (ch == '"') {
					if (i + 1 < input.length() && input.charAt(i + 1) == '"') {
						field.append('"');
						i++;
					}
					else {
						quoted = false;
					}
				}
				else {
					field.append(ch);
				}
				continue;
			}
			if (ch == '"') {
				quoted = true;
			}
			else if (ch == ',') {
				row.add(field.toString());
				field.setLength(0);
			}
			else if (ch == '\n') {
				row.add(field.toString());
				rows.add(row);
				row = new ArrayList<>();
				field.setLength(0);
			}
			else if (ch != '\r') {
				field.append(ch);
			}
		}
		if (!field.isEmpty() || !row.isEmpty()) {
			row.add(field.toString());
			rows.add(row);
		}
		return rows.stream().filter(item -> item.stream().anyMatch(cell -> !cell.trim().isEmpty())).toList();
	}

	public static List<String> header(String text) {
		List<List<String>> rows = parse(text);
		if (rows.isEmpty()) {
			return List.of();
		}
		return rows.get(0).stream().map(String::trim).toList();
	}

}
