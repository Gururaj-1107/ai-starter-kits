import { strToU8, zipSync } from 'fflate';

export function archiveProject(files) {
  const entries = Object.create(null);
  for (const [path, contents] of files) entries[path] = strToU8(contents);
  return zipSync(entries, { mtime: new Date(2000, 0, 1) });
}
