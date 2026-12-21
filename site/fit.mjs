const words = s=>s.toLowerCase().match(/[a-z0-9]+/g)??[];
const aliases={golang:'go',typescript:'react',javascript:'react',nodejs:'react',postgres:'postgresql',jdk:'java',fastapi:'fastapi'};
export function constrained(brief){
 return /\b(python|java|jdk|go|golang|fastapi|flask|streamlit|duckdb|polars|spring)\b/i.test(brief);
}
export function fit(brief,item) {
 const portable=Boolean(item.runtime);
 const stack=words(item.stack).map(w=>aliases[w]||w);
 if(!portable) stack.push('javascript','typescript','nodejs');
 const constraints=words(brief).map(w=>aliases[w]||w).filter(w=>['python','java','go','react','sqlite','postgresql','streamlit','duckdb','fastapi','flask','spring','polars'].includes(w));
 const docker=portable?item.runtime.includes('Docker'):item.stack.includes('postgres');
 const noDocker=/\b(no|without|avoid)\s+docker\b|docker[- ]free/i.test(brief);
 const requireDocker=/\b(require|requires|with|using|must use)\s+docker\b/i.test(brief);
 const allowed=!(requireDocker&&((portable&&!docker)||noDocker))&&constraints.every(w=>stack.includes(w)) && !(docker&&noDocker);
 const keys=new Set(words([item.name,item.workflow,item.domain,item.keywords].flat().join(' ')));
 const hits=[...new Set(words(brief).filter(w=>w.length>2&&keys.has(w)&&!['the','and','for','with','app','project','from','data','local'].includes(w)))];
 const gaps=['authentication','login','chatbot','payments','email','notifications','dashboard','export'].filter(w=>words(brief).includes(w)&&!keys.has(w));
 return {allowed,hits,gaps,noDocker,requireDocker,constrained:!!constraints.length||noDocker||requireDocker,
  score:hits.length*4+Number(brief.toLowerCase().includes(item.name.toLowerCase()))*40+
  Number(portable&&constraints.length>0)*2+Number(/beginner/i.test(brief)&&!docker)};
}
