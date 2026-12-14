import React, { useEffect, useRef, useState } from 'react';
import { excerpt, prompts, workflows, type Excerpt, type Observation } from './workflows';
import './inspector.css';

const layers = ['frontend', 'backend', 'database'] as const;
type Layer = typeof layers[number];
const names = {frontend:'Frontend', backend:'Backend', database:'Database', overview:'Overview'};

// Render only text nodes, including for JSX and embedded SQL.
function Highlight({ code }: { code:string }) {
  const tokens = code.split(/('[^'\n]*'|"[^"\n]*"|\b(?:async|await|return|function|const|let|if|else|for|of|new|throw|true|false|SELECT|FROM|JOIN|WHERE|AND|AS|INSERT|INTO|VALUES|UPDATE|SET|RETURNING|ORDER|BY|DELETE|LIMIT|FOR|ON|CONFLICT|DO|NOTHING)\b)/g);
  return <>{tokens.map((token,i) => i % 2
    ? <span key={i} className={/^['"]/.test(token) ? 'bc-string' : 'bc-keyword'}>{token}</span>
    : token)}</>;
}

function Source({starter, source}:{starter:string; source:Excerpt}) {
  const [snippet, setSnippet] = useState<ReturnType<typeof excerpt>>();
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [feedback, setFeedback] = useState('');
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const {default:packs} = await import('virtual:starter-sources');
      const pack = await packs[starter]();
      const value = excerpt(pack.default,source);
      if (!cancelled) setSnippet(value);
    }
    load().catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  },[starter,source,attempt]);
  if (failed) return <p role="status">Source unavailable. <button onClick={() => { setFailed(false); retry(n => n+1); }}>Retry</button></p>;
  if (!snippet) return <p role="status">Loading project source…</p>;
  const {start, code} = snippet;
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback('Copied');
    } catch {
      setFeedback('Select the code and copy it manually.');
    }
  }
  return <div className="bc-code">
    <div><span>{source.file} · L{start}–{start+source.lines-1}</span>
      <button type="button" onClick={copy}>Copy code</button></div>
    <pre tabIndex={0} aria-label={source.file}><code><Highlight code={code} /></code></pre>
    <span role="status">{feedback}</span>
  </div>;
}

export default function Inspector({starter, entries, close}:{
  starter:string; entries:Observation[]; close:()=>void;
}) {
  const [small, minimize] = useState(false);
  const [chosen, choose] = useState<Observation>();
  const [layer, select] = useState<Layer | 'overview'>('overview');
  const panel = useRef<HTMLElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const current = chosen && entries.includes(chosen) ? chosen : entries[0];
  const workflow = current && workflows[current.action];

  useEffect(() => {
    const target = small ? launcher.current : panel.current;
    target?.focus({preventScroll:true});
    function escape(e:KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) {
        if (panel.current?.contains(document.activeElement)) minimize(true);
      }
    }
    document.addEventListener('keydown',escape);
    return () => document.removeEventListener('keydown',escape);
  },[small]);

  useEffect(() => {
    if (chosen && !entries.includes(chosen)) choose(undefined);
    if (!entries.length) select('overview');
  },[entries, chosen]);

  if (small) return <button className="bc-launch" ref={launcher} onClick={() => minimize(false)}>
    <span aria-hidden="true">&lt;/&gt;</span> Behind the Click · {entries.length}
  </button>;

  return <aside className="bc-panel" aria-label="Behind the Click" ref={panel} tabIndex={-1}>
    <div className="bc-header">
      <span aria-hidden="true">&lt;/&gt;</span><strong>Behind the Click</strong>
      <button aria-label="Minimize inspector" title="Keep following actions" onClick={() => minimize(true)}>−</button>
      <button aria-label="Close inspector" title="Stop and clear history" onClick={close}>×</button>
    </div>
    <div className="bc-body">
      {entries.length > 0 && <label className="bc-history">Recent actions
        <select value={entries.indexOf(current)} onChange={e => {
          const index = Number(e.target.value);
          choose(index === 0 ? undefined : entries[index]);
          select('overview');
        }}>
          {entries.map(({action},i) => <option key={i} value={i}>{i === 0 ? 'Latest' : entries.length-i} · {workflows[action].title}</option>)}
        </select>
      </label>}
      <div role="status" className="bc-observed">
        <strong>{current ? 'Demo result' : 'Try this in the demo'}</strong>
        <p>{current ? current.outcome : prompts[starter]}</p>
      </div>
      {!workflow ? <>
        <h2>Follow an action through the app</h2>
        <p>Minimize this panel while you explore. Reopen it to see the code behind your last ten supported actions.</p>
        <button className="bc-return" onClick={() => minimize(true)}>Back to the demo →</button>
      </> : <>
        <div className="bc-tabs" role="group" aria-label="Code views">
          {(['overview', ...layers] as const).map(id =>
            <button key={id} aria-pressed={layer === id} onClick={() => select(id)}>{names[id]}</button>)}
        </div>
        <div className="bc-caption">In the downloaded project</div>
        <code className="bc-route">{workflow.route}</code>
        {layer === 'overview' ? <ol className="bc-flow" key={current.action}>
          {layers.map((id,index) => <li key={id}>
            <button onClick={() => select(id)}>
              <span aria-hidden="true">0{index+1}</span>
              <strong>{names[id]} <span aria-hidden="true">→</span></strong>
              <span>{workflow[id].text}</span>
            </button>
          </li>)}
        </ol> : <>
          <p>{workflow[layer].text}</p>
          <Source key={current.action+layer} starter={starter} source={workflow[layer].source} />
        </>}
      </>}
      <small>Only action labels stay in this tab. Closing the inspector, resetting the demo or leaving clears them.</small>
    </div>
  </aside>;
}
