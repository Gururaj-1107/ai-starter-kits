import { Tiktoken } from 'js-tiktoken/lite';
import ranks from 'js-tiktoken/ranks/o200k_base';

export const encoding = 'o200k_base';
let tokenizer;

export function inputTokens(text) {
  tokenizer ??= new Tiktoken(ranks);
  return tokenizer.encode(text, [], []).length;
}

export function handoffInput(files) {
  return [...files].filter(([path]) => ['AGENTS.md','CLAUDE.md','.cursor/rules/starter.mdc','.github/copilot-instructions.md'].includes(path) || path.startsWith('prompts/'))
    .map(([, contents]) => contents.trimEnd()).join('\n\n');
}
