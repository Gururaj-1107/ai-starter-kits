import {z} from 'zod';

export const modes=['scratch','starter','optimized','continued'];
const allModes=[...modes,'repair'];
const keys=['pair','mode','task','model','agent','environment','checks','passed','input','output','cached','retries','seconds'];
export const worksheet=[keys.join(','),...allModes.map(mode=>'1,'+mode+',,,,,,,,,,,')].join('\n');
const label=z.string().trim().min(1).max(120);
const count=z.number().int().nonnegative().max(1e10);
const schema=z.array(z.strictObject({
  pair:label,mode:z.enum(allModes),task:label,model:label,agent:label,environment:label,checks:label,
  passed:z.literal(true),input:count.positive(),output:count,cached:count.nullable(),retries:count,seconds:count.positive()
})).min(4).max(250);

function csvRow(line){
  const fields=line.split(',');
  if(fields.length!==keys.length||fields[7]!=='true')throw Error();
  return Object.fromEntries(keys.map((key,i)=>{
    const value=fields[i];
    if(i<8)return [key,i===7?true:value];
    if(key==='cached'&&!value)return [key,null];
    if(!/^\d+$/.test(value))throw Error();
    return [key,Number(value)];
  }));
}

export function compareRuns(source){
  const invalid=Error('Use the worksheet or JSON. Each ID needs four successful modes plus optional repair across all groups with matching task, model, agent, environment and checks. Include cached tokens in input.');
  if(typeof source!=='string'||source.length>65536)throw invalid;
  let rows;
  try{
    const [header,...lines]=source.trim().split(/\r?\n/);
    rows=schema.parse(header===keys.join(',')?lines.map(csvRow):JSON.parse(source));
  }catch{throw invalid}
  const ids=new Set(rows.map(row=>row.pair));
  const expected=rows.some(r=>r.mode==='repair')?allModes:modes;
  if(ids.size>50)throw invalid;
  for(const id of ids){
    const group=rows.filter(row=>row.pair===id);
    if(group.length!==expected.length||new Set(group.map(r=>r.mode)).size!==expected.length||
      group.some(r=>r.cached>r.input||keys.slice(2,7).some(k=>r[k]!==group[0][k])))throw invalid;
  }
  const sum=(mode,key)=>rows.filter(r=>r.mode===mode).reduce((n,r)=>n===null||r[key]===null?null:n+r[key],0);
  const metrics=expected.map(mode=>{
    const counts=Object.fromEntries(keys.slice(8).map(key=>[key,sum(mode,key)]));
    return {mode,...counts,total:counts.input+counts.output};
  });
  return {groups:ids.size,metrics:metrics.map(r=>({...r,change:(100*(r.total/metrics[0].total-1)).toFixed(1)}))};
}

export function summarize(rows){
  if(!rows.length)return null;
  const expected=rows.reduce((sum,row)=>sum+row.manual.length,0);
  const missing=rows.reduce((sum,row)=>sum+row.missing.length,0);
  const sorted=rows.map(r=>r.reduction).sort((a,b)=>a-b);
  const mid=sorted.length/2;
  return {median:(sorted[Math.floor(mid)]+sorted[Math.ceil(mid)-1])/2,
    coverage:Math.round(100*(1-missing/expected)),within:rows.filter(row=>row.withinBudget).length};
}
