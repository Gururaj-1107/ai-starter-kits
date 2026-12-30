export const goals={
 'Add feature':'Implement the reviewed feature only. Preserve existing workflows.',
 'Fix bug':'Reproduce the reported fault with a regression test before fixing it.',
 'UI':'Focus on the interface, keyboard access and narrow screens. Preserve API contracts.',
 'Database':'Review migrations and persistence. Preserve existing data and test rollback.',
 'Tests':'Add missing test coverage without changing production behavior.',
 'Continue':'Check PROJECT_MEMORY.md for evidence and resume the first unverified step.'
};
export const modes=['References','Selected files','Excerpts','Continuation','All eligible source'];
export function contextOptions(files,paths,sources,goal,agent){
  const task=files.get('NEXT_TASK.md');
  const instructions=[agent==='Generic'?'':agent+' · Respect repository instructions.',
    'Read PROJECT.md and AGENTS.md. Use ACCEPTANCE_CRITERIA.md to verify your work.',goals[goal],task].filter(Boolean).join('\n\n');
  const code=path=>'\n\nFile '+path+'\n'+files.get(path);
  const words=new Set((goal+' '+task).toLowerCase().match(/[a-z]{5,}/g)||[]);
  const excerpts=paths.map(p=>{
    const lines=files.get(p).split('\n');
    const scores=lines.map(line=>(line.toLowerCase().match(/[a-z]{5,}/g)||[]).filter(x=>words.has(x)).length);
    const start=Math.max(0,scores.indexOf(scores.reduce((a,b)=>Math.max(a,b),0))-4),end=Math.min(start+14,lines.length);
    return '\n\nExcerpt '+p+' lines '+(start+1)+'–'+end+' of '+lines.length+'\n'+lines.slice(start,end).join('\n');
  });
  const ref=instructions+(paths.length?'\n\nStart with these files\n'+paths.join('\n'):'');
  return [ref,instructions+paths.map(code).join(''),instructions+excerpts.join(''),
    ref+'\n\nPrior verification notes\n'+files.get('PROJECT_MEMORY.md'),instructions+sources.map(code).join('')];
}
