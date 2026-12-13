import {z} from 'zod';
const keys=['pair','mode','task','model','agent','environment','checks','passed','input','output'];
export const usageExample=[keys.join(','),'1,scratch,Filter,M,A,Node24,Suite1,true,2000,700','1,starter,Filter,M,A,Node24,Suite1,true,950,300'].join('\n');
const label=z.string().trim().min(1).max(120);
const number=z.number().int().min(0).max(1e10);
const schema=z.array(z.strictObject({
  pair:label,mode:z.enum(['scratch','starter']),task:label,model:label,agent:label,environment:label,checks:label,
  passed:z.boolean(),input:number,output:number
})).min(2).max(200);
export function compareUsage(source){
  if(source.length>65536)throw new Error('Report too large.');
  const error=new Error('Use JSON rows or the simple CSV format shown. Include one matching pair of successful runs per ID.');
  let rows;
  try{
    const [header,...lines]=source.trim().split(/\r?\n/);
    rows=schema.parse(header===keys.join(',')?lines.map(line=>{
      const fields=line.split(',');
      if(fields.length!==keys.length||!/^true$|^false$/.test(fields[7])||!fields.slice(8).every(v=>/^\d+$/.test(v)))throw error;
      return Object.fromEntries(keys.map((key,i)=>[key,i===7?fields[i]==='true':i>=8?Number(fields[i]):fields[i]]));
    }):JSON.parse(source));
  }catch{throw error;}
  const pairs=new Set(rows.map(r=>r.pair));
  const totals={scratch:[0,0],starter:[0,0]};
  for(const id of pairs){
    const group=rows.filter(r=>r.pair===id);
    if(group.length!==2||group[0].mode===group[1].mode||keys.slice(2,7).some(k=>group[0][k]!==group[1][k])
      ||group.some(r=>!r.passed||!r.input))throw error;
    for(const r of group){totals[r.mode][0]+=r.input;totals[r.mode][1]+=r.output;}
  }
  const total=a=>a[0]+a[1];
  const delta=100*(total(totals.starter)/total(totals.scratch)-1);
  return pairs.size+' matched pair(s). Reported input + output tokens. Scratch '+totals.scratch.join(' + ')+
    '. Starter '+totals.starter.join(' + ')+'. Combined change '+delta.toFixed(1)+'%. User-supplied counts, excluding unreported usage.';
}
