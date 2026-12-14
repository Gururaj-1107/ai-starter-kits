// Share repeated presets and identity mappings only on the wire. The schema still validates the expanded manifest.
export function packCatalog(catalog){
 const modules=[],paths=[];
 const index=path=>{
  if(!paths.includes(path))paths.push(path);
  return paths.indexOf(path);
 };
 for(const template of catalog.templates){
  for(const config of template.configurations){
   const key=JSON.stringify(config.modules);
   if(!modules.includes(key)) modules.push(key);
   config.modules=modules.indexOf(key);
  }
  if(template.files)template.files=template.files.map(file=>file.source===file.output&&Object.keys(file).length===2?index(file.source):file);
  for(const group of Object.values(template.context||{})){
   for(const key of ['sources','tests'])if(group[key])group[key]=group[key].map(index);
  }
 }
 return {catalog,paths,modules:modules.map(value=>JSON.parse(value))};
}
export function unpackCatalog({catalog,paths,modules}){
 for(const template of catalog.templates){
  for(const config of template.configurations)config.modules={...modules[config.modules]};
  if(template.files)template.files=template.files.map(file=>typeof file==='number'?{source:paths[file],output:paths[file]}:file);
  for(const group of Object.values(template.context||{})){
   for(const key of ['sources','tests'])if(group[key])group[key]=group[key].map(i=>paths[i]);
  }
 }
 return catalog;
}
