import React from 'react';

function Mark({name}:{name:string}){
  const key=name.split(' ')[0];
  if(key==='Python')return <svg viewBox="0 0 24 24" aria-hidden="true">
    {['#3575aa','#ffce44'].map((fill,i)=><g key={fill} transform={i?'rotate(180 12 12)':undefined}>
      <path fill={fill} d="M7 6V4Q7 1 12 1t5 3v4q0 3-3 3h-4q-4 0-4 4v2H4q-3 0-3-5t3-5h8V6Z"/>
      <circle fill="white" cx="9.5" cy="4" r="1"/>
    </g>)}
  </svg>;
  if(key==='Go')return <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="5" fill="#007d9c"/><text x="2" y="16" fill="white" fontSize="12" fontWeight="bold">Go</text></svg>;
  if(key==='Java')return <svg aria-hidden="true" viewBox="0 0 24 24" strokeWidth="1.8" fill="none" strokeLinecap="round">
    <path stroke="#e46028" d="M10 10C3 6 16 5 12 1M14 10c-4-3 3-4 3-6"/>
    <path stroke="#498cc4" d="M4 12q7 2 13 0l-1 5q-5 4-11 0zm13 1c6-4 6 4 0 4M2 20q8 4 18 0"/>
  </svg>;
  const badges: Record<string,string> = {'OR-Tools':'OR',Plotly:'PY',FastAPI:'FA',HTTP:'HT',JavaScript:'JS',TypeScript:'TS',PostgreSQL:'PG',SQLite:'SQL',Cloudflare:'CF',DuckDB:'DB',Streamlit:'ST',Spring:'SB',Docker:'DK',React:'RE',Parquet:'PQ',Polars:'PL'};
  return <b aria-hidden="true">{badges[key] ?? key.slice(0,2).toUpperCase()}</b>;
}

export function StackMarks({stack,compact=false}:{stack:string;compact?:boolean}){
  const labels=stack.split(' / ');
  return <span className="kit-stack">{compact?<><Mark name={labels[0]}/>{stack}</>:
    labels.map(name=><span key={name}><Mark name={name}/>{name}</span>)}</span>;
}
