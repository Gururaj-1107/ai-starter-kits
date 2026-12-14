import React,{useState} from 'react';
import {readReport,repairPrompt,fixes} from '../catalog/repairs.mjs';

export function Diagnostics({configuration,legacy=false}){
  const [text,setText]=useState('');
  const [preview,setPreview]=useState(null);
  const [message,setMessage]=useState('');
  const [budget,setBudget]=useState(2000);
  const [busy,setBusy]=useState(false);
  async function analyze(){
    setBusy(true);
    setMessage('');
    try {
      const report=readReport(text,configuration);
      const prompt=repairPrompt(report);
      const tokens=prompt?(await import('./tokenizer.mjs')).inputTokens(prompt):0;
      setPreview({prompt,tokens,report});
    } catch {
      setMessage('Use only the JSON line from this configuration. Check the version and remove extra fields.');
    } finally {setBusy(false);}
  }
  return <details className="repair-tools">
    <summary>Troubleshoot startup</summary>
    {legacy && <p>Older exports may lack doctor.mjs. Use their README or download a fresh starter separately.</p>}
    <p>Before starting, run <code>npm run doctor</code> in the extracted folder. For a repair prompt, copy the single line from <code>node doctor.mjs --json</code>. Add <code>--local</code> for host Node on a Compose preset.</p>
    <label>Diagnostic JSON for {configuration}
      <textarea rows={3} maxLength={2048} autoComplete="off" spellCheck={false} disabled={busy} value={text}
        onChange={e=>{setText(e.target.value);setPreview(null);setMessage('');}}/>
    </label>
    <p>Processed in this tab. Never paste credentials, logs or .env files.</p>
    <button type="button" disabled={!text.trim()||busy} onClick={analyze}>Review checks</button>
    {preview && (!preview.prompt?<p role="status">No failures reported. Follow README.md to start and verify.</p>:<>
      <ul>{preview.report.failures.map(code=><li key={code}>{fixes[code].help}</li>)}</ul>
      <label>Repair budget <select aria-label="Repair budget" value={budget} onChange={e=>setBudget(Number(e.target.value))}>
        {[2000,4000,8000,16000].map(n=><option key={n} value={n}>{n} tokens</option>)}
      </select></label>
      <pre>{preview.prompt}</pre>
      <p>{preview.tokens} estimated input tokens (o200k_base)</p>
      <button type="button" disabled={preview.tokens>budget} onClick={async()=>{
        try{await navigator.clipboard.writeText(preview.prompt);setMessage('Repair prompt copied.');}
        catch{setMessage('Select and copy the preview manually.');}
      }}>Copy repair prompt</button>
    </>)}
    <p role="status">{message}</p>
  </details>;
}

export function RunGuide({setup,resolved}){
  const [os,setOs]=useState('Windows');
  const {configuration,capabilities}=resolved;
  const container=capabilities.includes('container-runtime');
  const windows=os==='Windows';
  const historical=!capabilities.includes('local-generation')&&!['mentordesk','campusrepair','studygroup','proposals','pledges','matching','lostfound','sharedcost','joblog','examprep','exchange','rescue','dispatch','maintainer','shiftboard','assets','career','fleet','research','apartment','placement','freelance','warehouse','submission','roadmap'].includes(resolved.template.id)&&!resolved.features.length&&!['hackathon-judging','subscription-planner','experiment-tracker','service-sla','construction','restaurant','recruitment','practice'].includes(resolved.template.id);
  return <>
    <details className="repair-tools">
      <summary>Check requirements and first run</summary>
      <p>{setup.tools}. {container?'Host Node is optional for diagnostics.':'Use Node 24.23.0 as pinned in .nvmrc.'}</p>
      <p>{setup.rolesSummary||'Single-user local access. Keep the server on your own device.'}</p>
      {setup.workflow && <p>Included: {setup.workflow.result} Suggested extension: {setup.workflow.task.text}</p>}
      <p>Tests cover the exported workflow. They cannot verify your local environment. <a href="https://github.com/Gururaj-1107/ai-starter-kits/actions/workflows/quality.yml">Check current CI</a></p>
      <p><code>{configuration.id}</code> / {historical?
        <>Previous export tested at <a href="https://github.com/Gururaj-1107/ai-starter-kits/actions/runs/48990139955">PR #27</a>. This export has changed.</>:
        'New configuration. No previous release evidence.'}</p>
      <label>Operating system <select aria-label="Operating system" value={os} onChange={e=>setOs(e.target.value)}>
        {['Windows','macOS','Linux'].map(name=><option key={name}>{name}</option>)}
      </select></label>
      <ol>
        <li>Extract the ZIP and open {windows?'PowerShell':'Terminal'} in the folder containing package.json.</li>
        {!!setup.environment.length && <li>For a fresh setup, create .env once with <code>{windows?'Copy-Item .env.example .env -Confirm':'cp -i .env.example .env'}</code>. Set {setup.environment.join(', ')} using README.md.</li>}
        <li>{container?'Start Docker Desktop or Docker Engine with Compose.':'Run npm ci.'} Check startup with <code>npm run doctor</code> before starting{container?' if Node is installed':''}.</li>
        <li>{container?'Run the Compose command below.':'Run npm run build and npm start.'} Open http://127.0.0.1:3000 using the default port. Follow the build checklist to verify.</li>
      </ol>
    </details>
    <Diagnostics configuration={configuration.id}/>
  </>;
}
