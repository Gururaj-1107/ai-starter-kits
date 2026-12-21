import {parser as python} from '@lezer/python';
import {parser as java} from '@lezer/java';
import {parser as go} from '@lezer/go';
import {parse} from '@babel/parser';
import {inputTokens} from './tokenizer.mjs';
import {eligible} from './portable.mjs';

const words=s=>new Set(s.toLowerCase().match(/[a-z]{3,}/g)?.filter(w=>!['the','and','for','add','with','from','that','show','test','this','app','return','only','keep','using','out','ins'].includes(w)));
const unsafe=/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk_live_|AKIA)[A-Za-z0-9_]{12,}|(?:password|secret|token|api[_-]?key)\s*[:=]\s*['"][^'"]{4,}/i;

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

export function analyzeSections(files,paths,task,context,mode='Balanced',manual=[]){
 const query=words(task), allowed=new Set(eligible(files));
 if(/check[- ]?ins?/i.test(task))for(const term of ['arrive','arrival','register'])query.add(term);
 if(/departures|frequency/i.test(task))for(const term of ['summary','service','departures'])query.add(term);
 const parts=[],blocked=[],links=[],result=[];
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
  const rows=blocks.map(b=>{
   const body=text.slice(b.from,b.to);
   const terms=[...query].filter(w=>body.toLowerCase().includes(w));
   return {...b,terms,score:terms.length+[...terms].filter(w=>b.label.toLowerCase().includes(w)).length*2};
  }).sort((a,b)=>b.score-a.score);
  const fallback=!rows[0]?.score||mode==='Extended';
  const options=fallback?[{from:0,to:text.length,label:'Full file',terms:[]}]:rows;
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
   const checked=mode==='Manual'?manual.includes(id):selected.has(block);
   result.push({path,id,label:block.label,reason:block.terms.join(', ')||'Review file in full',checked});
   if(checked)parts.push(path+' L'+text.slice(0,block.from).split('\n').length+'\n'+text.slice(block.from,block.to));
  }
 }
 const packet=parts.join('\n\n');
 return {packet,links,blocked,result,count:inputTokens(context+'\n'+packet)};
}
