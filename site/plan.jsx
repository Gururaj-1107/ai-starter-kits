import BriefImport from './brief-import.jsx';
import DesignMap from './design-map.jsx';
import {Insights,Customizer} from './studio.jsx';
import {defaults} from './studio.mjs';
import React,{useState,useMemo,useEffect,useRef} from 'react';
import {reviewContext} from '../catalog/handoff.mjs';
import {setupFields,recommendProject} from '../catalog/recommend-project.mjs';
import {agents,themed,blueprintLimit,parseBlueprint} from '../catalog/blueprint.mjs';
import {buildPlan,describe,newRow,planWork,validatePlan} from './architect.mjs';
import {Review} from './architect-review.jsx';
import './plan.css';

const example='Study planner for students. No Docker.\nCalendar export\nCSV summary\nAdd a printable weekly view';
const steps=['Describe','Requirements','Foundation','Customize','Export'];
const initial={schemaVersion:2,studio:defaults,name:'',slug:'',audience:'',roles:'',description:'',configuration:'',theme:'Ocean',dark:false,agent:'Codex',requirements:[],setup:{}};
const empty=r=>!r.text.trim();
const size={name:80,slug:60,description:240,audience:120,roles:160};
export default function Studio({catalog,prepareProject,onSave,opened}){
  const [step,change]=useState(0);
  const [brief,write]=useState('');
  const [plan,set]=useState(initial);
  const [result,show]=useState(null);
  const [error,warn]=useState('');
  const [busy,wait]=useState(false);
  const heading=useRef(null);
  const patch=values=>{set(p=>({...p,...values}));warn('');};
  const rows=plan.requirements;
  const edit=(i,values)=>patch({requirements:rows.map((r,index)=>i===index?{...r,...values}:r)});
  const jump=i=>{warn('');change(i);requestAnimationFrame(()=>heading.current?.focus());};
  function restore(value){
    try{
      const data=validatePlan(catalog,value);
      set({...data,schemaVersion:2,studio:data.studio??defaults});write('');show(null);jump(1);
    }catch(err){warn(err.message);}
  }
  useEffect(()=>{if(opened)restore(opened);},[opened]);
  const ranking=useMemo(()=>{
    const active=rows.filter(r=>r.priority!=='clarify'&&r.decision!=='later');
    return step===2?recommendProject(catalog,active.map(r=>r.text),plan.setup,active.map(r=>r.priority)):null;
  },[step,rows,plan.setup,catalog]);
  const eligible=ranking?.eligible??[];
  const resolved=plan.configuration?catalog.resolve(plan.configuration):null;
  const current=eligible.find(item=>item.configuration.id===plan.configuration);
  const choices=eligible.filter((a,i)=>eligible.findIndex(b=>b.template.id===a.template.id)===i);
  const focus=eligible.filter(item=>item.template.id===current?.template.id);
  const work=resolved?planWork(resolved,rows):null;
  function choose(item){
    const switchTemplate=item.template.id!==resolved?.template.id;
    const areas=reviewContext(item);
    patch({configuration:item.configuration.id,...(switchTemplate?{studio:{...plan.studio,models:undefined,labels:undefined},name:item.template.name,slug:item.template.id,description:item.template.description}:{}),
      requirements:rows.map(r=>r.area&&!areas.some(a=>a.id===r.area)?{...r,area:''}:r)});
  }
  function field(key,label){
    return <label key={key}>{label}<input maxLength={size[key]} value={plan[key]} onChange={e=>patch({[key]:e.target.value})}/></label>;
  }
  async function next(){
    try{
      if(step===0)set({...initial,...describe(brief)});
      if(step===1&&(!rows.length||rows.some(empty)))throw new Error('Enter a requirement on each row or remove empty rows.');
      if(step===2&&!current)throw new Error('Choose a compatible preset.');
      if(step===3){
        wait(true);
        show(await buildPlan(catalog,plan,prepareProject));
      }
      jump(step+1);
    }catch(err){warn(err.message);}finally{wait(false);}
  }
  return <section className="architect" aria-labelledby="plan-heading">
    <p className="arc-kicker">STARTER KITS / PROJECT ARCHITECT</p>
    <h1 id="plan-heading" ref={heading} tabIndex={-1}>{['Plan your project','Review the brief','Choose a foundation','Make it yours','Review your project'][step]}</h1>
    <ol className="arc-progress">{steps.map((label,i)=><li key={label} aria-current={i===step?'step':undefined}>
      <button disabled={i>=step||busy} onClick={()=>jump(i)}>{i+1}. {label}</button></li>)}</ol>
    <div className="page-turn" key={step}>
    {step===0&&<div className="arc-grid">
      <div className="arc-block"><h2>What should your app do?</h2>
        <p>Describe the audience, must-have behavior and setup constraints. Use a new line for each requirement.</p>
        <label>Project description<textarea rows="9" maxLength="4500" placeholder={example} value={brief} onChange={e=>write(e.target.value)}/></label>
        <BriefImport brief={brief} write={write}/>
        <button onClick={()=>write(example)}>Try a study planner example</button>
      </div>
      <aside className="arc-block arc-info"><h2>One portable plan</h2>
        <p>Check what already works, select compatible additions and give your coding agent only the remaining tasks.</p>
        <p>Matching runs in your browser. Your original brief stays in this tab. You decide which reviewed rows to export.</p>
        <label>Import blueprint JSON<input type="file" accept=".json" onChange={async e=>{
          const file=e.target.files?.[0];e.target.value='';if(!file)return;
          try{
            if(file.size>blueprintLimit)throw new Error('Blueprint exceeds 24 KiB.');
            restore(parseBlueprint(await file.text()));
          }catch(err){warn(err.message);}
        }}/></label>
      </aside>
    </div>}
    {step===1&&<>
      <div className="arc-grid">{field('audience','Audience')}{field('roles','People and roles')}</div>
      <Insights rows={rows}/><h2>Setup constraints</h2><div className="arc-grid">
        {setupFields.map(({key,label,choices})=><label key={key}>{label}
          <select value={plan.setup[key]??''} onChange={e=>{
            const setup={...plan.setup};if(e.target.value)setup[key]=e.target.value;else delete setup[key];patch({setup});
          }}>
            <option value="">Any</option>{plan.setup[key]==='conflict'&&<option value="conflict">Conflict - choose one</option>}
            {['require','prefer'].map(level=><optgroup key={level} label={level==='require'?'Required':'Preferred'}>
              {choices.map(([id,name])=><option key={id} value={level+':'+id}>{level} / {name}</option>)}</optgroup>)}
          </select></label>)}
      </div>
      <h2>Requirements</h2><p>Split mixed requests. Leave questions for later clarification. The setup selectors above control matching.</p>
      {rows.map((r,i)=><div className="arc-row" key={i}>
        <input aria-label={'Requirement '+(i+1)} maxLength="500" value={r.text} onChange={e=>edit(i,{text:e.target.value})}/>
        <select aria-label={'Priority '+(i+1)} value={r.priority} onChange={e=>edit(i,{priority:e.target.value})}>
          <option value="required">Required</option><option value="preferred">Preferred</option><option value="optional">Optional</option><option value="clarify">Clarify</option></select>
        <button onClick={()=>patch({requirements:rows.filter((_,n)=>n!==i),studio:{...plan.studio,assignments:Object.fromEntries(rows.map((_,n)=>n).filter(n=>n!==i).map((n,k)=>['step-'+(k+1),plan.studio.assignments['step-'+(n+1)]??'']))}})}>Remove</button>
      </div>)}
      <button disabled={rows.length>=24} onClick={()=>patch({requirements:[...rows,newRow('')]})}>Add requirement</button>
    </>}
    {step===2&&<>
      {ranking.blockers.length>0?<p role="alert">No compatible preset. Review {ranking.blockers.join(', ')}.</p>:<>
        <p>{ranking.suggestions.length?'Best matches for your brief. Review the evidence for each requirement below.':'No direct keyword matches. Choose a foundation manually.'}</p>
        <div className="arc-grid">{ranking.suggestions.map(s=><button className="arc-pick" key={s.template.id} aria-pressed={current?.template.id===s.template.id} onClick={()=>choose(s)}>
          <strong>{s.template.name}</strong><span>{s.template.description}</span>
          <small>{s.coverage===0?'Weak match':s.remaining===0?'Strong keyword fit':'Partial fit'} ? Verify each feature</small>
          <small>{s.remaining} remaining or unclear / {s.coverage} keyword matches / {s.traits.database} / {s.traits.deployment}</small>
          {s.requirementsCovered.map((m,i)=><small key={i}>{m.status==='included'?'Ready':m.featureMatches.length?'Partial':'Review'} / {m.requirement}</small>)}
          </button>)}</div>
        <label>All compatible starters<select value={current?.template.id??''} onChange={e=>choose(choices.find(x=>x.template.id===e.target.value))}>
          <option value="" disabled>Choose a starter</option>{choices.map(x=><option key={x.template.id} value={x.template.id}>{x.template.name}</option>)}</select></label>
      </>}
      {current&&<>
        <h2>Tested configurations</h2>
        {focus.some(x=>x.features.length>0)&&<fieldset><legend>Combine features</legend>
        {[...new Map(focus.flatMap(x=>x.features.map(f=>[f.id,f]))).values()].map(f=>{
          const selected=current.features.includes(f);
          const desired=selected?current.features.filter(item=>item!==f):[...current.features,f];
          const target=focus.find(x=>x.features.length===desired.length&&desired.every(item=>x.features.includes(item))&&x.traits.deployment===current.traits.deployment&&x.traits.auth===current.traits.auth);
          return <label className="arc-line" key={f.id}><input type="checkbox" checked={selected} disabled={!target} onChange={()=>choose(target)}/>{f.label}{!target&&' (choose a tested preset below)'}</label>
        })}
        </fieldset>}
        <div className="arc-actions">{focus.map(x=><button key={x.configuration.id} aria-pressed={x.configuration.id===plan.configuration} onClick={()=>choose(x)}>
          {x.features.length?x.features.map(f=>f.label).join(' + '):x.template.configurations.some(c=>c.features.length)?'Base only':x.configuration.id}</button>)}</div>
        <p><code>{plan.configuration}</code> / {current.traits.database} / {current.traits.auth==='account'?'Sign-in':'No sign-in'}</p>
        <details className="arc-block"><summary>Preset contents and verification</summary>
        <p>{current.traits.needsDocker?'Requires Docker':'Runs without Docker'} / {current.configuration.id}</p>
        {current.features.map(f=><p key={f.id}>{f.label} / {f.route} / requires {f.requires.join(', ')} / {f.migrations.join(', ')||'No separate SQL file'} / {f.files.map(x=>x.output).join(', ')} / {f.tests.join(', ')}</p>)}
        </details>
        <h2>Review your project</h2>
        <div className="scope-totals" aria-live="polite">
         {Object.entries({Included:'Included matches',Build:'Remaining work',Clarify:'Needs clarification',Backlog:'Outside this handoff'}).map(([status,label])=>
           <div key={status}><strong>{work.decisions.filter(d=>d.status===status).length}</strong> {label}</div>)}
        </div>
        <button type="button" onClick={()=>jump(1)}>Edit or remove requirements</button>
        <h3>What remains</h3><p>Review keyword matches and override any incomplete coverage. Up to eight build tasks go into the handoff. Additional tasks stay in the backlog.</p>
        {work.decisions.map((r,i)=><div key={i} className="arc-block">
          <strong>{r.status==='Build'&&r.match.featureMatches.length?'Partially covered / Build':r.status} / {r.text}</strong>
          <p>{r.match.featureMatches.map(m=>m.matches.join(', ')+' in '+(m.context?.sources[0]??m.capability)).join(' / ')||r.match.setupMatches?.join(', ')||'No match in this preset.'}</p>
          {r.status==='Included'&&<p>Suggested by a keyword match. Check the demo and choose Build this if anything is missing.</p>}
          {r.status==='Clarify'&&<p>Resolve this question in the brief before adding it to the implementation queue.</p>}
          {r.status==='Backlog'&&<p>Kept in the blueprint for later. Excluded from the coding prompts.</p>}
          {r.priority!=='clarify'&&<div className="arc-grid">
            <label>Scope {i+1}<select value={r.decision} onChange={e=>edit(i,{decision:e.target.value})}>
              <option value="auto">Use match</option><option value="build">Build this</option><option value="later">Defer</option></select></label>
            {r.status==='Build'&&<label>Context {i+1}<select value={r.area} onChange={e=>edit(i,{area:e.target.value})}>
              {reviewContext(current).map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>}
          </div>}
          {r.status==='Build'&&<>
            <label>Contributor and responsibility {i+1}<input maxLength={60} placeholder="Sam / backend" value={plan.studio.assignments['step-'+(i+1)]??''}
              onChange={e=>patch({studio:{...plan.studio,assignments:{...plan.studio.assignments,['step-'+(i+1)]:e.target.value}}})}/></label>
            <label>Acceptance check {i+1}<input maxLength="300" placeholder="How will you verify this?" value={r.check} onChange={e=>edit(i,{check:e.target.value})}/></label>
            {work.decisions.slice(0,i).some(d=>d.status==='Build')&&<label className="arc-line"><input type="checkbox" checked={r.afterPrevious} onChange={e=>edit(i,{afterPrevious:e.target.checked})}/>Requires the previous build task</label>}
          </>}
        </div>)}
      </>}
    </>}
    {step===3&&<div className="arc-grid">
      <div className="arc-block">{field('name','Project name')}{field('slug','Package slug (lowercase letters, numbers and hyphens)')}{field('description','Short description')}
        <label>Architecture decisions<input maxLength="500" value={plan.studio.decisions} onChange={e=>patch({studio:{...plan.studio,decisions:e.target.value}})}/></label>
        <label>Agent instructions<select value={plan.agent} onChange={e=>patch({agent:e.target.value})}>{Object.entries(agents).map(([k,path])=><option key={k} value={k}>{k} / {path}</option>)}</select></label>
      </div>
      <div className="arc-block">{themed.includes(resolved.template.id)?<>
        <DesignMap plan={plan} resolved={resolved} prepare={prepareProject}/><h2>Live preview</h2><Customizer starter={resolved.template.id} plan={plan} patch={patch}/></>:<p>This starter supports the page title, package metadata and agent profile. It keeps its original visual design.</p>}</div>
    </div>}
    {step===4&&result&&<Review result={result} resolved={resolved} onSave={onSave}/>}
    </div>
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="arc-actions arc-end">
      {step>0&&<button disabled={busy} onClick={()=>jump(step-1)}>Back</button>}
      {step<4&&<button className="primary" disabled={busy||step===2&&!current} onClick={next}>{busy?'Preparing...':['Review requirements','Find starters','Customize project','Prepare export'][step]}</button>}
    </div>
  </section>;
}
