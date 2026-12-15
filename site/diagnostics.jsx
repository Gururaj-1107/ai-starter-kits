import React,{useState} from 'react';
import {readReport,repairPrompt,fixes} from '../catalog/repairs.mjs';

export function Diagnostics({configuration,legacy=false,docker=false}){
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
    <div className="diagnostic-input">
      <div>
        <p>{docker && 'These checks require Node.js on your computer. '}Run <code>npm run doctor</code> in the project folder before startup.</p>
        <p>For a repair prompt, run <code>node doctor.mjs --json</code> and paste the output here.{legacy && ' Add --local if you run a Compose project with Node.js on the host.'}</p>
      </div>
      <div>
        <label>Diagnostic JSON for {configuration}
          <textarea rows={3} maxLength={2048} autoComplete="off" spellCheck={false} disabled={busy} value={text}
            onChange={e=>{setText(e.target.value);setPreview(null);setMessage('');}}/>
        </label>
        <p>Processed in this tab. Never paste credentials, logs or .env files.</p>
        <button className="secondary" type="button" disabled={!text.trim()||busy} onClick={analyze}>Review checks</button>
      </div>
    </div>
    {preview && (!preview.prompt?<p role="status">No failures reported. Follow README.md to start and verify.</p>:<>
      <ul>{preview.report.failures.map(code=><li key={code}>{fixes[code].help}</li>)}</ul>
      <label>Repair budget <select aria-label="Repair budget" value={budget} onChange={e=>setBudget(Number(e.target.value))}>
        {[2000,4000,8000,16000].map(n=><option key={n} value={n}>{n} tokens</option>)}
      </select></label>
      <pre>{preview.prompt}</pre>
      <p>{preview.tokens} estimated input tokens (o200k_base)</p>
      <button className="secondary" type="button" disabled={preview.tokens>budget} onClick={async()=>{
        try{await navigator.clipboard.writeText(preview.prompt);setMessage('Repair prompt copied.');}
        catch{setMessage('Select and copy the preview manually.');}
      }}>Copy repair prompt</button>
    </>)}
    <p role="status">{message}</p>
  </details>;
}
