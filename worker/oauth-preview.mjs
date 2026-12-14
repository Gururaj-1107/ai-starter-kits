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
 return localCredentials(web,process.env);
}
if(import.meta.main){
  const full=process.argv.includes('--full');
  const previews=[];
  try{
    if(!full || existsSync(new URL('./.dev.vars.google.json',import.meta.url))){
      try{
        const oauth=await configuredClient();
        if(process.argv.includes('--check')){
          console.log('Local OAuth configuration is valid. Consent has not been tested. Run npm run preview:oauth.');
          process.exit(0);
        }
        const preview=await startCommunityPreview({port:4182,repositories:true,oauth});
        previews.push(preview);
        console.log('Local OAuth login at '+preview.origin+'/login/');
      }catch(error){
        if(!full)throw error;
        console.warn('Google preview unavailable. Run npm run check:oauth and check port 4182.');
      }
    }
    if(full){
      const sample=await startCommunityPreview({port:4181,repositories:true,googleAvailable:previews.length>0});
      previews.push(sample);
      console.log('Local full-stack preview at '+sample.origin+'/');
    }
    await new Promise(resolve=>process.once('SIGINT',resolve));
  }finally{
    await Promise.all(previews.map(server=>server.close()));
  }
}
