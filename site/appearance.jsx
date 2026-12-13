import React,{useState,useEffect} from 'react';
export default function Appearance(){
 const [mode,change]=useState(()=>{try{return localStorage.getItem('site-mode')==='night'?'night':'day'}catch{return 'day'}});
 useEffect(()=>{document.documentElement.dataset.mode=mode},[mode]);
 return <button className="secondary" onClick={()=>{
 const next=mode==='day'?'night':'day';change(next);
 try{localStorage.setItem('site-mode',next)}catch{}
 }}>{mode==='day'?'Dark theme':'Light theme'}</button>
}
