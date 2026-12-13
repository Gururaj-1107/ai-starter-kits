import {readFileSync,statSync} from 'node:fs';
import assert from 'node:assert/strict';
import {arch,cpus,platform} from 'node:os';
import {createCatalog} from '../catalog/engine.mjs';
import {composeProject,sourcePaths} from '../catalog/compose.mjs';
import {archiveProject} from './archive.mjs';

import { featuredIds, galleryPath } from './featured.mjs';

const galleryBytes = featuredIds.reduce((total, id) => total + statSync('site-dist/' + galleryPath(id)).size, 0);
assert.ok(galleryBytes <= 450_000, 'Featured previews exceed 450 KB. Run node site/gallery-assets.mjs.');
const read=p=>readFileSync(p,'utf8');
const c=createCatalog(JSON.parse(read('catalog/catalog.json')));
const sources=Object.fromEntries(sourcePaths(c).map(p=>[p,read(p)]));
const entryAssets=[...read('site-dist/index.html').matchAll(/(?:href|src)="\.\/(assets\/[^"]+\.js)"/g)].map(m=>m[1]);
assert.ok(entryAssets.length>0);
const initialBytes=entryAssets.reduce((sum,name)=>sum+statSync('site-dist/'+name).size,0);
let maxZipMs=0;
for(const t of c.templates)for(const config of t.configurations){
  const start=performance.now();
  archiveProject(composeProject(c,sources,config.id));
  maxZipMs=Math.max(maxZipMs,performance.now()-start);
}
console.log({platform:platform(),arch:arch(),cpu:cpus()[0].model,runtime:process.version,initialBytes,galleryBytes,maxZipMs});
assert.ok(initialBytes<=469290*1.1,'Initial JS exceeds the b34652b baseline by more than 10%');
