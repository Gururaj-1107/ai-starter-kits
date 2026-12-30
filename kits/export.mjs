import {doctorScript} from './doctor-script.mjs';
import {addLaunchDocs} from '../catalog/launch.mjs';
import {verificationScript} from './verify-script.mjs';
export const launch = 'Open PROJECT.md and AGENTS.md. Implement only prompts/task-1.md. Run the listed checks and record actual results in PROJECT_MEMORY.md.';

export function commands(kit, windows) {
  const setup = kit.runtime.startsWith('Python') ? (windows
    ? ['py -3.13 -m venv .venv', '.venv\\Scripts\\python.exe -m pip install -r requirements.txt']
    : ['python3.13 -m venv .venv', '.venv/bin/python -m pip install -r requirements.txt']) : [];
  const python=windows?'.venv\\Scripts\\python.exe':'.venv/bin/python';
  return [...setup,kit.test,kit.run].join('\n').replace(/^python /gm,python+' ');
}

export function buildKit(kit, read, name='', task=kit.tasks[0], objective='') {
  const title=name.trim().replace(/[\p{Cc}\p{Cf}<>#\[\]\x60]/gu,' ').slice(0,80).trim()||kit.name;
  const goal=objective.trim()||kit.description;
  if(goal.length>240||/[\p{Cc}\p{Cf}]/u.test(goal))throw Error('Keep the objective on one line.');
  const [change,check,paths]=task;
  if (!change.trim()||!check.trim()||[change,check].some(v=>v.length>450||/[\p{Cc}\p{Cf}]/u.test(v))) throw Error('Use one short line each for the change and acceptance check.');
  const files=new Map(kit.files.map(file=>[file,read(kit.id+'/'+file)]));
  const put=(file,lines)=>files.set(file,lines.join('\n')+'\n');
  if(kit.files.some(file=>['requirements.txt','go.mod','pom.xml'].includes(file)))put('starterkit.json',[JSON.stringify({schemaVersion:2,slug:kit.id,version:'1.0.0',license:'MIT'},null,2)]);
  files.set('verify.py',verificationScript(kit));
  files.set('LICENSE',read('LICENSE'));
  const ignored=['calibratrack','stockbridge','seatflow','booking','returns','tracebatch','reservestock','parcelrelay','ledgercore','quotahub'].includes(kit.id)?['target/']:kit.id==='reconcile'?['*.parquet']:kit.storage.includes(' ')?[]:[kit.storage,kit.storage+'.*'];
  put('.gitignore',[...ignored,'verification.json','*.class','.venv/','__pycache__/','station-*.tmp','.env']);
  put('README.md',['# '+title,'',kit.description,'','## Run locally','',kit.runtime+' is required. Open a terminal in the extracted folder. Run the lines in order and stop if a check fails.',
    ...[true,false].flatMap(win=>['',win?'### Windows PowerShell':'### macOS and Linux','','~~~',commands(kit,win),'~~~']),
    '',kit.port?'Open http://127.0.0.1:'+kit.port+'/ and stop with Ctrl+C.':'Read the verification result in your terminal.',
    '',kit.sample,'','Use synthetic data. Storage: '+kit.storage+'. Stop before resetting local files. If setup fails check the runtime version and retry in a clean folder.',
    kit.port?'Single local operator only. Keep the server on loopback. No hosted services or paid keys needed.':'Store the manifest in a trusted location. Recreate it only after reviewing the changes.',
    '',kit.id==='charge'? 'Use unique anonymous tags of up to 16 letters, digits or hyphens. The station holds 100 tickets including active ones. Use a local filesystem supporting atomic moves.':kit.id==='solar'?'CSV uses UTF-8 and the sample header. Limit 5,000 rows and 256 KB. A new batch updates matching day and array pairs. Dependencies in requirements.txt retain their own licenses.':kit.design,
    '','## Optional local report','After setup, run python verify.py using Python 3.13 (inside the virtual environment for Python projects). Reopen the ZIP with verification.json to review the recorded checks. This runs local tests or builds only. Check the sample workflow separately. Never run untrusted code.', '', '## AI handoff','',launch]);
  put('PROJECT.md',['# '+title,'',kit.stack,'','Objective: '+goal,'',kit.description,'',kit.design,'','## Run and verify',kit.runtime+' — see README.md for setup and checks.', '', '## Files for this task',paths,'',kit.sample,'','Next task: prompts/task-1.md']);
  put('AGENTS.md',['# Working rules','Read PROJECT.md first. Keep the prebuilt workflows and tests. Treat imported data as untrusted. Do not read local data files or secrets. Work on the reviewed task only.','Follow README.md to run the tests. Report any unverified behavior.']);
  put('prompts/task-1.md',['# Requested change',change,'','## Start here',paths,'','## Acceptance check',check,'',kit.sample,'','Follow the test commands in README.md and add regression coverage.']);
  put('FIRST_PROMPT.md',[launch]);
  put('NEXT_TASK.md',['# Next task',launch,change,check]);
  files.set('doctor.py',doctorScript(kit));
  addLaunchDocs(files,{kit});
  put('TASKS.md',['# Selected',change,check,'','# Later',...kit.tasks.filter(t=>t!==task).map(t=>'- '+t[0]+' - '+t[1])]);
  put('ARCHITECTURE.md',['# '+title,kit.stack,kit.design,'','Storage · '+kit.storage,'','## Project files',...kit.files.map(p=>'- '+p)]);
  put('ACCEPTANCE_CRITERIA.md',['# Review checklist','- [ ] '+check,'- [ ] '+kit.sample,'- [ ] Run the README checks. Cover one invalid input and verify stored data after restart.','- [ ] Record evidence or failures in PROJECT_MEMORY.md.']);
  put('PROJECT_MEMORY.md',['# Verification log','No local checks reported yet. Record changes, commands, outcomes and next steps.']);
  put('CONTEXT_INDEX.json',[JSON.stringify({version:1,kit:kit.id,stack:kit.stack,acceptance:'ACCEPTANCE_CRITERIA.md',architecture:'ARCHITECTURE.md',task:'prompts/task-1.md',sources:kit.files},null,2)]);
  if([...files.values()].some(v=>typeof v!=='string'||!v.trim()))throw Error('Missing starter files. Reload and retry.');
  return files;
}
