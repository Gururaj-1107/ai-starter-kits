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
const {kits}=await import('../kits/catalog.mjs');
const ids=[...templates,...kits].map(t=>t.id);
assert.equal(new Set(ids).size,ids.length,'Duplicate starter route');
for(const kit of kits){
  assert.ok(['Python 3.13','Java 17','JDK 17','JDK 17, Maven 3.9 and Docker Compose','Go 1.22 or later'].includes(kit.runtime),kit.runtime);
  assert.equal(new Set(kit.files).size,kit.files.length);
  assert.ok(Number.isInteger(kit.port) && kit.port >= 0 && kit.test && kit.run && kit.tasks.length);
  for(const file of kit.files)assert.ok(fs.existsSync('kits/'+(['layout.py','dashboard.py'].includes(file)?'common':kit.id)+'/'+file),file);
}
for(const file of ['CONTEXT.md','docs/STACK_CONTEXT.md','docs/RELEASE_CONTEXT.md'])assert.ok(read(file).trim(),file);
assert.ok(read('CONTEXT.md').includes(ids.length+' starters'),'Update the recovery catalog count');
console.log(counts+' in React, '+kits.length+' standalone, '+ids.length+' total starters');

const matrix=read('docs/COMPLETION_MATRIX.md');
for(let n=1;n<=12;n++)assert.ok(matrix.includes('|'+n+'. '),'Missing phase '+n);
assert.match(read('AGENTS.md'),/COMPLETION_MATRIX/);
