import {agents} from '../catalog/blueprint.mjs';
import {CheckpointReview} from './checkpoint-review.jsx';
import React, { useState } from 'react';
import { archiveProject, downloadArchive } from './archive.mjs';
import { createInspectionHandoff, createResumeHandoff } from './resume-handoff.mjs';
import { changePreview, checkpointLimit, createCheckpoint, restoreCheckpoint, reviewFiles } from './resume-review.mjs';
import { Intelligence, Evidence } from './continue.jsx';
import { DeliveryPanel } from './delivery-panel.jsx';
import { deliveryStatus } from './delivery-plan.mjs';

export function ResumeEditor({ verification, opened, task, setTask, checks, setChecks, makeHandoff, areas }) {
  const [delivery, setDelivery] = useState(opened.delivery);
  const [area, setArea] = useState(areas.find(({ id }) => id === opened.delivery?.tasks.find((entry) => entry.text === task)?.area)?.id ?? areas[0]?.id ?? '');
  const [intent,setIntent]=useState('Implement');
  const [prior,remember]=useState([]);
  const [decisions,setDecisions]=useState('');
  const [sourceTokens,setSourceTokens]=useState(0);
  const [agent,choose]=useState(Object.keys(agents).find(k=>opened.files.has(agents[k]))||'Codex');
  const [budget, setBudget] = useState(4000);
  const [selected, setSelected] = useState([]);
  const [stale, setStale] = useState([]);
  const [setup, setSetup] = useState(opened.checklist?.setup ?? []);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = JSON.stringify([verification.status,task, checks, area, budget, selected,intent,decisions,agent,delivery]);
  const visible = preview?.key === key ? preview : null;
  const choices = reviewFiles(opened, areas.find(({ id }) => id === area));
  const currentChecks = () => checks.split('\n').map((line) => line.trim()).filter(Boolean);
  const filename = opened.project?.configuration ?? 'project';
  const planned = delivery?.tasks.find((entry) => entry.id === delivery.selected && entry.text === task)
    ?? delivery?.tasks.find((entry) => entry.text === task);
  const blocked = !Number.isInteger(budget)||budget<512||budget>32000||planned && ['blocked','review'].includes(deliveryStatus(delivery.tasks).get(planned.id));

  async function perform(operation) {
    setBusy(true);
    setError('');
    try { await operation(); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  async function previewHandoff(event) {
    event.preventDefault();
    setPreview(null);
    await perform(async () => {
      const paths = selected.map(({ path }) => path);
      const diffs = new Map(selected.filter(({ mode }) => mode === 'diff')
        .map(({ path }) => [path, changePreview(opened.baseline?.files?.get(path), opened.files.get(path))]));
      if(selected.some(r=>r.mode==='function')){
        const {scopeFunctions}=await import('./analysis.mjs');
        for(const [path,value] of scopeFunctions(opened.files,selected,task))diffs.set(path,value);
      }
      const data = currentChecks();
      let files;
      if (!opened.baseline?.files) {
        files = createInspectionHandoff(opened.files, task, data, paths, diffs, Boolean(opened.baseline));
      } else {
        const handoff = makeHandoff(opened.project.configuration, opened.files.keys(), [{ text: task, checks: data, area }]);
        if (opened.baseline.baselineId !== opened.current?.baselineId) handoff.agents = opened.baseline.files.get('AGENTS.md') ?? handoff.agents;
        files = createResumeHandoff(opened.files, handoff, paths, diffs);
      }
      if(paths.length){
        const types=[...new Set(paths.map(path=>path.endsWith('.sql')?'SQL migration':path.startsWith('tests/')?'verification':/tsx|jsx|css/.test(path)?'UI':'application code'))];
        files.set('AGENTS.md',files.get('AGENTS.md')+'\nSelected architecture areas: '+types.join(', ')+'. Excerpts show up to 1,600 characters each. Review the full file before editing.\n');
      }
      const directions={UI:'Keep component states, keyboard access and data contracts consistent.',Database:'Preserve data. Preview migrations and verify rollback before any changes.',API:'Check authorization, input validation and API compatibility.',Resume:'Verify prior changes and continue the next unfinished task.',Implement:'Implement only the remaining change.',Debug:'Reproduce, isolate the cause and add a failing regression before fixing it.',Test:'Cover the acceptance checks and report failing behavior before editing production code.',Refactor:'Preserve observable behavior and verify parity with existing tests.'};
      files.set('AGENTS.md',files.get('AGENTS.md')+'\n'+directions[intent]+' Local checks · '+verification.status+'. Check existing project memory and verification before continuing.\n');
      const { inputTokens, handoffInput } = await import('./tokenizer.mjs');
      const guide=agents[agent];
      const path='prompts/task-1.md';
      // An imported project may predate the Studio 5 documents.
      let prompt=files.get(path);
      if(!opened.files.has('PROJECT.md'))prompt=prompt.replace('and '+String.fromCharCode(96)+'PROJECT.md'+String.fromCharCode(96)+' in the extracted project','in the extracted project');
      files.set(path,prompt.replace('AGENTS.md',guide));
      if(guide!=='AGENTS.md'){
        const content=files.get('AGENTS.md');
        files.delete('AGENTS.md');
        files=new Map([[guide,(agent==='Cursor'?'---\nalwaysApply: true\n---\n':'')+content],...files]);
      }
      const estimate=inputTokens(handoffInput(files));
      const contributions = selected.map(({ path }) => ({ path, tokens: inputTokens(diffs.get(path) ?? excerpt(opened.files.get(path))) }))
        .sort((a, b) => b.tokens - a.tokens);
      setPreview({ key, files, estimate, contributions });
    });
  }

  const evidence = areas.find(({ id }) => id === (planned?.area ?? area))?.tests
    .filter((path) => opened.files.has(path)) ?? [];
  return <>
    <Evidence verification={verification} opened={opened} task={task} evidence={evidence}/>
    <div id="continue-tasks"/>
    {opened.known && <DeliveryPanel configuration={filename} tasks={delivery?.tasks ?? []} selected={delivery?.selected}
      disabled={busy} evidence={evidence} areaLabels={areas}
      setTasks={(tasks) => setDelivery({ ...delivery, tasks })} onSelect={(id) => setDelivery({ ...delivery, selected: id })}
      onImport={setDelivery} onUse={(entry) => {
        setTask(entry.text);
        setChecks(entry.checks.join('\n'));
        setArea(areas.find(({ id }) => id === entry.area)?.id ?? areas[0]?.id ?? '');
        setSelected([]);
        setPreview(null);
      }} />}
    <section aria-labelledby="resume-heading">
    <h4 id="resume-heading">Prepare a resume handoff</h4>
    {error && <p role="alert">{error}</p>}
    {!!stale.length && <ul aria-label="Selections that need review">{stale.map(({ path, reason }) =>
      <li key={path}><code>{path}</code> · {reason}. Select it again after reviewing the current file.</li>)}</ul>}
    <form onSubmit={previewHandoff}>
      <fieldset disabled={busy}>
        <legend>Review the next task</legend>
        <label>Handoff agent<select value={agent} onChange={e=>choose(e.target.value)}>
          {Object.keys(agents).map(name=><option key={name}>{name}</option>)}
        </select></label>
        <p>Choose a context budget. Source excerpts always require your selection. Minimal clears selected excerpts.</p>
        <div className="action-row">{[['Minimal',2000],['Standard',4000],['Extended',8000]].map(([name,limit])=>
          <button key={name} type="button" aria-pressed={budget===limit&&(limit!==2000||!selected.length)} onClick={()=>{
            setBudget(limit);if(limit===2000)setSelected([]);
          }}>{name} / {limit}</button>)}</div>
        {areas.length > 0 && <label>Relevant area <select value={area} onChange={(event) => setArea(event.target.value)}>
          {areas.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>}
        <label>Remaining task <textarea aria-label="Remaining task" value={task} required maxLength={700} onChange={(event) => setTask(event.target.value)} /></label>
        <label>Acceptance checks, one per line <textarea maxLength={2400} value={checks} onChange={(event) => setChecks(event.target.value)} /></label>
        <label>Task intent<select value={intent} onChange={e=>setIntent(e.target.value)}>{['Implement','Debug','Test','Refactor','UI','Database','API','Resume'].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Handoff input budget <select value={budget} onChange={(event) => setBudget(Number(event.target.value))}>
          {[...new Set([1000, 2000, 4000, 8000, 16000,budget])].map((value) => <option key={value} value={value}>{value.toLocaleString('en-US')} estimated tokens</option>)}</select></label>
        <label>Custom token limit<input type="number" min={512} max={32000} step={1} value={budget} onChange={e=>setBudget(Number(e.target.value))}/></label>
        <Intelligence opened={opened} task={task+' '+({UI:'frontend',Database:'schema database',API:'backend permissions',Debug:'test',Test:'test',Refactor:'dependencies',Resume:'edited'}[intent]??'')} context={areas.find(c=>c.id===area)} budget={budget}
          setSelected={setSelected} onAnalysis={setSourceTokens}/>
        <label>Optional excerpts, choose up to three <select multiple size={5} value={selected.map(({ path }) => path)} onChange={(event) => {
          const paths = Array.from(event.target.selectedOptions, ({ value }) => value);
          if (paths.length > 3) { setError('Select up to three project files.'); return; }
          setError('');
          setSelected(paths.map((path) => selected.find((item) => item.path === path) ?? { path, mode: 'excerpt' }));
        }}>
          {choices.map(({ path, reasons }) => <option key={path} value={path}>{path}{reasons.length ? ` · ${reasons.join(' · ')}` : ''}</option>)}
        </select></label>
        {selected.map(({ path, mode }) => {
          const diff = changePreview(opened.baseline?.files?.get(path), opened.files.get(path));
          return <details key={path}><summary>Review {path}</summary>
            {(diff||/\.(?:[jt]sx?|mjs)$/.test(path)) && <label>Context for {path} <select value={mode} onChange={(event) => {
              const value = event.target.value;
              setSelected(selected.map((item) => item.path === path ? { path, mode: value } : item));
            }}><option value="excerpt">File excerpt</option>{diff&&<option value="diff">Changed lines</option>}<option value="function">Function named in task</option></select></label>}
            <pre>{mode==='function'?'Review the selected function in the handoff preview.':mode === 'diff' ? diff : excerpt(opened.files.get(path))}</pre>
          </details>;
        })}
        {blocked && <p>Resolve this task’s prerequisites or review in the delivery plan before exporting.</p>}
        <button type="submit" className="secondary" disabled={Boolean(blocked)}>Preview resume handoff</button>
      </fieldset>
    </form>
    {visible && <>
      <p role="status">{visible.estimate.toLocaleString('en-US')} estimated input tokens of {budget.toLocaleString('en-US')} allowed.</p>
      {visible.estimate > budget && <><p>Raise the budget or remove context before exporting. The task and checks stay in the handoff.</p>
        <ul aria-label="Selected context by size">{visible.contributions.map(({ path, tokens }) =>
          <li key={path}><code>{path}</code> · {tokens} estimated tokens</li>)}</ul></>}
      {sourceTokens>0&&<p>Compared with {sourceTokens.toLocaleString()} eligible source tokens, this handoff uses {Math.abs(Math.round(100*(1-visible.estimate/sourceTokens)))}% {visible.estimate>sourceTokens?'more':'less'} estimated input. Agent usage varies.</p>}
      {sourceTokens>0&&<p>Estimated source tokens excluded / {Math.max(0,sourceTokens-visible.contributions.reduce((s,c)=>s+c.tokens,0))}. Named functions / {selected.filter(r=>r.mode==='function').length}.</p>}
      <p>Included in the handoff: {[...visible.files.keys()].join(', ')}. Original project files stay unchanged.</p>
      <pre aria-label="Resume handoff preview">{[...visible.files.values()].join('\n\n')}</pre>
      <button type="button" className="primary" disabled={Boolean(blocked) || visible.estimate > budget || busy}
        onClick={() => {remember(selected.map(s=>s.path));downloadArchive(archiveProject(visible.files), `${filename}-handoff.zip`)}}>Download handoff ZIP</button>
    </>}
    {!!prior.length&&<p>Previous context in this tab / {prior.join(', ')}. <button type="button" onClick={()=>setSelected(selected.filter(s=>!prior.includes(s.path)))}>Omit previously sent files</button></p>}
    <CheckpointReview opened={opened}/>
    <details className="resume-checkpoint">
      <summary>Resume checkpoint</summary>
      <label>Implementation decisions (local checkpoint only)<textarea value={decisions} onChange={e=>setDecisions(e.target.value)} maxLength={1500}/></label>
      <p>Save the task, checks, setup progress, and references to files you reviewed.</p>
      {!!setup.length && <fieldset><legend>Setup progress</legend>{setup.map(({ text, completed }, index) =>
        <label key={index}><input type="checkbox" checked={completed} onChange={(event) => {
          const checked = event.target.checked;
          setSetup(setup.map((entry, other) => other === index ? { text, completed: checked } : entry));
        }} />{text}</label>)}</fieldset>}
      <button type="button" className="secondary" disabled={busy || !task.trim()} onClick={() => void perform(async () => {
        const checkpoint = await createCheckpoint({ ...opened, checklist: { ...opened.checklist, setup } },
          { task, checks: currentChecks(), area, budget, ...(intent!=='Implement'&&{intent}), ...(decisions.trim() && {decisions}), ...(delivery && { delivery }) }, selected);
        downloadArchive(JSON.stringify(checkpoint, null, 2), `${filename}-checkpoint.json`, 'application/json');
      })}>Download resume checkpoint</button>
      <label>Open checkpoint <input type="file" accept=".json,application/json" disabled={busy} onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        void perform(async () => {
          if (file.size > checkpointLimit) throw new Error('Choose a checkpoint smaller than 128 KiB.');
          const restored = await restoreCheckpoint(opened, await file.text());
          const { draft } = restored;
          setTask(draft.task);
          setChecks(draft.checks.join('\n'));
          setArea(areas.find(({ id }) => id === draft.area)?.id ?? areas[0]?.id ?? '');
          setBudget(draft.budget);setIntent(draft.intent??'Implement');
          setDecisions(draft.decisions??'');
          setSetup(draft.setup);
          remember(restored.selected.map(s=>s.path));setSelected(restored.selected);
          setStale(restored.stale);
          if (draft.delivery) setDelivery(draft.delivery);
          setPreview(null);
        });
      }} /></label>
    </details>
  </section></>;
}

function excerpt(bytes) {
  try { return (typeof bytes === 'string' ? bytes : new TextDecoder('utf-8', { fatal: true }).decode(bytes)).slice(0, 1600); }
  catch { return 'Text preview unavailable.'; }
}
