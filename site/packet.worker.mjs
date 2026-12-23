import {measure} from './packet.mjs';
self.onmessage=e=>{try{self.postMessage(measure(e.data))}catch{self.postMessage({error:true})}};
