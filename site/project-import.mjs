import { inflateSync } from 'fflate';
import { isSafeProjectPath } from '../catalog/schema.mjs';

const archiveLimit = 16 * 1024 * 1024;
const expandedLimit = 32 * 1024 * 1024;
const fileLimit = 4 * 1024 * 1024;
const entryLimit = 1000;
const utf8 = new TextDecoder('utf-8', { fatal: true });

export function privateProjectPath(path) {
  return /(?:^|\/)(?:\.env[^/]*|\.git|\.ssh|\.aws|\.npmrc|\.netrc|node_modules|\.venv|__pycache__|target|dist|build|coverage|data|\.next|\.verify)(?:\/|$)/i.test(path)
    || /(?:^|[/._-])(?:credentials?|secrets?|tokens?|passwords?|id_rsa|id_ed25519)(?:[/._-]|$)|\.(?:duckdb|parquet|class|db|sqlite3?|pem|key|p12|pfx)(?:-(?:wal|shm|journal))?$/i.test(path);
}

export async function inspectFolder(items) {
  const files = new Map();
  const readable = [];
  const skipped = [];
  const paths = new Set();
  let total = 0;
  let root;
  for (const item of items) {
    const [folder, ...segments] = (item.webkitRelativePath ?? '').split('/');
    const path = segments.join('/');
    check(folder && path && (!root || root === folder), 'Choose one project folder.');
    root = folder;
    if (path !== '.env.example' && privateProjectPath(path)) {
      if (skipped.length < 30) skipped.push(path);
      continue;
    }
    check(isSafeProjectPath(path), 'The folder contains an unsupported relative path.');
    const key = path.toLowerCase();
    check(!paths.has(key), 'The folder contains overlapping paths.');
    paths.add(key);
    total += item.size;
    check(item.size <= fileLimit && total <= expandedLimit && readable.length < entryLimit, 'The folder exceeds the project import limits.');
    readable.push([path, item]);
  }
  check(readable.length, 'The folder has no eligible project files.');
  for (const path of paths) {
    const segments = path.split('/');
    check(segments.every((_, index) => !index || !paths.has(segments.slice(0, index).join('/'))), 'The folder contains overlapping paths.');
  }
  for (const [path, item] of readable) files.set(path, new Uint8Array(await item.arrayBuffer()));
  return { files, skipped, title: root };
}
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const value of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ value) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

function check(condition, message = 'The ZIP structure is invalid or unsupported.') {
  if (!condition) throw new Error(message);
}

export function inspectArchive(bytes) {
  check(bytes instanceof Uint8Array && bytes.length <= archiveLimit, 'Choose a ZIP smaller than 16 MiB.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (offset) => view.getUint16(offset, true);
  const u32 = (offset) => view.getUint32(offset, true);
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 65557) &&
    !(u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length)) end--;
  check(end >= Math.max(0, bytes.length - 65557));
  const count = u16(end + 10);
  const directory = u32(end + 16);
  check(u32(end + 4) === 0 && u16(end + 8) === count && count > 0 && count <= entryLimit);
  check(directory + u32(end + 12) === end);

  const entries = [];
  const paths = new Map();
  let cursor = directory;
  let total = 0;
  for (let index = 0; index < count; index++) {
    check(cursor + 46 <= end && u32(cursor) === 0x02014b50);
    const flags = u16(cursor + 8);
    const method = u16(cursor + 10);
    const crc = u32(cursor + 16);
    const packed = u32(cursor + 20);
    const size = u32(cursor + 24);
    const nameSize = u16(cursor + 28);
    const local = u32(cursor + 42);
    const next = cursor + 46 + nameSize + u16(cursor + 30) + u16(cursor + 32);
    check(next <= end && u16(cursor + 34) === 0 && (flags & ~0x080e) === 0 && [0, 8].includes(method));
    const rawName = utf8.decode(bytes.subarray(cursor + 46, cursor + 46 + nameSize));
    const isDirectory = rawName.endsWith('/');
    const path = isDirectory ? rawName.slice(0, -1) : rawName;
    check(path && path.length <= 240 && isSafeProjectPath(path), 'The ZIP contains an unsafe or excluded path.');
    const mode = u32(cursor + 38) >>> 28;
    check([0, isDirectory ? 4 : 8].includes(mode), 'The ZIP contains a link or unsupported file type.');
    const key = path.toLowerCase();
    check(!paths.has(key), 'The ZIP contains duplicate paths.');
    paths.set(key, isDirectory);
    total += size;
    check(size <= fileLimit && total <= expandedLimit && (!isDirectory || size === 0), 'The ZIP exceeds the uncompressed size limit.');
    check(local + 30 <= directory && u32(local) === 0x04034b50 && u16(local + 6) === flags && u16(local + 8) === method);
    check(u16(local + 26) === nameSize && local + 30 + nameSize <= directory &&
      utf8.decode(bytes.subarray(local + 30, local + 30 + nameSize)) === rawName);
    if (!(flags & 8)) check(u32(local + 14) === crc && u32(local + 18) === packed && u32(local + 22) === size);
    const start = local + 30 + nameSize + u16(local + 28);
    check(start + packed <= directory && (method !== 0 || packed === size));
    entries.push({ path, isDirectory, method, crc, local, start, packed, size });
    cursor = next;
  }
  check(cursor === end);
  for (const path of paths.keys()) {
    const parts = path.split('/');
    while (parts.length > 1) {
      parts.pop();
      check(paths.get(parts.join('/')) !== false, 'A ZIP file overlaps a directory path.');
    }
  }
  let previousEnd = 0;
  for (const entry of [...entries].sort((a, b) => a.local - b.local)) {
    check(entry.local >= previousEnd);
    previousEnd = entry.start + entry.packed;
  }

  const files = new Map();
  for (const { path, isDirectory, method, crc, start, packed, size } of entries) {
    const source = bytes.subarray(start, start + packed);
    const content = method === 0 ? source : inflateSync(source, { out: new Uint8Array(size + 1) });
    check(content.length === size && crc32(content) === crc, 'A ZIP file failed its size or checksum check.');
    if (!isDirectory) files.set(path, content);
  }
  return files;
}
