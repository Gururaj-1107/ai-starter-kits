import {readFile} from 'node:fs/promises';
import {startCommunityPreview} from './community-preview.mjs';
export function localCredentials(web,env={}){
 if(!web?.redirect_uris?.includes('http://localhost:4182/api/auth/callback/google')||
 !web.client_id?.endsWith('.apps.googleusercontent.com')||!web.client_secret)
  throw Error('Use a Google Web client with the localhost callback in docs/STUDIO_5.md.');
 const result={GOOGLE_CLIENT_ID:web.client_id,GOOGLE_CLIENT_SECRET:web.client_secret};
 if(env.LOCAL_GITHUB_CLIENT_ID&&env.LOCAL_GITHUB_CLIENT_SECRET)
  Object.assign(result,{GITHUB_CLIENT_ID:env.LOCAL_GITHUB_CLIENT_ID,GITHUB_CLIENT_SECRET:env.LOCAL_GITHUB_CLIENT_SECRET});
 return result;
}
if(import.meta.main){
 let web;
 try{({web}=JSON.parse(await readFile(new URL('./.dev.vars.google.json',import.meta.url),'utf8')))}
 catch{throw Error('Missing or invalid worker/.dev.vars.google.json. See docs/STUDIO_5.md.')}
 const preview=await startCommunityPreview({port:4182,repositories:true,oauth:localCredentials(web,process.env)});
 console.log('Local OAuth login at '+preview.origin+'/login/');
 await new Promise(resolve=>process.once('SIGINT',resolve));
 await preview.close();
}
