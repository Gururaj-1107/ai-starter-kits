import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(p,'utf8');
const {templates}=JSON.parse(read('catalog/catalog.json'));
const counts=templates.length+' starters and '+templates.flatMap(t=>t.configurations).length+' presets';
assert.ok(read('PROJECT_CONTEXT.md').includes(counts),counts);
for(const [path,sections] of Object.entries({'PROJECT_CONTEXT.md':['Source of truth'],'docs/ACTIVE_GOAL.md':['Evidence','Next','Blockers'],'docs/ENGINEERING_CONTEXT.md':['Project Architect']})){
 const doc=read(path);
 for(const heading of sections)assert.ok(doc.includes('## '+heading),heading);
 for(const [,link] of doc.matchAll(/\]\(([^)#]+)\)/g))if(!link.includes(':'))assert.ok(fs.existsSync(new URL('../'+path.split('/').slice(0,-1).concat(link).join('/'),import.meta.url)),link);
}
console.log(counts);

const matrix=read('docs/COMPLETION_MATRIX.md');
for(let n=1;n<=12;n++)assert.ok(matrix.includes('|'+n+'. '),'Missing phase '+n);
assert.match(read('AGENTS.md'),/COMPLETION_MATRIX/);
