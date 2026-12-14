// Share repeated presets and identity mappings only on the wire. The schema still validates the expanded manifest.
export function packCatalog(catalog){
 const modules=[],paths=[],discovery=[];
 const index=path=>{
  if(!paths.includes(path))paths.push(path);
  return paths.indexOf(path);
 };
 for(const template of catalog.templates){
  const filters=JSON.stringify(template.discovery);
  if(!discovery.includes(filters))discovery.push(filters);
  template.discovery=discovery.indexOf(filters);
  template.stack=index(template.stack);
  for(const config of template.configurations){
   config.lockfile=index(config.lockfile);
   const key=JSON.stringify(config.modules);
   if(!modules.includes(key)) modules.push(key);
   config.modules=modules.indexOf(key);
  }
  if(template.files)template.files=template.files.map(file=>file.source===file.output&&Object.keys(file).length===2?index(file.source):file);
  for(const group of Object.values(template.context||{})){
   for(const key of ['sources','tests'])if(group[key])group[key]=group[key].map(index);
  }
 }
 return {catalog,paths,discovery:discovery.map(value=>JSON.parse(value)),modules:modules.map(value=>JSON.parse(value))};
}
export function unpackCatalog({catalog,paths,modules,discovery}){
 for(const template of catalog.templates){
  template.discovery=structuredClone(discovery[template.discovery]);
  template.stack=paths[template.stack];
  for(const config of template.configurations){
   config.lockfile=paths[config.lockfile];
   config.modules={...modules[config.modules]};
  }
  if(template.files)template.files=template.files.map(file=>typeof file==='number'?{source:paths[file],output:paths[file]}:file);
  for(const group of Object.values(template.context||{})){
   for(const key of ['sources','tests'])if(group[key])group[key]=group[key].map(i=>paths[i]);
  }
 }
 return catalog;
}
