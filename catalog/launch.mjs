import {fixes, readReport} from './repairs.mjs';
import {projectSetup} from '../site/project-setup.mjs';

export const remedies={
 python:['Use Python 3.13 to create a fresh virtual environment.','requirements.txt'],
 venv:['Run the checker with the interpreter inside the project virtual environment.','requirements.txt'],
 packages:['Install the pinned packages with the interpreter shown in Prepare.','requirements.txt'],
 go:['Select the Go toolchain required by go.mod and retry.','go.mod'],
 module:['Restore go.mod from your original ZIP and check its module declaration.','go.mod'],
 java:['Install a JDK with java and javac version 17 or higher.','README.md'],
 maven:['Install Maven 3.9 or later and check mvn -version.','pom.xml'],
 docker:['Check docker info and docker compose version. Start the local Docker engine if needed.','compose.yaml'],
 postgres:['Check docker compose ps. Start the bundled database and wait for readiness.','compose.yaml'],
 storage:['Extract to a writable folder. Back up existing data before retrying.','README.md'],
 port:['Stop any previous instance using the application port before retrying.','README.md']
};
export function runtimeChecks(kit){
 const type=kit.runtime.split(' ')[0];
 return [...(type==='Python'?['python','venv','packages']:type==='Go'?['go','module']:
   ['java',...(kit.files.includes('pom.xml')?['maven','docker','postgres']:[])]),
   'storage',...(kit.port?['port']:[])];
}
export function parseSetup(text,guide){
 if(text.length>4096)throw Error();
 text=text.replace(/^\uFEFF/,'');
 const r=JSON.parse(text);
 if(guide.mode!=='standalone'){
  if(r.mode!==guide.mode||!Array.isArray(r.failures)||r.failures.some(code=>!guide.codes.includes(code)))throw Error();
  return readReport(text,guide.id);
 }
 if(!r||Object.keys(r).sort().join()!=='configuration,failures,mode,version'||r.configuration!==guide.id||
    r.mode!==guide.mode||r.version!==1||!Array.isArray(r.failures)||new Set(r.failures).size!==r.failures.length||
    r.failures.some(code=>!guide.codes.includes(code)))throw Error();
 return r;
}
export function remedy(guide,code){
 return guide.mode==='standalone'?remedies[code]:[fixes[code].help,fixes[code].files];
}
export function setupPrompt(guide,code){
 const [help,files]=remedy(guide,code);
 return ['Help with '+guide.id+' on '+guide.os+'. Only address the '+code+' check.',
  'Read START_HERE.md and inspect '+files+' as needed.',help,
  'Preserve existing data and unrelated changes. Never request secrets or print environment values.',
  'Explain the smallest correction. Recheck with '+guide.check+' and report what remains unverified.'].join('\n');
}
export function launchGuide({kit,resolved,os='Windows'}){
 const win=os==='Windows', id=kit?.id??resolved.configuration.id;
 const setup=kit?null:projectSetup(resolved);
 const mode=kit?'standalone':resolved.capabilities.includes('container-runtime')?'compose':'local';
 const venv=win?'.venv\\Scripts\\python.exe':'.venv/bin/python';
 const python=kit?.runtime.startsWith('Python');
 const interpreter=python?venv:win?'py -3.13':'python3';
 const tools=kit?kit.runtime+(python?'':' · Python 3.13 for optional reports'):setup.tools+(mode==='compose'?' and pinned Node for optional reports':'');
 const prepare=python?[(win?'py -3.13':'python3.13')+' -m venv .venv',venv+' -m pip install -r requirements.txt']:
  kit?(kit.files.includes('compose.yaml')?['docker compose up -d --wait']:[]):mode==='local'?['npm ci']:[];
 const env=setup?.environment??[];
 const configure=env.length?[(win?'Copy-Item .env.example .env -Confirm':'cp -i .env.example .env')]:[];
 const check=kit?interpreter+' -I doctor.py':'node doctor.mjs --json '+(win?'| Set-Content -Encoding utf8 ':'> ')+'SETUP_REPORT.json';
 const run=kit?[...kit.test.split('\n').filter(t=>!prepare.includes(t)),...kit.run.split('\n')].map(c=>c.replace(/^python /,venv+' ')):
  setup.startup.filter(c=>!prepare.includes(c));
 const verify=kit?interpreter+' verify.py':'npm run verify';
 const demoResults={
  tracker:'Create a task called Prepare demo first. Confirm the completed state survives reload.',
  'help-desk':'Confirm the reset guide is listed. Try an unrelated search and clear the filter.',
  inventory:'Confirm the destination balance increases. Try an invalid negative quantity.',
  'study-planner':'Confirm the session remains completed after reload.',
  'csv-review':'Confirm the corrected field appears after reopening the dataset.',
  'plant-care':'Check that completing care changes the next due date.',
  appointments:'Confirm your new booking appears and an occupied slot cannot be booked twice.',
  chat:'Verify the other signed-in account can read the message and reply.',
  'supplier-quotes':'Confirm the quote is linked to the correct request.',
  'print-jobs':'Confirm the new job is listed with the selected details.',
  'translation-review':'Confirm that the translation appears in the review queue.',
  incidents:'Confirm the updated status is shown after reload.',
  employees:'Confirm the new attendance entry is visible to the manager.',
  retail:'Check the order status after packing and shipping.',
  grocery:'Check the stock movement after the sale and delivery.'
 };
 const grant=setup?.steps.find(s=>s.id==='accounts')?.commands?.[0];
 const flow=kit?[kit.sample,kit.design]:[
  ...setup.steps.filter(s=>s.id==='accounts').map(s=>s.label),
  ...(grant?['Replace placeholders with your local test account IDs and required role.',grant]:[]),
  setup.sample,...(setup.seedCommand?[setup.seedCommand]:[]),
  ...setup.steps.filter(s=>/^(workflow-|result)/.test(s.id)).map(s=>s.label),
  ...(setup.workflow?[]:[resolved.template.presentation?.demo||resolved.template.description,demoResults[resolved.template.id]])];
 const url=kit&&!kit.port?'Inspect the terminal output.':'Open http://127.0.0.1:'+(kit?.port??3000)+'/ unless you changed the port.';
 const codes=kit?runtimeChecks(kit):[
  ...(mode==='local'?['node','dependencies',...(resolved.capabilities.includes('postgres-storage')?[]:['storage'])]:[]),
  ...((mode==='compose'||resolved.capabilities.includes('postgres-storage'))?['docker']:[]),
  'environment',...(env.includes('BETTER_AUTH_SECRET')?['secret']:[]),
  ...(env.includes('POSTGRES_PASSWORD')?['password']:[]),...(env.includes('DATABASE_URL')?['database']:[]),'port'];
 const pg=resolved?.capabilities.includes('postgres-storage');
 const verifyHelp=kit?'Use the same interpreter for verification. Go and Java reports need Python 3.13.':
  'Use the pinned Node runtime with host dependencies installed.'+(mode==='compose'?' Install host dependencies with npm ci first.':'')+(pg?' Start PostgreSQL again with docker compose up -d db for database tests and follow the README settings.':'');
 const stages=[
  ['Download','Extract a trusted ZIP. Open '+(win?'PowerShell':'Terminal')+' in the folder containing README.md. Keep the original copy.',[]],
  ['Prepare',tools+'. Check for missing tools before continuing. Commands should finish without errors.',prepare],
  ['Configure',env.length?'If .env is missing, copy the example. Set '+env.join(', ')+' locally as described in README.md. Never share values.':'Check storage permissions and keep existing data backed up.',configure],
  ['Run',url+' Wait until startup completes. Leave the terminal open while using the app.',run],
  ['Verify','Use FIRST_WORKFLOW.md to confirm the sample. '+verifyHelp+' A successful check writes verification.json. Review the results separately.',[verify]],
  ['Continue','Reopen your copy with verification.json in Continue project. Review NEXT_TASK.md and give your agent one ready task.',[]]
 ];
 return {id,mode,os,check,codes,stages,flow,verify,stop:kit&&!kit.port?'':mode==='compose'?'docker compose stop':'Ctrl+C'};
}
export function addLaunchDocs(files,options){
 const guides=['Windows','macOS','Linux'].map(os=>launchGuide({...options,os}));
 const g=guides[0];
 const block=lines=>lines.length?['~~~',...lines,'~~~']:[];
 const workflow=[...g.flow,'Confirm the expected result. Restart and recheck saved data. For read-only tools, repeat the example and compare the output.'];
 files.set('FIRST_WORKFLOW.md',['# First workflow','',...workflow.filter(Boolean).map(s=>'- '+s),'','Record any differences in PROJECT_MEMORY.md. Manual results are separate from automated checks.',''].join('\n'));
 files.set('START_HERE.md',['# First run',g.id,'Use the section for your system. Run only trusted code.',...guides.flatMap(x=>['','## '+x.os,...x.stages.flatMap(([name,help,commands],i)=>[
  '','### '+name,help,...block(commands),...(i===2?['Optional preflight before starting the app. Review SETUP_REPORT.json locally.',...block([x.check])]:[]),
  ...(i===3?['Try FIRST_WORKFLOW.md.'+(x.stop?' Stop the app before verification using '+x.stop+'.':'')]:[])])]),'','See TROUBLESHOOTING.md if a step fails.',''].join('\n'));
 files.set('TROUBLESHOOTING.md',['# Setup checks','Review SETUP_REPORT.json in Run & troubleshoot. Recheck after each fix. Never share .env, credentials or raw output.','',...g.codes.map(code=>'- '+code+' / '+remedy(g,code)[0]),'','If tests still fail, review the first error locally in Continue project.',''].join('\n'));
}
