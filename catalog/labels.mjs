// Exact UI text only. Never replace API paths, field names, SQL or stored enum values.
export const labels={
 'study-planner':['Assignments','Assignment title ','Add assignment','Study sessions','Schedule session'],
 'grant-tracker':['New grant application','Grant title ','Add application','Applications','Update application'],
 'hackathon-team':['Roster','Team name','Create team','Participant','Add milestone'],
 practice:['Problem collection','Topic','Add problem','Transfer problems','Topics to revisit'],
 construction:['Project budgets','Project','Create project','Milestone','Schedule'],
 recruitment:['Job title','Open job','Applicant','Add applicant','Record evaluation'],
 restaurant:['Dining room','Refresh tickets','Menu item','Add dish','Send to kitchen'],
 roadmap:['Skill','Learning resource','Prerequisite','Add skill'],
 assets:['Source file','Register asset','Search collections and tags','Updated file','Add version'],
 career:['Company','Role','Add application','Schedule interview','Add milestone'],
 placement:['Post drive','Save profile','Apply','Shortlist','Record placement'],
 freelance:['Create project','Plan milestone','Send deliverable','Accept work','Issue invoice','Mark paid'],
 warehouse:['Receive stock','Move stock','Reconcile count'],
 submission:['Open challenge','Register team','Submit revision','Approve latest revision','Publish project'],
 apartment:['Register unit','Post dues','Confirm payment','Check visitor in','Report issue','Resolve complaint','Book one hour'],
 fleet:['Assign vehicle','Log trip','Schedule service'],
 research:['Assign study','Submit experiment','Review experiment']
};
export function customizeLabels(files,id,overrides){
 if(!overrides)return;
 const keys=labels[id];
 if(!keys||Object.keys(overrides).some(k=>!keys.includes(k)))throw Error('Choose labels for this starter.');
 const path=id+'/client.tsx',source=files.get(path);
 const shell=source.includes("from '../ops/studio'");
 const pattern=shell?/"([^"\n]+)"/g: />([^<>{}\n]+)(?=[<{])/g;
 const found=new Set();
 const output=source.replace(pattern,(whole,key)=>{
   if(!Object.hasOwn(overrides,key))return whole;
   found.add(key);
   const literal=JSON.stringify(overrides[key]).replaceAll('<','\\u003c').replaceAll('>','\\u003e');
   return shell?literal:'>{'+literal+'}';
 });
 if(found.size!==Object.keys(overrides).length)throw Error('Starter labels changed. Review customization.');
 files.set(path,output);
}
