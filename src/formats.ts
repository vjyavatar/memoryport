export const FORMAT_CATALOG = {
  sources: [
    {
      id: "chatgpt",
      name: "ChatGPT data export",
      verification: "observed-export",
      accepts: ["ZIP", "extracted folder", "conversations.json", "conversations-N.json"],
      notes:
        "OpenAI documents that an export ZIP contains conversations in JSON, but does not publish the conversations.json schema. MemoryPort reads the widely observed mapping/current_node layout and partitioned conversations-N.json files. Optional memory.json or memories.json is read only when the file is present and matches an observed content/enabled shape; that memory file is not documented by OpenAI.",
    },
    {
      id: "claude",
      name: "Claude data export",
      verification: "observed-export",
      accepts: ["ZIP", "extracted folder", "conversations.json", "memories.json", "projects.json"],
      notes:
        "Anthropic documents the export download and that it includes conversation and user data. The JSON field layout is observed from public descriptions of real exports: chat_messages, sender human/assistant, and memories.json with conversations_memory and project_memories. A manifest.json that only lists download links is detected; MemoryPort does not fetch those links.",
    },
    {
      id: "gemini",
      name: "Gemini Apps Google Takeout",
      verification: "observed-export",
      accepts: ["ZIP", "extracted Takeout folder", "MyActivity.json", "My Activity.json"],
      notes:
        "Google documents Takeout export of Gemini Apps activity. The JSON record layout is observed: header/products, title, time, safeHtmlItem, details, and userInteractions. Folder names can follow the account language, so MemoryPort detects Gemini records by content. Takeout does not include a separate Gemini memory file.",
    },
    {
      id: "generic-json",
      name: "Generic JSON",
      verification: "generic",
      accepts: ["JSON with conversations[].messages[]", "JSON message arrays", "JSON memory lists"],
      notes: "Fallback importer for files that are not a recognized ChatGPT, Claude, or Gemini export.",
    },
    {
      id: "markdown",
      name: "Generic Markdown",
      verification: "generic",
      accepts: [".md", ".markdown", ".txt"],
      notes: "Fallback importer. Each Markdown or text file is treated as one memory note.",
    },
  ],
  targets: [
    {
      id: "portable",
      name: "Portable MEMORY.md and AGENTS.md",
      verification: "memoryport-format",
      files: ["MEMORY.md", "AGENTS.md", "redaction-report.md", "conversations/*.md"],
      notes: "MemoryPort's own portable layout for review and for assistants that can read Markdown memory files.",
    },
    {
      id: "claude-code",
      name: "Claude Code",
      verification: "official-docs",
      files: ["CLAUDE.md", "memory/MEMORY.md", "memory/*.md"],
      notes:
        "Official Claude Code docs describe CLAUDE.md instructions and an auto-memory directory with a MEMORY.md index plus topic files whose frontmatter includes type user, feedback, project, or reference. Official docs say the index has one line per memory and a 200-line / 25KB load limit. They do not publish a character-level grammar for each index line; MemoryPort writes one Markdown link line per topic file.",
    },
    {
      id: "codex",
      name: "OpenAI Codex",
      verification: "official-docs",
      files: ["AGENTS.md", "memories/MEMORY.md", "memories/memory_summary.md"],
      notes:
        "Official Codex docs describe AGENTS.md discovery, including ~/.codex/AGENTS.md. Codex local memories live under the Codex home memories directory and official docs say those files are generated state. The MEMORY.md and memory_summary.md shapes follow the public openai/codex memory consolidation template, including a memory_summary.md first line of v1.",
    },
    {
      id: "openclaw",
      name: "OpenClaw",
      verification: "official-docs",
      files: ["AGENTS.md", "USER.md", "MEMORY.md", "memory/YYYY-MM-DD.md"],
      notes:
        "Official OpenClaw docs describe workspace files AGENTS.md, USER.md, MEMORY.md, and daily notes at memory/YYYY-MM-DD.md. USER.md has a 4,000-character budget in those docs.",
    },
    {
      id: "hermes",
      name: "Hermes Agent",
      verification: "official-docs",
      files: ["memories/MEMORY.md", "memories/USER.md"],
      notes:
        "Official Hermes docs and NousResearch/hermes-agent source describe MEMORY.md and USER.md under the Hermes memories directory. Entries are separated by a line containing only §. Default limits are 2,200 characters for MEMORY.md and 1,375 for USER.md.",
    },
  ],
} as const;

export function formatCatalogText(): string {
  const lines = ["MemoryPort formats", "", "Sources"];
  for (const source of FORMAT_CATALOG.sources) {
    lines.push(`- ${source.id}: ${source.name} [${source.verification}]`);
    lines.push(`  Accepts: ${source.accepts.join(", ")}`);
    lines.push(`  ${source.notes}`);
  }
  lines.push("", "Targets");
  for (const target of FORMAT_CATALOG.targets) {
    lines.push(`- ${target.id}: ${target.name} [${target.verification}]`);
    lines.push(`  Writes: ${target.files.join(", ")}`);
    lines.push(`  ${target.notes}`);
  }
  lines.push("");
  return lines.join("\n");
}
