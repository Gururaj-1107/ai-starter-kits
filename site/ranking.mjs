const words=s=>new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter(x=>x.length>2));
export function recommendFiles(graph,task,context={},mode='Balanced',budget=4000){
  const terms=words(task);
  const ranked=graph.nodes.map(n=>{
    const reasons=[];
    let score=0;
    function add(points,why){score+=points;reasons.push(why);}
    if(context.sources?.includes(n.path))add(7,'workflow');
    if(context.tests?.includes(n.path))add(8,'workflow test');
    if(graph.changed.includes(n.path))add(6,'edited');
    else if(graph.affected.includes(n.path))add(3,'affected');
    const matches=[...words([n.kind,n.path,...n.routes].join(' '))].filter(t=>terms.has(t));
    if(matches.length)add(10*matches.length,matches.join(', '));
    if((terms.has('database')||terms.has('schema'))&&n.kind==='migration')add(12,'schema');
    if((terms.has('permissions')||terms.has('authentication'))&&n.kind==='auth')add(12,'access');
    if(terms.has('permissions')&&/roles[.]/.test(n.path))add(10,'role definitions');
    if(terms.has('test')&&n.kind==='test')add(5,'verification');
    return {...n,score,reasons};
  });
  const direct=new Set(ranked.filter(n=>n.score>=6).flatMap(n=>n.edges));
  for(const n of ranked)if(direct.has(n.path)){n.score+=5;n.reasons.push('direct dependency');}
  ranked.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path,'en'));
  let left=budget-500;
  const selected=[];
  for(const n of ranked){
    if(!n.score)n.skip='outside scope';
    else if(selected.length>=({Minimal:1,Balanced:2,Extended:3,Custom:0}[mode]))n.skip='selection limit';
    else if(n.tokens>left)n.skip='budget';
    else {left-=n.tokens;selected.push({path:n.path,mode:'excerpt'});}
  }
  return {ranked,selected};
}
