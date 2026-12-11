import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { archiveBytes } from './contract.mjs';
import { inspectCommunityPackage } from './package.mjs';

const path = process.argv[2];
try {
  if (!path) throw new Error('Usage: node community/review.mjs PATH_TO_ZIP');
  if ((await stat(path)).size > archiveBytes) throw new Error('The ZIP exceeds 16 MiB.');
  const bytes = await readFile(path);
  const manifest = inspectCommunityPackage(bytes);
  console.log(JSON.stringify({
    manifest,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  }, null, 2));
} catch (failure) {
  console.error(failure.message);
  process.exitCode = 1;
}
