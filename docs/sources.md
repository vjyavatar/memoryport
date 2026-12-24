# Supported sources

RecallFerry accepts a ZIP, a `.tgz`, an extracted folder, a JSON file, a CSV file, an HTML file, a Markdown file, or a documented rule file. Format detection uses file content first, so localized Takeout folder names still work when the JSON records are Gemini activity.

Vendor help pages confirm that an export exists. They do not publish the JSON schema unless a source note says otherwise. Readers below are implemented against public descriptions of real exports or against published source, and they are labeled `observed-export` or `official-docs`. If a file does not match those layouts, RecallFerry falls back to the generic importer and says so.

The short download steps are also listed in the README [Get your data out](../README.md#get-your-data-out) section.

## ChatGPT

How to export: ChatGPT Settings → Data controls → Export data. OpenAI emails a ZIP. The help page says the ZIP includes conversations in JSON format.

Observed files RecallFerry reads:

- `conversations.json`
- partitioned files named like `conversations-0.json`
- optional `memory.json` or `memories.json` when the file is an array of objects with a `content` string

Observed conversation layout:

- each conversation has `title`, `create_time`, `mapping`, and `current_node`
- `mapping` is a tree of nodes with `parent`, `children`, and `message`
- RecallFerry walks from `current_node` back through `parent` so edited or regenerated branches are not mixed into the visible transcript
- text is taken from string `content.parts`

Limits:

- OpenAI does not document `conversations.json` field names.
- OpenAI's export help page does not document a memory file. If `memory.json` is absent, ChatGPT saved memories are not imported.
- `user.json` is skipped so account email and phone fields are not copied into memory files.
- Images and uploaded files are not copied. Only text parts are kept.

## Claude

How to export: Claude Settings → Privacy → Export data. Anthropic emails a download link. The help page says the export includes conversation data and user data.

Observed files RecallFerry reads:

- `conversations.json` with `chat_messages`
- `memories.json` with `conversations_memory` and `project_memories`
- `projects.json` with project name, description, and prompt template

Observed message layout:

- `sender` is `human` or `assistant`
- replies are read from `content` text blocks when present, otherwise from `text`
- `thinking` blocks are skipped
- when messages include `parent_message_uuid`, RecallFerry follows the newest timestamped message back to the root

Limits:

- Anthropic does not publish the JSON schema.
- A `manifest.json` that only lists download URLs is detected. RecallFerry does not fetch those URLs. Download each ZIP yourself, then pass the local files.
- `users.json` is skipped.
- Newer Claude exports can split datasets across several ZIPs. Pass each local ZIP or folder.

## Gemini

How to export: Google Takeout → My Activity → Gemini Apps, with the activity format set to JSON. Google documents this download path.

Observed file:

- `MyActivity.json` or `My Activity.json` inside the Takeout tree

Observed record layout RecallFerry reads:

- `header` or `products` identifying Gemini Apps or Bard
- prompt text from `title` after English prefixes such as `Prompted `, or from `text`, or from a `details` Request value
- response text from `safeHtmlItem[].html`, a `details` Response value, or `userInteractions` string content
- conversation grouping from a `gemini.google.com/app/...` URL in `titleUrl` or `details[].url`

Limits:

- Google does not publish the My Activity JSON schema.
- Takeout is an activity log, not a full conversation archive. Responses can be missing or truncated.
- If a record has no conversation URL, that turn is kept as its own conversation.
- Takeout does not include a Gemini memory file.
- `.tgz` Takeout archives are read directly.

## Grok

How to export: the consumer FAQ says Grok data can be downloaded from Settings → Data Controls.

Observed file: `prod-grok-backend.json`, with `conversations[].conversation` and `responses[].response`.

RecallFerry treats only `human` or `user` as the user. Other non-empty senders with a message are treated as the assistant. Message times can use the Mongo `$date.$numberLong` shape.

Limits:

- The JSON schema is not published. The reader is labeled `observed-export`.
- Grok chats inside X are a separate history and are not this export.

## Microsoft Copilot

How to export: Microsoft privacy dashboard → Export all activity history. The documented download is a CSV. Column names are not published.

Observed headers RecallFerry reads:

- `Conversation`, `Time`, `Author`, `Message`
- `CreatedAt`, `MessageContent`, `Author`, `ChatName`
- `Timestamp`, `ClientApp`, `Prompt` for prompt-only Windows exports

`Human` and `user` are treated as the user. Other authors are treated as the assistant. Row order from the file is kept. Messages are grouped by `Conversation` or `ChatName` because the CSV has no conversation id.

## Perplexity

How to export: Perplexity documents Export my data, and a single session can be exported as Markdown, PDF, or DOCX.

Observed account file: `conversations-<date>_<time>-<code>.json` with `conversations[].messages[]` entries that have `query` and `answer`.

Limits:

- Perplexity does not publish that schema. The JSON reader is labeled `observed-export`.
- Session Markdown is imported as a generic note.

## DeepSeek

How to export: DeepSeek Harness docs describe Settings → Data → Export data and a `deepseek_data-*.zip` archive.

Official DeepSeek source describes export format version 3:

- `manifest.json`
- `chat_session_index.json`
- `chat_sessions/{id}.json` with `USER` / `ASSISTANT` messages and `REQUEST` / `RESPONSE` fragments

RecallFerry walks the `current_message_id` parent chain and skips `THINK` fragments. `user.json` is skipped.

An older `conversations.json` mapping layout is also read and labeled `observed-export`.

## Mistral Le Chat / Vibe

How to export: Mistral documents the Vibe export download.

Observed files: a ZIP of `chat-<id>.json` arrays with `chatId`, `role`, `content` or `contentChunks`, and `createdAt`. RecallFerry keeps text and markdown chunks. Tool and system roles are skipped.

The JSON schema is not published. The reader is labeled `observed-export`.

## Meta AI

How to export: Meta documents an HTML or JSON download of Meta AI information.

Observed JSON layout: nested `label_values` conversation text with `You:` and `Meta AI:` turns. HTML exports are split on the same turn labels.

Limits:

- Meta does not publish that schema. The reader is labeled `observed-export`.
- WhatsApp `/download-all-ai-info` is documented as a download link. Its file format is not published. After download, import the file as Markdown or JSON if that is what you received.

## Pi

How to export: Pi help documents Download your chat history and the file name `pi-user-history.json`.

Inflection's public Signature-Verification repository documents `user_data.messages` with `sender` `HUMAN` or `AI`, `text`, and `sent_at`. Account identifiers in `user_data.details` are skipped.

## Character.AI

How to export: Character.AI documents Export Data.

Public descriptions say the ZIP is password-protected and `message.json` rows have `chat_id`, `raw_content`, and `create_time`, with no speaker field. RecallFerry keeps each chat as one note and does not guess who spoke. Unzip the archive before importing. `user.json` is skipped.

## Cursor and other agent files

Official Cursor docs describe project rules as `.mdc` files in `.cursor/rules`, and `AGENTS.md`. There is no verified bulk chat-history export. A single chat can be saved as Markdown with Export Transcript, then imported as generic Markdown.

The same rule importer also reads documented instruction files from other agents, including `CLAUDE.md`, `GEMINI.md`, `copilot-instructions.md`, `CONVENTIONS.md`, and rule folders for Cline, Roo Code, Continue, Windsurf/Devin, and Grok Build. Frontmatter is removed and the rule text is kept.

## RecallFerry JSON

`recallferry.json` with `"format": "recallferry"` is RecallFerry's own round-trip format.

Older exports named `memoryport.json` with `"format": "memoryport"` still import. New writes use `recallferry.json`.

## Generic JSON

Use this when the file is not a recognized vendor export. RecallFerry labels the import `generic`.

Accepted shapes:

- `{ "conversations": [ { "title": "...", "messages": [ { "role": "user", "content": "..." } ] } ] }`
- an array of `{ "role": "user", "content": "..." }` messages
- an array of memory strings or `{ "text": "..." }` objects

## Generic Markdown, CSV, and HTML

Each `.md`, `.markdown`, or `.txt` file is imported as one memory note and labeled `generic`. Use this for assistants with no verified downloadable export, including Poe and HuggingChat, and for a You.com Markdown copy of a turn.

A CSV that is not a recognized Copilot export is kept as one generic note. An HTML file that is not recognized as a Meta AI conversation export is skipped and reported.
