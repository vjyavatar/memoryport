import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import { readTarGz } from "./tar.js";
import { readZip } from "./zip.js";

export interface LoadedFile {
  path: string;
  name: string;
  text: string;
}

const TEXT_EXT = new Set([".json", ".md", ".markdown", ".txt", ".csv", ".html", ".htm", ".mdc"]);
const MAX_FILE_BYTES = 100 * 1024 * 1024;

function isTextName(name: string): boolean {
  return TEXT_EXT.has(extname(name).toLowerCase());
}

function decode(data: Buffer, path: string): string {
  if (data.length > MAX_FILE_BYTES) throw new Error(`File is too large: ${path}`);
  return data.toString("utf8");
}

function walkDir(root: string, dir: string, out: LoadedFile[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(root, full, out);
      continue;
    }
    if (!entry.isFile() || !isTextName(entry.name)) continue;
    const stat = statSync(full);
    if (stat.size > MAX_FILE_BYTES) throw new Error(`File is too large: ${full}`);
    out.push({
      path: relative(root, full) || entry.name,
      name: entry.name,
      text: readFileSync(full, "utf8"),
    });
  }
}

function fromArchive(entries: Array<{ name: string; data: Buffer }>): LoadedFile[] {
  return entries
    .filter((entry) => isTextName(entry.name))
    .map((entry) => ({
      path: entry.name,
      name: basename(entry.name),
      text: decode(entry.data, entry.name),
    }));
}

export function loadInput(inputPath: string): LoadedFile[] {
  const stat = statSync(inputPath);
  if (stat.isDirectory()) {
    const files: LoadedFile[] = [];
    walkDir(inputPath, inputPath, files);
    return files;
  }
  if (!stat.isFile()) throw new Error(`Not a file or folder: ${inputPath}`);

  const lower = inputPath.toLowerCase();
  if (lower.endsWith(".zip")) {
    return fromArchive(readZip(readFileSync(inputPath)));
  }
  if (lower.endsWith(".tgz") || lower.endsWith(".tar.gz")) {
    return fromArchive(readTarGz(readFileSync(inputPath)));
  }

  if (!isTextName(inputPath)) {
    throw new Error(`Unsupported file type: ${inputPath}. Use a ZIP, .tgz, folder, JSON, CSV, HTML, Markdown, or text file.`);
  }
  return [
    {
      path: basename(inputPath),
      name: basename(inputPath),
      text: readFileSync(inputPath, "utf8"),
    },
  ];
}

export function parseJsonFile(file: LoadedFile): unknown {
  try {
    return JSON.parse(file.text) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not parse JSON in ${file.path}: ${message}`);
  }
}
