import React,{useState} from 'react';

const flows={
 grocery:['Grocery checkout','Add apples to the basket','Checkout','2 kg of apples · $6','Receipt created · $6 paid','Warn before checkout if stock changed','Reduce stock in a second tab and verify the sale cannot oversell.'],
 'study-planner':['Revision session','Plan 30 minutes','Mark studied','Biology · 30 minutes scheduled','30 of 30 minutes studied','Show weekly study totals','Count completed sessions once and exclude next week.'],
 employees:['Time off','Request Monday off','Approve request','Request pending · 5 days left','Approved · 4 days left','Prevent overlapping time off','A second request for Monday must keep the balance at four days.'],
 'pdf-chat':['Document questions','Load sample paragraph','Find supporting passage','Page 3 · Returns accepted within 14 days.','Return window · 14 days (page 3)','Add a jump to citation action','Clicking the citation opens page 3 and highlights the answer.'],
 carbonscope:['Emissions estimate','Record 100 kWh','Apply sample factor','Factor · 0.4 kg per kWh','Estimated total · 40 kg','Record the source of each conversion factor','Editing the default must preserve the original source on existing readings.'],
 examseat:['Seating plan','Load three candidates','Allocate seats','Hall A · 2 seats, Hall B · 2 seats','A1, A2, B1 · one seat free','Export hall rosters','Export three unique seats split across two halls.']
};
export function Flow({id,apply,disabled}){
 const [step,advance]=useState(0);
 if(!flows[id])return null;
 const [title,start,end,mid,result,text,check]=flows[id];
 return <details className="review19 trial19" id="try19"><summary>Try the workflow · {title}</summary>
 <p>Simulated example · no saved data</p>
 <p role="status">{[title,mid,result][step]}</p>
 {step<2?<button className="secondary" onClick={()=>advance(step+1)}>{step?end:start}</button>:<>
 <p>Extension idea · {text}</p><p>{check}</p>
 <button className="secondary" disabled={disabled} onClick={()=>apply({text,checks:[check]})}>Customize this task</button>
 {disabled&&<p>Finish the current task or make space in the list first.</p>}
 <button type="button" className="text-button" onClick={()=>advance(0)}>Restart example</button></>}
 </details>
}
export const hasFlow=id=>Object.hasOwn(flows,id);
