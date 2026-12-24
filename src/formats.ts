export const FORMAT_CATALOG = {
  sources: [
    {
      id: "chatgpt",
      name: "ChatGPT data export",
      verification: "observed-export",
      accepts: ["ZIP", "extracted folder", "conversations.json", "conversations-N.json"],
      notes:
        "OpenAI documents that an export ZIP contains conversations in JSON, but does not publish the conversations.json schema. RecallFerry reads the widely observed mapping/current_node layout and partitioned conversations-N.json files. Optional memory.json or memories.json is read only when the file is present and matches an observed content/enabled shape; that memory file is not documented by OpenAI.",
    },
    {
      id: "claude",
      name: "Claude data export",
      verification: "observed-export",
      accepts: ["ZIP", "extracted folder", "conversations.json", "memories.json", "projects.json"],
      notes:
        "Anthropic documents the export download and that it includes conversation and user data. The JSON field layout is observed from public descriptions of real exports: chat_messages, sender human/assistant, and memories.json with conversations_memory and project_memories. A manifest.json that only lists download links is detected; RecallFerry does not fetch those links.",
    },
    {
      id: "gemini",
      name: "Gemini Apps Google Takeout",
      verification: "observed-export",
      accepts: ["ZIP", "extracted Takeout folder", "MyActivity.json", "My Activity.json"],
      notes:
        "Google documents Takeout export of Gemini Apps activity. The JSON record layout is observed: header/products, title, time, safeHtmlItem, details, and userInteractions. Folder names can follow the account language, so RecallFerry detects Gemini records by content. Takeout does not include a separate Gemini memory file.",
    },
    {
      id: "grok",
      name: "Grok account export",
      verification: "observed-export",
      accepts: ["ZIP", ".tgz", "prod-grok-backend.json"],
      notes:
        "The SpaceXSI consumer FAQ says Grok data can be downloaded from Settings, Data Controls. Public descriptions of that ZIP name prod-grok-backend.json, with conversations[].conversation and responses[].response. Sender values observed in public write-ups include human, assistant, ASSISTANT, grok, and model names. RecallFerry treats only human or user as the user. xAI does not publish the JSON schema. Grok chats inside X are a separate history.",
    },
    {
      id: "copilot",
      name: "Microsoft Copilot activity history",
      verification: "observed-export",
      accepts: ["CSV from the Microsoft privacy dashboard"],
      notes:
        "Microsoft documents Export all activity history as a CSV download and does not publish column names. RecallFerry reads observed headers Conversation/Time/Author/Message, CreatedAt/MessageContent/Author/ChatName, and Timestamp/ClientApp/Prompt. Windows app exports contain prompts only.",
    },
    {
      id: "perplexity",
      name: "Perplexity export",
      verification: "observed-export",
      accepts: ["conversations-*.json", "session Markdown export", "account export ZIP"],
      notes:
        "Perplexity documents Export my data and per-session Markdown, PDF, or DOCX export. Public importer notes describe an account ZIP file named conversations-<date>_<time>-<code>.json with conversations[].messages[].query and answer. Perplexity does not publish that schema. Session Markdown is imported as a generic note.",
    },
    {
      id: "deepseek",
      name: "DeepSeek chat export",
      verification: "official-docs",
      accepts: ["deepseek_data-*.zip", "chat_sessions/*.json", "legacy conversations.json"],
      notes:
        "DeepSeek Harness docs describe Settings, Data, Export data and deepseek_data-*.zip. Official deepseek-ai source describes export_format_version 3: manifest.json, chat_session_index.json, and chat_sessions/{id}.json with USER/ASSISTANT messages and REQUEST/RESPONSE fragments. Older conversations.json mapping layouts are observed from public descriptions and labeled observed-export. user.json is skipped.",
    },
    {
      id: "mistral",
      name: "Mistral Vibe / Le Chat export",
      verification: "observed-export",
      accepts: ["ZIP", "chat-<id>.json"],
      notes:
        "Mistral documents the Vibe export button and does not publish the JSON schema. Public importers describe a ZIP of chat-<id>.json arrays with role, content or contentChunks, chatId, and createdAt. Tool and non-text chunks are skipped.",
    },
    {
      id: "meta-ai",
      name: "Meta AI export",
      verification: "observed-export",
      accepts: ["JSON export", "HTML export"],
      notes:
        "Meta documents an HTML or JSON download of Meta AI information. Public parsers describe nested label_values conversation text with You: and Meta AI: turns. Meta does not publish that schema. WhatsApp /download-all-ai-info is documented as a download link; its file format is not published, so use generic Markdown or JSON after download.",
    },
    {
      id: "pi",
      name: "Pi chat history",
      verification: "official-docs",
      accepts: ["pi-user-history.json"],
      notes:
        "Pi help documents Download your chat history and the file name pi-user-history.json. Inflection's public Signature-Verification repository documents user_data.messages with sender HUMAN or AI, text, and sent_at. Account identifiers in user_data.details are skipped.",
    },
    {
      id: "character-ai",
      name: "Character.AI data export",
      verification: "observed-export",
      accepts: ["unzipped message.json"],
      notes:
        "Character.AI documents Export Data and does not publish the file schema. Public descriptions say the ZIP is password-protected and message.json rows have chat_id, raw_content, and create_time, without a speaker field. RecallFerry keeps each chat as one note and does not guess who spoke. Unzip the archive before importing. user.json is skipped.",
    },
    {
      id: "cursor",
      name: "Cursor / Grok Build rules and transcripts",
      verification: "official-docs",
      accepts: [".cursor/rules/*.mdc", "AGENTS.md", "exported Markdown transcript"],
      notes:
        "Official rules docs describe .mdc project rules in .cursor/rules and AGENTS.md. There is no verified bulk chat-history export. A single chat can be saved as Markdown with Export Transcript, then imported as generic Markdown. Memories were removed from the product UI; an old Export memories file can be imported as a rule if you still have it.",
    },
    {
      id: "rules",
      name: "Agent rule and instruction files",
      verification: "official-docs",
      accepts: [".mdc", "AGENTS.md", "CLAUDE.md", "GEMINI.md", "copilot-instructions.md", "CONVENTIONS.md", "rules folders"],
      notes:
        "Rule files from Cursor, Grok Build, Cline, Roo Code, Continue, Windsurf/Devin, GitHub Copilot, Gemini CLI, Claude Code, and Aider are imported as instruction notes. Frontmatter is removed and the rule text is kept.",
    },
    {
      id: "recallferry",
      name: "RecallFerry portable JSON",
      verification: "generic",
      accepts: ["recallferry.json", "memoryport.json"],
      notes: "RecallFerry's own round-trip JSON format, with format set to recallferry. Older memoryport.json files with format set to memoryport still import.",
    },
    {
      id: "generic-json",
      name: "Generic JSON",
      verification: "generic",
      accepts: ["JSON with conversations[].messages[]", "JSON message arrays", "JSON memory lists"],
      notes: "Fallback importer for files that are not a recognized vendor export layout.",
    },
    {
      id: "markdown",
      name: "Generic Markdown",
      verification: "generic",
      accepts: [".md", ".markdown", ".txt", "copy-pasted memory text saved to a file"],
      notes: "Fallback importer. Each Markdown or text file is treated as one memory note. Use this for assistants with no downloadable export, including Poe, HuggingChat, and You.com Markdown copies.",
    },
  ],
  targets: [
    {
      id: "portable",
      name: "Portable MEMORY.md and AGENTS.md",
      verification: "recallferry-format",
      files: ["MEMORY.md", "AGENTS.md", "redaction-report.md", "conversations/*.md"],
      notes: "RecallFerry's own portable layout for review and for assistants that can read Markdown memory files.",
    },
    {
      id: "portable-json",
      name: "Portable RecallFerry JSON",
      verification: "recallferry-format",
      files: ["recallferry.json"],
      notes: "RecallFerry's own JSON round-trip format. This is not a vendor format. Older memoryport.json exports still import.",
    },
    {
      id: "claude-code",
      name: "Claude Code",
      verification: "official-docs",
      files: ["CLAUDE.md", "memory/MEMORY.md", "memory/*.md"],
      notes:
        "Official Claude Code docs describe CLAUDE.md instructions and an auto-memory directory with a MEMORY.md index plus topic files whose frontmatter includes type user, feedback, project, or reference.",
    },
    {
      id: "codex",
      name: "OpenAI Codex",
      verification: "official-docs",
      files: ["AGENTS.md", "memories/MEMORY.md", "memories/memory_summary.md"],
      notes:
        "Official Codex docs describe AGENTS.md discovery. The MEMORY.md and memory_summary.md shapes follow the public openai/codex memory consolidation template.",
    },
    {
      id: "openclaw",
      name: "OpenClaw",
      verification: "official-docs",
      files: ["AGENTS.md", "USER.md", "MEMORY.md", "memory/YYYY-MM-DD.md"],
      notes: "Official OpenClaw docs describe workspace files AGENTS.md, USER.md, MEMORY.md, and daily notes.",
    },
    {
      id: "hermes",
      name: "Hermes Agent",
      verification: "official-docs",
      files: ["memories/MEMORY.md", "memories/USER.md"],
      notes: "Official Hermes docs describe MEMORY.md and USER.md entries separated by a line containing only section sign.",
    },
    {
      id: "cursor",
      name: "Cursor / Grok Build Agents Window rules",
      verification: "official-docs",
      files: [".cursor/rules/imported-memory.mdc", "AGENTS.md"],
      notes:
        "Official rules docs say project rules are .mdc files in .cursor/rules with description, globs, and alwaysApply. Plain .md files in that folder are ignored by the Agents Window. AGENTS.md is read as a plain Markdown alternative.",
    },
    {
      id: "gemini-cli",
      name: "Gemini CLI",
      verification: "official-docs",
      files: ["GEMINI.md"],
      notes: "Official Gemini CLI docs describe hierarchical GEMINI.md context files. /memory add appends to ~/.gemini/GEMINI.md.",
    },
    {
      id: "github-copilot",
      name: "GitHub Copilot",
      verification: "official-docs",
      files: [".github/copilot-instructions.md", "AGENTS.md", ".github/instructions/imported-memory.instructions.md"],
      notes:
        "Official GitHub docs describe .github/copilot-instructions.md, AGENTS.md, and path-specific NAME.instructions.md files with applyTo frontmatter.",
    },
    {
      id: "windsurf",
      name: "Windsurf / Devin",
      verification: "official-docs",
      files: [".devin/rules/imported-memory.md", ".devin/global_rules.md", ".windsurf/rules/imported-memory.md", ".windsurf/global_rules.md", "AGENTS.md"],
      notes:
        "Devin docs say .devin/rules is preferred and .windsurf/rules is still read. Rule frontmatter uses trigger always_on. Older Windsurf docs list 12,000-character workspace and 6,000-character global limits.",
    },
    {
      id: "cline",
      name: "Cline",
      verification: "official-docs",
      files: [".clinerules/imported-memory.md", "AGENTS.md"],
      notes:
        "Official Cline docs describe Markdown rules in .clinerules/ or .cline/rules/, and AGENTS.md. Memory Bank is a documentation method with its own project files; RecallFerry writes a rules file and does not invent Memory Bank project documents.",
    },
    {
      id: "roo",
      name: "Roo Code",
      verification: "official-docs",
      files: [".roo/rules/imported-memory.md", "AGENTS.md"],
      notes:
        "Official Roo Code docs describe .roo/rules Markdown or text files, with .roorules as a fallback. The Roo Code repository was archived on May 15, 2026. The documented layout is still written for existing installs.",
    },
    {
      id: "continue",
      name: "Continue",
      verification: "official-docs",
      files: [".continue/rules/imported-memory.md"],
      notes: "Official Continue docs describe .continue/rules Markdown files with name, globs, description, and alwaysApply frontmatter.",
    },
    {
      id: "aider",
      name: "Aider",
      verification: "official-docs",
      files: ["CONVENTIONS.md", ".aider.conf.yml"],
      notes: "Official Aider docs describe CONVENTIONS.md loaded with --read or with read: in .aider.conf.yml.",
    },
    {
      id: "grok-build",
      name: "Grok Build",
      verification: "official-docs",
      files: ["AGENTS.md", ".grok/rules/imported-memory.md", ".cursor/rules/imported-memory.mdc", "memory/MEMORY.md", "memory-v2/topics/imported-memory.md"],
      notes:
        "Official Grok Build docs describe AGENTS.md, *.md files in .grok/rules, and .mdc rules in .cursor/rules. Public grok-build source describes experimental memory under ~/.grok/memory/MEMORY.md and memory-v2 topics. Memory is off by default. Copy the memory files into the Grok home directory only if you enable memory.",
    },
  ],
} as const;

export function formatCatalogText(): string {
  const lines = ["RecallFerry formats", "", "Sources"];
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
