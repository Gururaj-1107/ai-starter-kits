const words = s=>s.toLowerCase().match(/[a-z0-9]+/g)??[];
const alias=new Map(Object.entries({golang:'go',typescript:'react',javascript:'react',nodejs:'react',postgres:'postgresql',jdk:'java'}));
const token=/\b(python|java|go|golang|jdk|react|javascript|typescript|nodejs|sqlite|postgresql|postgres|streamlit|duckdb|fastapi|flask|spring|polars|ruby|rust|php)\b/gi;
function constraints(text){
 text=text.split(' · Optional ')[0];
 const groups=[], banned=[];
 let previous=-1, excluding=false;
 for(const match of text.matchAll(token)){
  const key=match[0].toLowerCase();
  const gap=text.slice(previous<0?0:previous,match.index);
  const exclude=/\b(no|without|avoid|except|exclude|excluding|not)\s*$/i.test(gap)||
   excluding&&/^\s*(?:,|and|or|\/)\s*$/i.test(gap);
  if(!exclude&&key==='go'&&match[0]!=='Go'&&!/\b(using|in|with|require|language|prefer|or)\s+$/i.test(gap)&&!/^go (cli|server|api|webhook|worker|queue)/i.test(text))continue;
  const name=alias.get(key)??key;
  excluding=exclude;
  if(exclude)banned.push(name);
  else if(groups.length&&/^\s*(or|\/)\s*$/i.test(gap))groups.at(-1).push(name);
  else groups.push([name]);
  previous=match.index+match[0].length;
 }
 return {groups,banned};
}
export function constrained(brief){
 return constraints(brief).groups.some(g=>g.some(w=>!['sqlite','postgresql','react'].includes(w)));
}
export function fit(brief,item) {
 brief=brief.split(' · Optional ')[0];
 const portable=Boolean(item.runtime);
 const stack=words(item.stack).map(w=>alias.get(w)||w);
 const {groups,banned}=constraints(brief);
 const docker=portable?item.runtime.includes('Docker'):item.stack.includes('postgres');
 const noDocker=/\b(no|without|avoid|exclude|excluding)\s+docker\b|docker[- ]free/i.test(brief);
 const requireDocker=/\b(require|requires|with|using|must use)\s+docker\b/i.test(brief);
 const supportsDocker=portable?docker:item.configurations.some(c=>c.modules.deployment.startsWith('docker'));
 const allowed=!(requireDocker&&(!supportsDocker||noDocker))&&groups.every(g=>g.some(w=>stack.includes(w)))&&!banned.some(w=>stack.includes(w))&&!(docker&&noDocker);
 const keys=new Set(words([item.name,item.workflow,item.domain,item.keywords].flat().join(' ')));
 const hits=[...new Set(words(brief).filter(w=>w.length>2&&keys.has(w)&&!['the','and','for','with','app','project','from','data','local'].includes(w)))];
 const gaps=['authentication','login','chatbot','payments','email','notifications','dashboard','export'].filter(w=>words(brief).includes(w)&&!keys.has(w));
 const short=/\b(beginner|solo|6 hours|12 hours|hackathon)\b/i.test(brief);
 return {allowed,hits,gaps,noDocker,requireDocker,constrained:!!groups.length||!!banned.length||noDocker||requireDocker,
  score:hits.length*3+Number(brief.toLowerCase().includes(item.name.toLowerCase()))*40+
  Number(portable&&groups.length>0)*3+Number(short&&!docker&&hits.length>0)};
}
