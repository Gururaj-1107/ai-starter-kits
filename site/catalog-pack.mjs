// Share repeated presets and identity mappings only on the wire. The schema still validates the expanded manifest.
export function packCatalog(catalog){
 const modules=[];
 for(const template of catalog.templates){
  for(const config of template.configurations){
   const key=JSON.stringify(config.modules);
   if(!modules.includes(key)) modules.push(key);
   config.modules=modules.indexOf(key);
  }
  if(template.files)template.files=template.files.map(file=>file.source===file.output&&Object.keys(file).length===2?file.source:file);
 }
 return {catalog,modules:modules.map(value=>JSON.parse(value))};
}
export function unpackCatalog({catalog,modules}){
 for(const template of catalog.templates){
  for(const config of template.configurations)config.modules={...modules[config.modules]};
  if(template.files)template.files=template.files.map(file=>typeof file==='string'?{source:file,output:file}:file);
 }
 return catalog;
}
