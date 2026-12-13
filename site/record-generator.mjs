import {recordServer,recordClient} from './records.mjs';
export const pilots=['practice','construction','roadmap'];
export function addRecords(files,plan,id){
 const s=plan.studio;
 if(!s?.models?.length)return;
 const pg=files.has('ops/server.mjs');
 if(s.models.length>1&&!pilots.includes(id))throw Error('Relationships are available in the three SQLite designer starters.');
 const folder=pg?'ops':'local-workspace';
 const entry=folder+'/server.mjs';
 const marker=pg?'await register(app, pool, auth);':'register(app, database);';
 const source=files.get(entry);
 if(!source?.includes(marker))throw Error('Unsupported record host.');
 const models=s.models.map((m,i)=>({...m,...(!i?{label:s.entity,nav:s.nav,samples:s.samples}:{nav:m.label,samples:[]})}));
 const schema=models.map(m=>'CREATE TABLE IF NOT EXISTS custom_'+m.id+' (\n  id '+(pg?'SERIAL':'INTEGER')+' PRIMARY KEY, owner TEXT NOT NULL, payload TEXT NOT NULL,\n  parent_id INTEGER'+(m.parent?' REFERENCES custom_'+m.parent+'(id) ON DELETE RESTRICT':'')+', example INTEGER, UNIQUE(owner,example)\n);').join('\n');
 files.set(folder+'/records.sql',schema+'\n');
 files.set(folder+'/records.json',JSON.stringify(models,null,2)+'\n');
 files.set(folder+'/records.mjs',recordServer);
 files.set(folder+'/records.js',recordClient);
 files.set(entry,"import {attachRecords} from './records.mjs';\n"+source.replace(marker,marker+'\n  '+(pg?'await attachRecords(app,pool,true);':'attachRecords(app,database,false);')));
 files.set('index.html',files.get('index.html').replace('<div id="root">','<div id="records"></div><script type="module" src="/'+folder+'/records.js"></script><div id="root">'));
 files.set('project-theme.css',files.get('project-theme.css')+'\n#records{padding:1rem 6%;overflow:auto;background:'+(plan.dark?'#182438;color:white':'white;color:#142743')+'}#records form,#records label{display:flex;gap:.6rem;flex-wrap:wrap}#records form{align-items:end}#records label{flex-direction:column}#records :is(td,th,summary,button,input,select){padding:.65rem}#records summary{cursor:pointer;font-weight:bold}#records table{width:100%;text-align:left}#records td{overflow-wrap:anywhere}');
 files.set('README.md',files.get('README.md')+'\n## Custom records\nOpen the records panel after startup and select Load examples to insert editable rows once per account. Record tables are separate from the starter workflow. Back up the database before changing fields.\n');
}
