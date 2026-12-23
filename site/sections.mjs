import {parser as python} from '@lezer/python';
import {parser as java} from '@lezer/java';
import {parser as go} from '@lezer/go';
import {parse} from '@babel/parser';
import {inputTokens} from './tokenizer.mjs';
import {eligible} from './portable.mjs';

const words=s=>new Set(s.toLowerCase().match(/[a-z]{3,}/g)?.filter(w=>!['the','and','for','add','with','from','that','show','test','this','app','return','only','keep','using','out','ins'].includes(w)));
export const unsafe=/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk_live_|AKIA)[A-Za-z0-9_]{12,}|(?:password|secret|token|api[_-]?key)\s*[:=]\s*['"][^'"]{4,}/i;

function symbols(path,text){
 const blocks=[];
 const add=(from,to)=>blocks.push({from,to,label:text.slice(from,to).split('\n')[0].trim().slice(0,100)});
 if(path.endsWith('.html')&&!/{{|{%/.test(text)){
  for(const match of text.matchAll(/<script>([\s\S]*?)<\/script>/gi)){
   const start=match.index+8;
   const body=parse(match[1],{sourceType:'script'}).program.body;
   for(const n of body)if(/FunctionDeclaration|ExpressionStatement/.test(n.type))add(start+n.start,start+n.end);
  }
 }
 const parser=({py:python,go,java})[path.split('.').pop()];
 if(parser){
  let invalid=false;
  parser.parse(text).iterate({enter(n){
   if(n.type.isError)invalid=true;
   if(/^(FunctionDefinition|FunctionDeclaration|MethodDeclaration|ConstructorDeclaration|FunctionDecl|MethodDecl)$/.test(n.name)){add(n.from,n.to);return false;}
  }});
  if(invalid)return [];
 }else if(/\.[cm]?[jt]sx?$/.test(path)){
  for(const n of parse(text,{sourceType:'unambiguous',plugins:['jsx','typescript']}).program.body)
   if(/Function|Class|Variable|Export/.test(n.type))add(n.start,n.end);
 }
 return blocks;
}

export function analyzeSections(files,paths,task,context,mode='Balanced',manual=[],limit=4000,changed=[],previous){
 const query=words(task), allowed=new Set(eligible(files));
 if(/check[- ]?ins?/i.test(task))for(const term of ['arrive','arrival','register'])query.add(term);
 if(/departures|frequency/i.test(task))for(const term of ['summary','service','departures'])query.add(term);
 const parts=[],seen=new Set(),blocked=[],links=[],result=[];
 let size=0;
 for(const path of new Set(paths)){
  const value=files.get(path);
  if(!allowed.has(path)||!value||value.length>160000||size+value.length>400000){blocked.push(path);continue}
  const text=typeof value==='string'?value:new TextDecoder().decode(value);
  if(unsafe.test(text)||text.includes('\0')){blocked.push(path);continue}
  size+=text.length;
  const imports=text.split('\n').filter(l=>/^\s*(from |import |package |@(?:Get|Post|Put|Delete)Mapping|CREATE TABLE)/i.test(l)).slice(0,25);
  links.push({path,imports});
  let blocks=[];
  try{blocks=symbols(path,text)}catch{ /* retain whole file */ }
  const prior=previous?.get(path);
  const updated=new Set(prior&&changed.includes(path)&&prior.length<=160000&&['Repair','Review'].includes(mode)?changedSymbols(path,prior,value):[]);
  const rows=blocks.map(b=>{
   const body=text.slice(b.from,b.to);
   const terms=[...query].filter(w=>body.toLowerCase().includes(w));
   const edited=updated.has(b.label);
   if(edited)terms.push('changed declaration');
   return {...b,terms,score:(edited?10:0)+terms.length+[...terms].filter(w=>b.label.toLowerCase().includes(w)).length*2};
  }).sort((a,b)=>b.score-a.score);
  const fallback=!rows[0]?.score||mode==='Extended';
  if(fallback&&mode!=='Extended'&&mode!=='Manual'&&text.length>600){
   // Files without parseable declarations can still have compact relevant line ranges.
   let offset=0;
   const lines=text.split('\n').map(line=>{const from=offset;offset+=line.length+1;return {line,from}});
   const hit=lines.map(({line},i)=>({i,terms:[...query].filter(w=>line.toLowerCase().includes(w))}))
    .sort((a,b)=>b.terms.length-a.terms.length)[0];
   if(hit?.terms.length&&lines.length>10){
    const from=lines[Math.max(0,hit.i-3)].from,to=lines[hit.i+4]?.from??text.length;
    rows.push({from,to,label:'Matching lines',terms:hit.terms,score:hit.terms.length});
   }
  }
  const options=fallback&&rows.at(-1)?.label==='Matching lines'?[rows.at(-1)]:fallback?[{from:0,to:text.length,label:'Full file',terms:[]}]:rows;
  const matches=options.filter(b=>fallback||b.score);
  const concise=mode==='Minimal'||/test|check\.py/.test(path)||matches[1]?.score<matches[0]?.score*0.65;
  const selected=new Set(matches.slice(0,concise?1:2));
  if(mode==='Balanced')for(const row of options){
   // Include direct helpers called by a chosen method, bounded to one hop.
   const symbol=row.label.match(/(?:def |func |function |\s)([A-Za-z_$][\w$]{3,})\(/)?.[1];
   if(symbol&&row.to-row.from<=240&&[...selected].slice(0,2).some(b=>text.slice(b.from,b.to).includes(symbol+'(')))selected.add(row);
  }
  for(const block of options){
   const id=path+'#'+block.from;
   let checked=mode==='Manual'?manual.includes(id):selected.has(block);
   const body=text.slice(block.from,block.to);
   let reason=block.terms.join(', ')||'Review file in full';
   if(checked&&seen.has(body)){checked=false;reason='Duplicate excerpt'}
   if(checked){
    const test=/test|spec|check\.py/i.test(path);
    const modified=changed.includes(path);
    const priority=(test?4:0)+(modified?(mode==='Review'?9:3):0)+(test&&mode==='Repair'?7:0)+(block===matches[0]?5:0);
    parts.push({id,priority,content:path+' L'+text.slice(0,block.from).split('\n').length+'\n'+body});
    seen.add(body);
    if(modified)reason='Changed file · '+reason;
   }
   result.push({path,id,label:block.label,reason,checked});
  }
 }
 const instructions=inputTokens(context);
 let packet='';
 for(const part of parts.sort((a,b)=>b.priority-a.priority)){
  const next=packet?packet+'\n\n'+part.content:part.content;
  if(mode!=='Manual'&&inputTokens(context+'\n'+next)>limit){
   const row=result.find(b=>b.id===part.id);
   row.checked=false;row.reason='Outside budget · '+row.reason;
  }else packet=next;
 }
 const checkAt=context.indexOf('Reported checks');
 const verification=checkAt<0?0:inputTokens(context.slice(checkAt));
 return {packet,links,blocked,result,count:inputTokens(context+'\n'+packet),instructions:instructions-verification,verification,excerpts:inputTokens(packet)};
}

export function changedSymbols(path,before,after){
 const decode=v=>typeof v==='string'?v:new TextDecoder().decode(v);
 const old=decode(before),now=decode(after);
 if(unsafe.test(old)||unsafe.test(now))return [];
 const blocks=text=>symbols(path,text).map(b=>text.slice(b.from,b.to));
 const previous=new Set(blocks(old));
 return blocks(now).filter(block=>!previous.has(block)).map(s=>s.split('\n')[0].slice(0,90)).slice(0,20);
}
