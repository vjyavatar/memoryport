import { gunzipSync } from "node:zlib";

const MAX_ENTRIES = 20_000;
const MAX_TOTAL_BYTES = 250 * 1024 * 1024;
const MAX_FILE_BYTES = 100 * 1024 * 1024;

export interface TarEntry {
  name: string;
  data: Buffer;
}

function safeName(name: string): string | null {
  const normalized = name.replace(/\\/g, "/");
  if (!normalized || normalized.endsWith("/")) return null;
  if (normalized.startsWith("/") || normalized.includes("\0")) return null;
  const parts = normalized.split("/");
  if (parts.some((part) => part === ".." || part === "")) return null;
  return normalized;
}

function readString(block: Buffer, start: number, length: number): string {
  const slice = block.subarray(start, start + length);
  const end = slice.indexOf(0);
  return slice.subarray(0, end === -1 ? slice.length : end).toString("utf8").trim();
}

function readOctal(block: Buffer, start: number, length: number): number {
  const text = readString(block, start, length).replace(/\0/g, "").trim();
  if (!text) return 0;
  const value = Number.parseInt(text, 8);
  if (!Number.isFinite(value) || value < 0) throw new Error("Tar archive has an invalid size field.");
  return value;
}

export function readTar(buffer: Buffer): TarEntry[] {
  const entries: TarEntry[] = [];
  let offset = 0;
  let total = 0;
  let pendingName: string | null = null;

  while (offset + 512 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const size = readOctal(header, 124, 12);
    const type = String.fromCharCode(header[156] ?? 0);
    const prefix = readString(header, 345, 155);
    const rawName = readString(header, 0, 100);
    const combined = prefix ? `${prefix}/${rawName}` : rawName;
    offset += 512;
    const dataEnd = offset + size;
    if (dataEnd > buffer.length) throw new Error("Tar archive is truncated.");
    const data = buffer.subarray(offset, dataEnd);
    offset += Math.ceil(size / 512) * 512;

    if (type === "x" || type === "g" || type === "L" || type === "K") {
      if (type === "L") pendingName = data.toString("utf8").replace(/\0/g, "").trim();
      continue;
    }
    if (type !== "0" && type !== "\0" && type !== "") {
      pendingName = null;
      continue;
    }
    const name = safeName(pendingName ?? combined);
    pendingName = null;
    if (!name) continue;
    if (entries.length >= MAX_ENTRIES) throw new Error("Tar archive has too many entries.");
    if (data.length > MAX_FILE_BYTES) throw new Error(`Tar entry is too large: ${name}`);
    total += data.length;
    if (total > MAX_TOTAL_BYTES) throw new Error("Tar archive expands beyond the size limit.");
    entries.push({ name, data: Buffer.from(data) });
  }
  return entries;
}

export function readTarGz(buffer: Buffer): TarEntry[] {
  return readTar(gunzipSync(buffer));
}

function octal(value: number, length: number): Buffer {
  const text = value.toString(8).padStart(length - 1, "0");
  return Buffer.from(`${text}\0`, "utf8");
}

export function writeTar(files: Array<{ name: string; data: Buffer | string }>): Buffer {
  const chunks: Buffer[] = [];
  for (const file of files) {
    const data = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data, "utf8");
    const header = Buffer.alloc(512);
    header.write(file.name.slice(0, 100), 0, "utf8");
    octal(0o644, 8).copy(header, 100);
    octal(0, 8).copy(header, 108);
    octal(0, 8).copy(header, 116);
    octal(data.length, 12).copy(header, 124);
    octal(0, 12).copy(header, 136);
    header.write("        ", 148, "utf8");
    header[156] = "0".charCodeAt(0);
    header.write("ustar\0", 257, "utf8");
    header.write("00", 263, "utf8");
    let checksum = 0;
    for (const byte of header) checksum += byte;
    octal(checksum, 8).copy(header, 148);
    chunks.push(header, data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad) chunks.push(Buffer.alloc(pad));
  }
  chunks.push(Buffer.alloc(1024));
  return Buffer.concat(chunks);
}
