import {analyze,recommendFiles} from './analysis.mjs';
import {inspectArchive} from './project-import.mjs';
import {sha256} from './project-version.mjs';

self.onmessage=async({data})=>{
  try{
    const {files,snapshot,changes,task,context,mode,budget}=data;
    if(snapshot){
      const second=inspectArchive(new Uint8Array(snapshot));
      const rows=[];
      for(const path of new Set([...files.keys(),...second.keys()])){
        const state=!files.has(path)?'added':!second.has(path)?'removed':
          await sha256(files.get(path))!==await sha256(second.get(path))?'modified':null;
        if(state)rows.push(state+' '+path);
      }
      self.postMessage({rows});
    }else{
      const graph=analyze(files,changes);
      const {ranked,selected}=recommendFiles(graph,task,context,mode,budget);
      self.postMessage({graph,ranked,selected,full:graph.full,warnings:graph.warnings,packages:graph.packages});
    }
  }catch{self.postMessage({error:'Analysis unavailable. Check archive limits or select context manually.'});}
};
