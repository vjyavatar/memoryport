export type Role = "user" | "assistant" | "system" | "tool";

export type MemoryKind = "preference" | "profile" | "project" | "fact" | "instruction";

export type Verification = "observed-export" | "official-docs" | "generic";

export interface Message {
  role: Role;
  text: string;
  createdAt?: string;
}

export interface Conversation {
  id: string;
  title: string;
  source: string;
  createdAt?: string;
  updatedAt?: string;
  messages: Message[];
}

export interface MemoryFact {
  text: string;
  kind: MemoryKind;
  source: string;
  createdAt?: string;
}

export interface SourceImport {
  inputPath: string;
  source: string;
  format: string;
  verification: Verification;
  conversations: Conversation[];
  memories: MemoryFact[];
  warnings: string[];
}

export interface RedactionHit {
  kind: string;
  count: number;
}

export interface RedactionReport {
  hits: RedactionHit[];
  total: number;
}

export interface MergedBundle {
  imports: SourceImport[];
  conversations: Conversation[];
  memories: MemoryFact[];
  duplicatesRemoved: number;
  warnings: string[];
}

export interface OutputFile {
  relativePath: string;
  contents: string;
}

export type TargetId =
  | "portable"
  | "portable-json"
  | "claude-code"
  | "codex"
  | "openclaw"
  | "hermes"
  | "cursor"
  | "gemini-cli"
  | "github-copilot"
  | "windsurf"
  | "cline"
  | "roo"
  | "continue"
  | "aider"
  | "grok-build";

export interface ConvertOptions {
  targets: TargetId[];
  includeTranscripts: boolean;
}

export interface ConvertResult {
  bundle: MergedBundle;
  redaction: RedactionReport;
  files: OutputFile[];
  warnings: string[];
}
