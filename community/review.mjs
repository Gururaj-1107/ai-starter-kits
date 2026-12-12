import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { archiveBytes } from './contract.mjs';
import { inspectCommunityPackage } from './package.mjs';

const path = process.argv[2];
try {
  const flags = process.argv.slice(3);
  if (!path || (flags.length && (flags.length !== 2 || flags[0] !== '--inspect'))) {
    throw new Error('Usage: node community/review.mjs PATH_TO_ZIP [--inspect http://127.0.0.1:PORT/]');
  }
  if ((await stat(path)).size > archiveBytes) throw new Error('The ZIP exceeds 16 MiB.');
  const bytes = await readFile(path);
  const manifest = inspectCommunityPackage(bytes);
  const browser = flags.length ? await (await import('./browser-evidence.mjs')).collectBrowserEvidence(flags[1]) : undefined;
  console.log(JSON.stringify({
    manifest,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    browser,
  }, null, 2));
} catch (failure) {
  console.error(failure.message);
  process.exitCode = 1;
}
