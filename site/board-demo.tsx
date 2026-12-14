import React,{useMemo} from 'react';
import {Board,type Spec} from '../local-workspace/board';
import {spec as exchangeSpec} from '../exchange/spec';
import {spec as rescueSpec} from '../rescue/spec';
import {spec as dispatchSpec} from '../dispatch/spec';
import {spec as maintainerSpec} from '../maintainer/spec';
import {spec as shiftboardSpec} from '../shiftboard/spec';

function preview(spec:Spec){
 return function Sample({navigation,onActivity}:{navigation?:React.ReactNode;onActivity?:(event:string)=>void}){
  const request=useMemo(()=>{
    const today=new Date().toISOString().slice(0,10);
    let key=1;
    type Row={id:number,title:string,day:string,capacity:number,shipped:number,slots:{id:number,name:string,closed:number}[]};
    const rows:Row[]=[];
    const single=['dispatch','exchange'].includes(spec.kind);
    const add=(title:string,day:string,capacity:number)=>rows.push({id:key++,title,day,capacity,shipped:0,slots:[]});
    spec.samples.forEach(name=>add(name,today,single?1:4));
    return async(path:string,input:object={})=>{
      const body=input as {title:string,day:string,capacity:string,name:string,id:number,group:number};
      if(path==='groups'){
        if(!body.title.trim()||rows.some(r=>r.title.toLowerCase()===body.title.trim().toLowerCase()&&r.day===body.day))throw Error('Choose a distinct title.');
        add(body.title.trim(),body.day,Number(body.capacity));
      }
      if(path==='assign'){
        const row=rows.find(r=>r.id===body.group)!;
        const name=body.name.trim();
        const match=(s:Row['slots'][number])=>s.name.toLowerCase()===name.toLowerCase();
        if(!name||row.slots.some(s=>match(s)&&(!s.closed||spec.kind!=='exchange'))||
          (['dispatch','shiftboard'].includes(spec.kind)&&rows.some(r=>r.day===row.day&&r.slots.some(match))))throw Error('Check the name and existing assignments.');
        row.slots.push({id:key++,name,closed:0});
      }
      if(path==='finish')rows.flatMap(r=>r.slots).find(s=>s.id===body.id)!.closed=1;
      if(path==='ship')rows.find(r=>r.id===body.id)!.shipped=1;
      if(path==='assign'||path==='finish')onActivity?.(path);
      return structuredClone(rows);
    };
  },[onActivity]);
  return <>{navigation}<p>Interactive sample ? Resets on reload. Download for local SQLite storage.</p><Board spec={spec} request={request}/></>;
 };
}
export const exchange=preview(exchangeSpec);
export const rescue=preview(rescueSpec);
export const dispatch=preview(dispatchSpec);
export const maintainer=preview(maintainerSpec);
export const shiftboard=preview(shiftboardSpec);
