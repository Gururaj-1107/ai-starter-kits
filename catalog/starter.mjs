import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createCatalog} from './engine.mjs';
import {composeProject,sourcePaths} from './compose.mjs';
import {reviewContext} from '../catalog/handoff.mjs';
import {projectSetup} from '../site/project-setup.mjs';
import {isSafeProjectPath} from './schema.mjs';

const [command,id,stack='sqlite']=process.argv.slice(2);
const read=p=>readFileSync(p,'utf8');
const manifest=createCatalog(JSON.parse(read('catalog/catalog.json')));
const template=manifest.templates.find(t=>t.id===id);
if(command==='create'){
  if(!/^[a-z][a-z0-9-]{2,45}$/.test(id??'')||!isSafeProjectPath(id)||existsSync(id)||template||!['postgres','sqlite'].includes(stack))
    throw Error('Provide an unused lowercase starter slug and sqlite or postgres.');
  const base=stack==='postgres'?'feedback-roadmap':'incident-status';
  const original=JSON.parse(read('catalog/catalog.json')).templates.find(t=>t.id===base);
  const draft=JSON.parse(JSON.stringify(original).replaceAll(base,id));
  draft.name=id;draft.description='Replace this example workflow before submitting.';draft.keywords=[id.replaceAll('-',' ')];
  mkdirSync(id);
  for(const {source} of original.files.filter(f=>f.source.startsWith(base+'/'))){
    const dest=source.replace(base,id);
    mkdirSync(dest.slice(0,dest.lastIndexOf('/')),{recursive:true});
    writeFileSync(dest,read(source).replaceAll(base,id),{flag:'wx'});
  }
  if(stack==='postgres')cpSync(base+'/demo.sql',id+'/demo.sql');
  writeFileSync(id+'/draft.json',JSON.stringify(draft,null,2)+'\n');
  console.log('Draft only. Follow CONTRIBUTING.md for registration, roles and tests.');
}else{
  if(id&&!template||!id&&command!=='validate')throw Error('Choose a registered starter ID.');
  const templates=template?[template]:manifest.templates;
  const sources=Object.fromEntries(sourcePaths(manifest,id).map(path=>[path,read(path)]));
  const report=[];
  for(const t of templates){
    for(const {id:configuration} of t.configurations){
      const resolved=manifest.resolve(configuration);
      const files=composeProject(manifest,sources,configuration);
      const setup=projectSetup(resolved);
      if(!setup.startup.length||!files.get('README.md').includes('npm test')||!files.get('LICENSE')||
        resolved.modules.some(m=>!m.provenance?.license||!m.provenance.source))throw Error(configuration+' lacks setup or license');
      for(const area of reviewContext(resolved))for(const path of [...area.sources,...area.tests])
        if(!files.has(path))throw Error(configuration+' missing '+path);
      const overlap=manifest.templates.filter(other=>other!==t&&other.keywords.some(word=>t.keywords.includes(word))).map(o=>o.id);
      report.push({configuration,files:files.size,overlap,...(command==='inspect'&&{setup,context:t.context,modules:resolved.configuration.modules})});
    }
  }
  if(command==='test'){
    const result=spawnSync(process.execPath,['--test','--test-name-pattern=^clean ZIP install and boot: ('+
      report.map(r=>r.configuration).join('|')+')$','site/export.test.mjs'],{stdio:'inherit'});
    process.exitCode=result.status??1;
  }else console.log(JSON.stringify({version:1,report},null,2));
}
