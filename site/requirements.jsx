import React from 'react';

const choices={
 Language:['Python','Java','Go','React'],
 Database:['SQLite','PostgreSQL','DuckDB'],
 Environment:['No Docker','Require Docker'],
 Experience:['Beginner','Intermediate','Advanced'],
 Time:['6 hours','12 hours','24 hours','48 hours'],
 Team:['Solo','Small team'],
 Purpose:['Hackathon','Academic','Portfolio']
};
export function Requirements({guide}){
 return <details style={{gridColumn:'1 / -1'}}><summary>Guide my selection</summary>
 <p>Language, database and Docker are constraints. Other choices guide suggested scope.</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(160px,100%),1fr))',gap:12}}>
 {Object.entries(choices).map(([key,list],i)=><label key={key}>{key}<select defaultValue={guide.current[i]} name="constraint" style={{display:'block',width:'100%'}}>
 <option value="">Any</option>{list.map(v=><option key={v}>{v}</option>)}</select></label>)}
 <label>Required features<input defaultValue={guide.current[Object.keys(choices).length]} name="constraint" maxLength={180} placeholder="CSV export, login"/></label>
 <label>Exclude technologies<input name="constraint" maxLength={100} defaultValue={guide.current[8]} placeholder="Docker, SQLite"/></label>
 <label>Optional features<input name="constraint" maxLength={180} defaultValue={guide.current[9]} placeholder="Charts, reminders"/></label>
 </div></details>
}
