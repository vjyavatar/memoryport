package dev.recallferry.redact;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

import dev.recallferry.model.Models.RedactionHit;
import dev.recallferry.model.Models.RedactionReport;

public final class Redactor {

	private record Rule(String kind, Pattern pattern, String replacement) {
	}

	private static final List<Rule> RULES = List.of(
			new Rule("private-key",
					Pattern.compile("-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\\s\\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----"),
					"[REDACTED_SECRET]"),
			new Rule("api-key", Pattern.compile(
					"\\b(?:sk-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\\b"),
					"[REDACTED_SECRET]"),
			new Rule("bearer-token", Pattern.compile("\\bBearer\\s+[A-Za-z0-9._\\-+=/]{16,}", Pattern.CASE_INSENSITIVE),
					"Bearer [REDACTED_SECRET]"),
			new Rule("assigned-secret", Pattern.compile(
					"\\b(?:api[_-]?key|secret|token|password|passwd|pwd)\\b\\s*[:=]\\s*[\"']?[^\\s\"']{4,}",
					Pattern.CASE_INSENSITIVE), "[REDACTED_SECRET]"),
			new Rule("email", Pattern.compile("\\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}\\b", Pattern.CASE_INSENSITIVE),
					"[REDACTED_EMAIL]"),
			new Rule("phone",
					Pattern.compile("(?<!\\w)(?:\\+\\d{1,3}[\\s.-]?)?(?:\\(?\\d{3}\\)?[\\s.-]?)\\d{3}[\\s.-]?\\d{4}(?!\\w)"),
					"[REDACTED_PHONE]"));

	private Redactor() {
	}

	public record Result(String text, List<RedactionHit> hits) {
	}

	public static Result redact(String input) {
		String text = input == null ? "" : input;
		Map<String, Integer> counts = new LinkedHashMap<>();
		for (Rule rule : RULES) {
			var matcher = rule.pattern().matcher(text);
			StringBuffer buffer = new StringBuffer();
			int count = 0;
			while (matcher.find()) {
				count++;
				matcher.appendReplacement(buffer, MatcherQuote.quote(rule.replacement()));
			}
			matcher.appendTail(buffer);
			text = buffer.toString();
			if (count > 0) {
				counts.put(rule.kind(), count);
			}
		}
		List<RedactionHit> hits = counts.entrySet()
			.stream()
			.sorted(Map.Entry.comparingByKey())
			.map(entry -> new RedactionHit(entry.getKey(), entry.getValue()))
			.toList();
		return new Result(text, hits);
	}

	public static RedactionReport merge(List<List<RedactionHit>> groups) {
		Map<String, Integer> counts = new LinkedHashMap<>();
		for (List<RedactionHit> group : groups) {
			for (RedactionHit hit : group) {
				counts.merge(hit.kind(), hit.count(), Integer::sum);
			}
		}
		List<RedactionHit> hits = counts.entrySet()
			.stream()
			.sorted(Map.Entry.comparingByKey())
			.map(entry -> new RedactionHit(entry.getKey(), entry.getValue()))
			.toList();
		int total = hits.stream().mapToInt(RedactionHit::count).sum();
		return new RedactionReport(hits, total);
	}

	public static String reportMarkdown(RedactionReport report) {
		StringBuilder out = new StringBuilder();
		out.append("# Redaction report\n\n");
		out.append("RecallFerry redacts obvious secrets and personal identifiers before writing memory files.\n");
		out.append("This report lists counts only. The original values are not stored here.\n\n");
		out.append("Total redactions: ").append(report.total()).append("\n\n");
		if (report.hits().isEmpty()) {
			out.append("No secrets or obvious personal identifiers were found.\n");
		}
		else {
			out.append("| Kind | Count |\n| --- | ---: |\n");
			for (RedactionHit hit : report.hits()) {
				out.append("| ").append(hit.kind()).append(" | ").append(hit.count()).append(" |\n");
			}
		}
		out.append("\nReview the preview before writing files. Redaction is best-effort and can miss unusual secret formats.\n");
		return out.toString();
	}

	private static final class MatcherQuote {
		static String quote(String value) {
			return java.util.regex.Matcher.quoteReplacement(value);
		}
	}

}
