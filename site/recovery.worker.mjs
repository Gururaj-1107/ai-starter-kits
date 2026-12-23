import {recover,matchSource} from './recovery.mjs';
import {snapshot} from './task-review.mjs';
import {inspect} from './impact.mjs';
import {inspectArchive} from './project-import.mjs';
self.onmessage=async({data})=>{
 try{
  if(data.analyze){
   self.postMessage({current:await snapshot(data.analyze),graph:inspect(data.analyze)});
  }else if(data.source){
   const previous=await matchSource(inspectArchive(data.source),data.expected,data.root);
   self.postMessage({previous});
  }else{
   const {bytes}=await recover(data);
   self.postMessage({bytes},[bytes.buffer]);
  }
 }catch(e){self.postMessage({error:e.message})}
};
