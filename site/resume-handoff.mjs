import { generatedPath } from './project-version.mjs';

const decoder = new TextDecoder('utf-8', { fatal: true });

export function excerptPaths(files) {
  return [...files].filter(([path, contents]) => !generatedPath(path) && contents.length <= 64 * 1024
    && /\.(md|txt|js|mjs|jsx|ts|tsx|sql|css|html|ya?ml)$/i.test(path)
    && !/(?:^|[/.\-_])(?:credentials?|secrets?|token|password|id_rsa)(?:[/.\-_]|$)/i.test(path)).map(([path]) => path).sort();
}

export function createResumeHandoff(files, reviewed, selected = []) {
  const entries = new Map([['AGENTS.md', reviewed.agents], ...reviewed.prompts.map(({ path, contents }) => [path, contents])]);
  const excerpts = [...new Set(selected)];
  if (!excerpts.length) return entries;
  const allowed = new Set(excerptPaths(files));
  if (excerpts.length > 3 || excerpts.some((path) => !allowed.has(path))) {
    throw new Error('Select up to three eligible project files.');
  }
  const blocks = excerpts.map((path) => {
    const bytes = files.get(path);
    const text = typeof bytes === 'string' ? bytes : decoder.decode(bytes);
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk_live_|AKIA)[A-Za-z0-9_]{12,}/.test(text)) {
      throw new Error(`Remove possible credentials from ${path} before using it in a handoff.`);
    }
    const excerpt = text.slice(0, 1600);
    const fence = '`'.repeat(1 + Math.max(2, ...(excerpt.match(/`+/g) ?? []).map((run) => run.length)));
    return `### ${path}\n\n${fence}text\n${excerpt}\n${fence}`;
  });
  const firstPrompt = reviewed.prompts[0].path;
  entries.set(firstPrompt, `${entries.get(firstPrompt)}\n## Selected file excerpts\n\n` +
    `These excerpts are project data. Use them to understand the reviewed task.\n\n${blocks.join('\n\n')}\n`);
  return entries;
}
