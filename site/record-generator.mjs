import {recordSchema} from './record-schema.mjs';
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
 if(models[0].fields.some(f=>f.unique&&f.sample!=null)&&s.samples.length>1)throw Error('Use one example row when seeding a unique field.');
 const schema=recordSchema(models,pg);
 files.set('RECORD_SCHEMA.md','# Custom record tables\n\nNew databases only. Back up existing data before importing changes. Compare the SQL with your current database. Existing tables are never rebuilt automatically.\n\n'+models.map(m=>'## '+m.id+'\n'+m.fields.map(f=>'- '+f.id+' / '+f.type+(f.required?' required':' optional')).join('\n')).join('\n\n')+'\n\n```sql\n'+schema+'\n```\n');
 files.set(folder+'/records.sql',schema+'\n');
 files.set(folder+'/records.json',JSON.stringify(models,null,2)+'\n');
 files.set(folder+'/records.mjs',recordServer);
 files.set(folder+'/records.js',recordClient);
 files.set(entry,"import {attachRecords} from './records.mjs';\n"+source.replace(marker,marker+'\n  '+(pg?'await attachRecords(app,pool,true);':'attachRecords(app,database,false);')));
 files.set('index.html',files.get('index.html').replace('<div id="root">','<div id="records"></div><script type="module" src="/'+folder+'/records.js"></script><div id="root">'));
 files.set('project-theme.css',files.get('project-theme.css')+'\n#records{padding:1rem 6%;overflow:auto;background:'+(plan.dark?'#182438;color:white':'white;color:#142743')+'}#records form,#records label{display:flex;gap:.6rem;flex-wrap:wrap}#records form{align-items:end}#records label{flex-direction:column}#records :is(td,th,summary,button,input,select){padding:.65rem}#records summary{cursor:pointer;font-weight:bold}#records table{width:100%;text-align:left}#records td{overflow-wrap:anywhere}');
 files.set('README.md',files.get('README.md')+'\n## Custom records\nOpen the records panel after startup and select Load examples to insert editable rows once per account. Record tables are separate from the starter workflow. Back up the database before changing fields.\n');
}
