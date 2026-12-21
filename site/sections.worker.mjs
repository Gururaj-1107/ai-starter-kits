import {analyzeSections} from './sections.mjs';
self.onmessage=({data})=>{
 try{self.postMessage(analyzeSections(...data))}
 catch{self.postMessage({error:true})}
};
