import {z} from 'zod';
export const stages=['discover','start','customize','export','resume'];
const seconds=z.number().int().nonnegative().max(86400);
const trial=z.strictObject({
 audience:z.enum(['Student','Hackathon participant','Developer']),
 kind:z.enum(['Simulation','Observed']),
 durations:z.strictObject(Object.fromEntries(stages.map(k=>[k,seconds.nullable()]))),
 outcome:z.enum(['Independent','Assisted','Blocked']),
 comprehension:z.enum(['Clear','Unsure','Unclear']),
 blocker:z.enum(['None','Discovery','Setup','Customization','Export','Resume','Prompt','Other']),
 usage:z.number().int().nonnegative().max(100000000).nullable()
}).refine(row=>row.outcome!=='Independent'||stages.every(k=>row.durations[k]!==null)&&row.blocker==='None');
export function trialResults(input){
 const rows=z.array(trial).max(6).parse(input);
 const observed=rows.filter(r=>r.kind==='Observed');
 const completed=observed.filter(r=>r.outcome==='Independent'&&Object.values(r.durations).reduce((a,b)=>a+b,0)<=900);
 return {version:1,observed:observed.length,simulations:rows.length-observed.length,independentWithin15Minutes:completed.length,
   reportedUsageCount:observed.filter(r=>r.usage!==null).length,
   blockers:observed.filter(r=>r.blocker!=='None').map(r=>r.blocker),rows};
}
