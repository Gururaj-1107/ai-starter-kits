export function suggest(configurations,current,ref){
  const active=current.features||[];
  const removing=active.includes(ref);
  const candidates=configurations.filter(c=>Boolean(c.features?.includes(ref))!==removing).map(c=>{
    const added=(c.features||[]).filter(f=>!active.includes(f));
    const removed=active.filter(f=>!c.features?.includes(f));
    const modules=Object.keys(current.modules).filter(k=>current.modules[k]!==c.modules[k]);
    return {c,added,removed,modules,cost:modules.length*100+removed.length*10+added.length};
  });
  return candidates.sort((a,b)=>a.cost-b.cost)[0];
}

export function changes(before,after){
  const files=[];
  for(const p of new Set([...before.keys(),...after.keys()])){
    if(before.get(p)===after.get(p))continue;
    const kind=/\.sql$/.test(p)?'Schema':/test|check/.test(p)?'Tests':/README|compose|env|Docker/.test(p)?'Setup':'File';
    files.push([kind,!before.has(p)?'Added':!after.has(p)?'Removed':'Changed',p]);
  }
  function deps(map){
    const pkg=JSON.parse(map.get('package.json')||'{}');
    return {...pkg.dependencies,...pkg.devDependencies};
  }
  const a=deps(before),b=deps(after);
  for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
    if(a[key]!==b[key])files.push(['Dependency',!b[key]?'Removed':a[key]?'Changed':'Added',key+' '+(a[key]||'none')+' → '+(b[key]||'none')]);
  }
  return files;
}
