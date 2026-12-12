import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createCatalog} from './engine.mjs';
import {isSafeProjectPath} from './schema.mjs';
import {composeProject,sourcePaths} from './compose.mjs';

const [command,id,host]=process.argv.slice(2);
const read=path=>readFileSync(path,'utf8');
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json')));
const features=catalog.features.filter(f=>!id||f.id===id);
if(command==='create'){
  const template=catalog.templates.find(t=>t.id===host);
  if(!template||template.stack!=='react-express-sqlite'||!isSafeProjectPath(id??'')||
    !/^[a-z][a-z0-9-]{2,38}$/.test(id)||features.length||existsSync('features/'+id+'.mjs'))
    throw Error('Choose a new feature ID and an existing SQLite host starter.');
  const path='features/'+id+'.mjs';
  const draft={schemaVersion:1,id,version:'1.0.0',label:id,provides:[id],requires:['http-api'],conflicts:[],
    compatible:[host+'@'+template.version],files:[{source:path,output:path}],route:'/api/features/'+id,
    migrations:[],component:'features/panel.tsx',tests:['features/check.mjs'],license:'MIT'};
  writeFileSync('features/'+id+'.draft.json',JSON.stringify(draft,null,2)+'\n',{flag:'wx'});
  console.log('Draft manifest only. Implement and test the workflow before registration.');
}else{
  if(!features.length||!['inspect','validate','test'].includes(command))throw Error('Select an existing feature.');
  const sources=Object.fromEntries(sourcePaths(catalog).map(path=>[path,read(path)]));
  const presets=new Set();
  for(const feature of features){
    const configs=[];
    for(const template of catalog.templates)for(const {id} of template.configurations){
      if(!catalog.resolve(id).features.includes(feature))continue;
      const files=composeProject(catalog,sources,id);
      if(!files.get('features/'+feature.id+'.mjs').includes(feature.route)
        ||![feature.component,...feature.tests,...feature.migrations].every(path=>files.has(path)))
        throw Error('Missing exported feature contract '+id);
      configs.push(id);presets.add(id);
    }
    if(!feature.compatible.every(ref=>configs.some(key=>catalog.resolve(key).template.id===ref.split('@')[0])))
      throw Error('Every compatible host needs a preset.');
    console.log(JSON.stringify({feature:command==='inspect'?feature:feature.id,configs}));
  }
  if(command==='test'){
    const check=spawnSync(process.execPath,['--test','--test-name-pattern=^clean ZIP install and boot: ('+[...presets].join('|')+')$','site/export.test.mjs'],{stdio:'inherit'});
    process.exitCode=check.status??1;
  }
}
