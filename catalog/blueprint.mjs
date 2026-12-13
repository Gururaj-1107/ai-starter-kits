import {z} from 'zod';
import {setupFields} from './recommend-project.mjs';

const safe=(size)=>z.string().trim().max(size).regex(/^[^\p{Cc}\p{Cf}]*$/u);
export const agents={
  Codex:'AGENTS.md',Claude:'CLAUDE.md',Cursor:'.cursor/rules/starter.mdc',Copilot:'.github/copilot-instructions.md'
};
export const themes={Ocean:'#0959a6',Forest:'#13664f',Plum:'#703d94',Ember:'#a33c20'};
export const themed=['study-planner','grant-tracker','hackathon-team','practice','construction','recruitment','restaurant','placement','freelance','warehouse','submission','roadmap'];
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
    text:safe(500).min(1),priority:z.enum(['required','optional','clarify']),
    decision:z.enum(['auto','build','later']),check:safe(300),area:safe(100),afterPrevious:z.boolean()
  })).min(1).max(24)
});
const studio=z.strictObject({
 font:z.enum(['system-ui','Georgia','monospace']),nav:safe(40).min(1),entity:safe(40).min(1),
 samples:z.array(safe(100).min(1)).min(1).max(5),decisions:safe(500),
 assignments:z.record(z.string().regex(/^step-([1-9]|1[0-9]|2[0-4])$/),safe(60))
});
export const blueprintSchema=z.discriminatedUnion('schemaVersion',[original,original.extend({schemaVersion:z.literal(2),studio})]);
export function parseBlueprint(input){
  if(typeof input!=='string'||new TextEncoder().encode(input).length>blueprintLimit)throw new Error('Blueprint exceeds 24 KiB.');
  try{return blueprintSchema.parse(JSON.parse(input));}
  catch{throw new Error('Check the blueprint version, fields, setup, name and lowercase package slug.');}
}
