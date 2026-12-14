import {z} from 'zod';
import {setupFields} from './recommend-project.mjs';

const safe=(size)=>z.string().trim().max(size).regex(/^[^\p{Cc}\p{Cf}]*$/u);
export const agents={
  Codex:'AGENTS.md',Claude:'CLAUDE.md',Cursor:'.cursor/rules/starter.mdc',Copilot:'.github/copilot-instructions.md'
};
export const themes={Ocean:'#0959a6',Forest:'#13664f',Plum:'#703d94',Ember:'#a33c20'};
export const themed=['study-planner','grant-tracker','hackathon-team','practice','construction','recruitment','restaurant','placement','freelance','warehouse','submission','roadmap','apartment','research','fleet','assets','career'];
export const blueprintLimit=24*1024;
const original=z.strictObject({
  schemaVersion:z.literal(1),
  configuration:z.string().regex(/^[a-z][a-z0-9-]{0,99}$/),
  name:safe(80).min(1),slug:z.string().regex(/^[a-z][a-z0-9-]{0,59}$/).refine(v=>!['node-modules','favicon'].includes(v)),
  description:safe(240),audience:safe(120),roles:safe(160),
  agent:z.enum(Object.keys(agents)),theme:z.enum(Object.keys(themes)),dark:z.boolean(),
  setup:z.strictObject(Object.fromEntries(setupFields.map(({key,choices})=>[key,
    z.enum(choices.flatMap(([id])=>['prefer:'+id,'require:'+id])).optional()]))),
  requirements:z.array(z.strictObject({
    text:safe(500).min(1),priority:z.enum(['required','preferred','optional','clarify']),
    decision:z.enum(['auto','build','later']),check:safe(300),area:safe(100),afterPrevious:z.boolean()
  })).min(1).max(24)
});
const key=z.string().regex(/^[a-z][a-z0-9_]{0,23}$/).refine(v=>!['id','parent_id','peer_id','title','status','constructor','prototype'].includes(v));
const choices=z.array(safe(36).min(1)).min(1).max(10).refine(a=>new Set(a).size===a.length);
const field=z.strictObject({id:key,label:safe(40).min(1),type:z.enum(['text','integer','decimal','boolean','date','enum']),
 unique:z.boolean().optional(),indexed:z.boolean().optional(),required:z.boolean(),visible:z.boolean(),search:z.boolean(),values:choices.optional(),
 sample:z.union([safe(120),z.number(),z.boolean(),z.null()])}).refine(f=>{
 if(f.type==='enum'&&!f.values)return false;
 if(f.sample===null)return !f.required;
 return {text:safe(120).min(1),integer:z.int(),decimal:z.number(),boolean:z.boolean(),date:z.iso.date(),enum:z.enum(f.values??[])}[f.type].safeParse(f.sample).success;
});
const unique=a=>new Set(a.map(x=>x.id)).size===a.length;
const model=z.strictObject({id:key,label:safe(40).min(1),statuses:choices,parent:key.optional(),peer:key.optional(),
 create:z.boolean(),update:z.boolean(),remove:z.boolean(),fields:z.array(field).max(6).refine(unique)});
const models=z.array(model).min(1).max(4).refine(a=>unique(a)&&a.every((m,i)=>(!m.peer||(m.parent&&m.peer!==m.parent&&a.slice(0,i).some(x=>x.id===m.peer)))&&(!m.parent||a.slice(0,i).some(x=>x.id===m.parent))));
const studio=z.strictObject({
 labels:z.record(z.string().min(1).max(52),safe(60).min(1)).refine(v=>Object.keys(v).length<=8).optional(),
 models:models.optional(),font:z.enum(['system-ui','Georgia','monospace']),nav:safe(40).min(1),entity:safe(40).min(1),
 samples:z.array(safe(100).min(1)).min(1).max(5),decisions:safe(500),
 assignments:z.record(z.string().regex(/^step-([1-9]|1[0-9]|2[0-4])$/),safe(60))
});
export const blueprintSchema=z.discriminatedUnion('schemaVersion',[original,original.extend({schemaVersion:z.literal(2),studio})]);
export function parseBlueprint(input){
  if(typeof input!=='string'||new TextEncoder().encode(input).length>blueprintLimit)throw new Error('Blueprint exceeds 24 KiB.');
  try{return blueprintSchema.parse(JSON.parse(input));}
  catch{throw new Error('Check the blueprint version, fields, setup, name and lowercase package slug.');}
}
