import {mismatches} from './coverage.mjs';
import {readChecks} from './checkpoints.mjs';
import {verifyEvidence} from './workspace-review.mjs';

export async function assess(opened,bytes){
 if(!bytes)return {status:[...opened.files.keys()].some(p=>/^RECOVERY_REPORT(?:-\d+)?\.json$/.test(p))?'Stale':'Unverified'};
 try{
  if(bytes.length>131072)throw Error();
  const kit=opened.standalone?.kit;
  if(kit){
   if(opened.standalone.legacy)throw Error();
   const status=await readChecks(kit,opened.files,bytes);
   const {version,hashes,checks}=JSON.parse(new TextDecoder().decode(bytes));
   return {status,version,checks,different:version===3&&status==='Stale'?await mismatches(opened.files,hashes):[]};
  }
  const report=await verifyEvidence(opened,new TextDecoder().decode(bytes));
  const checks=Object.entries(report.checks).map(([name,value])=>({name,passed:value==='pending'?null:value==='pass'}));
  const status=report.stale?'Stale':checks.some(c=>c.passed===false)?'Failed':checks.every(c=>c.passed)?'Passed':'Unverified';
  return {report,status,checks,version:report.version,different:report.different};
 }catch{return {status:'Invalid',report:null}}
}

export function nextAction(status){
 return ({
  Passed:'Run the sample workflow and confirm the expected result before marking a task complete.',
  Invalid:'Use a report from this exact project and configuration.',
  Failed:'Inspect the first failed check. Fix it before starting another feature.',
  Stale:'Files or dependencies changed. Re-run checks in your trusted working copy.',
  Unverified:'Follow README.md in a trusted checkout, then import the local verification report.'
 })[status];
}
