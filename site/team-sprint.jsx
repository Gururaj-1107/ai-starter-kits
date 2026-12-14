import React,{useState} from 'react';
import {downloadArchive} from './archive.mjs';

export function sprintPlan({team,plan},hours,size,level){
 const people=Array.from({length:size},(_,i)=>'Member '+(i+1));
 const slots=new Map(),available=new Map(),cutoff=hours*.7;
 const tasks=team.map(t=>{
   const owner=t.owner==='Unassigned'?people.slice().sort((a,b)=>(available.get(a)??0)-(available.get(b)??0))[0]:t.owner;
   const start=Math.max(hours*.1,available.get(owner)??0,...t.prerequisites.map(id=>slots.get(id)??cutoff));
   const end=start+(level==='Learning'?4:level==='Experienced'?1.5:2.5);
   slots.set(t.id,end);available.set(owner,end);
   return {...t,start,end,owner,deferred:end>cutoff};
 });
 const hour=h=>Number(h.toFixed(1));
 const lines=['# '+plan.name+' / '+hours+' hour sprint',level+' ? '+size+' contributors ? '+plan.configuration,
 'Planning estimates only. Review assignments and time before starting.',
 '## Setup through hour '+hour(hours*.1),'Run the starter and record its first successful workflow.',
 '## Core work through hour '+hour(cutoff)];
 for(const task of tasks){
   lines.push('### '+task.id+' / '+task.owner+' / '+(task.deferred?'Defer':'hours '+hour(task.start)+' to '+hour(task.end)),
    '    '+task.text,'Branch work/'+plan.slug+'-'+task.id,'Requires '+(task.prerequisites.join(', ')||'setup'),
    'Open '+task.path+' with CONTEXT_INDEX.json. Read only the mapped files for this task.',
    ...task.checks.map(check=>'- [ ] '+check));
 }
 lines.push('## Integrate and test through hour '+hour(hours*.9),'Merge in dependency order. Run the exported build, tests and verify commands. Check persistence after restart.',
 '## Demonstration and presentation','Show the problem, working starter baseline, your original changes and evidence. Disclose unfinished tasks.',
 '## Defense questions','How does '+plan.configuration+' persist records? Which validations belong on the server?',
 ...tasks.map(t=>'How did you verify '+t.id+' without breaking its prerequisites?'),
 '## Submission','Include README, architecture, setup steps, license, contributor credits and a short recording. Remove credentials.');
 return lines.join('\n');
}

export default function Sprint({result}){
 const [hours,setHours]=useState(24),[size,setSize]=useState(3),[level,setLevel]=useState('Intermediate');
 const text=sprintPlan(result,hours,size,level);
 return <details className="arc-block"><summary>Hackathon and coursework planner</summary>
 <p>Uses reviewed tasks and existing assignments. Schedule estimates assume one contributor per task.</p>
 <div className="arc-grid">
 <label>Time available<select value={hours} onChange={e=>setHours(+e.target.value)}>{[6,12,24,36,48,72,120].map(n=><option value={n} key={n}>{n} hours</option>)}</select></label>
 <label>Team size<select value={size} onChange={e=>setSize(+e.target.value)}>{[1,2,3,4,5,6,7,8].map(n=><option key={n}>{n}</option>)}</select></label>
 <label>Experience<select value={level} onChange={e=>setLevel(e.target.value)}>{['Learning','Intermediate','Experienced'].map(l=><option key={l}>{l}</option>)}</select></label>
 </div>
 <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{text}</pre>
 <button onClick={()=>downloadArchive(text,result.plan.slug+'-sprint.md','text/markdown')}>Download sprint plan</button>
 </details>;
}
