# Supported sources

MemoryPort accepts a ZIP, an extracted folder, a JSON file, or a Markdown file. Format detection uses file content first, so localized Takeout folder names still work when the JSON records are Gemini activity.

Vendor help pages confirm that an export exists. They do not publish the JSON schema. Readers below are implemented against public descriptions of real exports and are labeled `observed-export`. If a file does not match those layouts, MemoryPort falls back to the generic importer and says so.

## ChatGPT

How to export: ChatGPT Settings → Data controls → Export data. OpenAI emails a ZIP. The help page says the ZIP includes conversations in JSON format.

Observed files MemoryPort reads:

- `conversations.json`
- partitioned files named like `conversations-0.json`
- optional `memory.json` or `memories.json` when the file is an array of objects with a `content` string

Observed conversation layout:

- each conversation has `title`, `create_time`, `mapping`, and `current_node`
- `mapping` is a tree of nodes with `parent`, `children`, and `message`
- MemoryPort walks from `current_node` back through `parent` so edited or regenerated branches are not mixed into the visible transcript
- text is taken from string `content.parts`

Limits:

- OpenAI does not document `conversations.json` field names.
- OpenAI's export help page does not document a memory file. If `memory.json` is absent, ChatGPT saved memories are not imported.
- `user.json` is skipped so account email and phone fields are not copied into memory files.
- Images and uploaded files are not copied. Only text parts are kept.
- `chat.html` and `index.html` are ignored.

## Claude

How to export: Claude Settings → Privacy → Export data. Anthropic emails a download link. The help page says the export includes conversation data and user data.

Observed files MemoryPort reads:

- `conversations.json` with `chat_messages`
- `memories.json` with `conversations_memory` and `project_memories`
- `projects.json` with project name, description, and prompt template

Observed message layout:

- `sender` is `human` or `assistant`
- replies are read from `content` text blocks when present, otherwise from `text`
- `thinking` blocks are skipped
- when messages include `parent_message_uuid`, MemoryPort follows the newest timestamped message back to the root

Limits:

- Anthropic does not publish the JSON schema.
- A `manifest.json` that only lists download URLs is detected. MemoryPort does not fetch those URLs. Download each ZIP yourself, then pass the local files.
- `users.json` is skipped.
- Artifact links are not downloaded.
- Newer Claude exports can split datasets across several ZIPs. Pass each local ZIP or folder.

## Gemini

How to export: Google Takeout → My Activity → Gemini Apps, with the activity format set to JSON. Google documents this download path. Chat history is not the separate Takeout product named Gemini, which is for Gems and similar data.

Observed file:

- `MyActivity.json` or `My Activity.json` inside the Takeout tree

Observed record layout MemoryPort reads:

- `header` or `products` identifying Gemini Apps or Bard
- prompt text from `title` after English prefixes such as `Prompted `, or from `text`, or from a `details` Request value
- response text from `safeHtmlItem[].html`, a `details` Response value, or `userInteractions` string content
- conversation grouping from a `gemini.google.com/app/...` URL in `titleUrl` or `details[].url`

Limits:

- Google does not publish the My Activity JSON schema.
- Takeout is an activity log, not a full conversation archive. Responses can be missing or truncated.
- If a record has no conversation URL, that turn is kept as its own conversation.
- Non-English title prefixes may leave the prefix in the imported prompt.
- Takeout does not include a Gemini memory file.
- `.tgz` archives are not read directly. Extract them first, or request a ZIP.

## Generic JSON

Use this when the file is not a recognized ChatGPT, Claude, or Gemini export. MemoryPort labels the import `generic`.

Accepted shapes:

- `{ "conversations": [ { "title": "...", "messages": [ { "role": "user", "content": "..." } ] } ] }`
- an array of `{ "role": "user", "content": "..." }` messages
- an array of memory strings or `{ "text": "..." }` objects

## Generic Markdown

Each `.md`, `.markdown`, or `.txt` file is imported as one memory note and labeled `generic`.
