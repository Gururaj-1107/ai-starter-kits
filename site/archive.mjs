import { strToU8, zipSync } from 'fflate';

export function archiveProject(files) {
  const entries = Object.create(null);
  for (const [path, contents] of files) entries[path] = typeof contents === 'string' ? strToU8(contents) : contents;
  return zipSync(entries, { mtime: new Date(2000, 0, 1) });
}

export function downloadArchive(bytes, filename, type = 'application/zip') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
