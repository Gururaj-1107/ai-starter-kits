import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {startCommunityPreview} from './community-preview.mjs';
export function localCredentials(web,env={}){
 const callback='http://localhost:4182/api/auth/callback/google';
 if(!Array.isArray(web?.redirect_uris)||!web.redirect_uris.includes(callback))
   throw Error('Register this exact Google Web redirect URI: '+callback);
 if(web.redirect_uris.some(uri=>uri!==callback)||
    (web.javascript_origins!==undefined&&(!Array.isArray(web.javascript_origins)||
     web.javascript_origins.some(origin=>origin!=='http://localhost:4182'))))
   throw Error('Use a dedicated localhost client. Keep production and staging registrations separate.');
 if(typeof web.client_id!=='string'||!/^[-\w]+\.apps\.googleusercontent\.com$/.test(web.client_id)||
    typeof web.client_secret!=='string'||!web.client_secret.trim())
   throw Error('Download the complete Google Web client JSON. Never paste credentials into a prompt.');
 if(Boolean(env.LOCAL_GITHUB_CLIENT_ID)!==Boolean(env.LOCAL_GITHUB_CLIENT_SECRET))
   throw Error('Provide both local GitHub settings or remove both to test Google alone.');
 const result={GOOGLE_CLIENT_ID:web.client_id,GOOGLE_CLIENT_SECRET:web.client_secret};
 if(env.LOCAL_GITHUB_CLIENT_ID&&env.LOCAL_GITHUB_CLIENT_SECRET)
  Object.assign(result,{GITHUB_CLIENT_ID:env.LOCAL_GITHUB_CLIENT_ID,GITHUB_CLIENT_SECRET:env.LOCAL_GITHUB_CLIENT_SECRET});
 return result;
}
async function configuredClient(){
 let web;
 try{({web}=JSON.parse(await readFile(new URL('./.dev.vars.google.json',import.meta.url),'utf8')))}
 catch{throw Error('Missing or invalid worker/.dev.vars.google.json. See docs/STUDIO_5.md.')}
 const file=new URL('./.dev.vars.github.json',import.meta.url);
 if(!existsSync(file)||process.env.LOCAL_GITHUB_CLIENT_ID||process.env.LOCAL_GITHUB_CLIENT_SECRET)
   return localCredentials(web,process.env);
 let client;
 try{client=JSON.parse(await readFile(file,'utf8'))}
 catch{throw Error('Invalid worker/.dev.vars.github.json. See docs/ACCOUNT_RELEASE.md.')}
 if(![client?.client_id,client?.client_secret].every(v=>typeof v==='string'&&v.trim()))
   throw Error('Missing GitHub local client_id or client_secret.');
 return localCredentials(web,{LOCAL_GITHUB_CLIENT_ID:client.client_id.trim(),LOCAL_GITHUB_CLIENT_SECRET:client.client_secret.trim()});
}
if(import.meta.main){
  const full=process.argv.includes('--full');
  const previews=[];
  try{
    if(!full || existsSync(new URL('./.dev.vars.google.json',import.meta.url))){
      try{
        const oauth=await configuredClient();
        if(process.argv.includes('--check')){
          console.log('Configured locally: Google'+(oauth.GITHUB_CLIENT_ID?' and GitHub':' only')+'. Run npm run preview:oauth for consent testing.');
          process.exit(0);
        }
        const preview=await startCommunityPreview({port:4182,repositories:true,oauth});
        previews.push(preview);
        console.log('Local OAuth login at '+preview.origin+'/login/');
      }catch(error){
        if(!full)throw error;
        console.warn('Using sample accounts. The optional local OAuth preview is unavailable.');
      }
    }
    if(full){
      const sample=await startCommunityPreview({port:4181,repositories:true,uploads:true,googleAvailable:previews.length>0});
      previews.push(sample);
      for (const path of ['/', '/api/auth/get-session']) {
        const response=await fetch(sample.origin+path,{signal:AbortSignal.timeout(5000)});
        if(!response.ok)throw Error('Preview startup failed for '+path+' ('+response.status+')');
      }
      console.log('Local full-stack preview at '+sample.origin+'/');
    }
    await new Promise(resolve=>process.once('SIGINT',resolve));
  }catch(error){
    if(error.code!=='EADDRINUSE')throw error;
    console.error('Preview port '+error.port+' is already in use. Close the previous preview before restarting.');
    process.exitCode=1;
  }finally{
    await Promise.all(previews.map(server=>server.close()));
  }
}
