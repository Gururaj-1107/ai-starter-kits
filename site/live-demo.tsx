import React, { lazy, Suspense, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { routeHref } from './routes.mjs';
import { advance, challenges, type Activity } from './play/challenges';
import { observe, prompts, remember, type Observation } from './play/workflows';
import './play/controls.css';

const Inspector = lazy(() => import('./play/Inspector'));

export type DemoProps = {
  navigate?: React.MouseEventHandler<HTMLAnchorElement>;
  onActivity?:Activity;
  reset?:()=>void;
};

function studio(load: () => Promise<{default: React.ComponentType<{demo?:boolean; navigation?:React.ReactNode; onActivity?:Activity}>}>, id:string) {
  const App = lazy(load);
  return ({navigate,onActivity,reset}: DemoProps) => <App demo onActivity={onActivity}
    navigation={<><DemoLinks configuration={id + '-local'} navigate={navigate} />
      <button type="button" onClick={reset}>Reset sample data</button></>} />;
}

const demos:Record<string,React.ComponentType<DemoProps>> = {
  exchange: studio(() => import('./board-demo').then(m=>({default:m.exchange})), 'exchange'),
  rescue: studio(() => import('./board-demo').then(m=>({default:m.rescue})), 'rescue'),
  dispatch: studio(() => import('./board-demo').then(m=>({default:m.dispatch})), 'dispatch'),
  maintainer: studio(() => import('./board-demo').then(m=>({default:m.maintainer})), 'maintainer'),
  shiftboard: studio(() => import('./board-demo').then(m=>({default:m.shiftboard})), 'shiftboard'),

  'resume-analyzer': studio(() => import('../resume-analyzer/App'), 'resume-analyzer'),
  'pdf-chat': studio(() => import('../pdf-chat/App'), 'pdf-chat'),
  'personal-assistant': studio(() => import('../personal-assistant/App'), 'personal-assistant'),
  grocery: lazy(() => import('./grocery-demo')),
  retail: lazy(() => import('./retail-demo')),
  employees: lazy(() => import('./employees-demo')),
  chat: lazy(() => import('./chat-demo')),
};
const WorkspaceDemo = lazy(() => import('./play/WorkspaceDemo'));

export function LiveDemo({ starter, configuration, navigate }: DemoProps & { starter:string; configuration:string }) {
  const preview = useRef<HTMLDivElement>(null);
  const Demo = demos[starter];
  const [revision, refresh] = useState(0);
  const [active, setActive] = useState(() => new URLSearchParams(location.search).get('challenge') === '1');
  const [progress, setProgress] = useState(0);
  const [historyEntries, setHistoryEntries] = useState<Observation[] | null>(null);
  const inspectorButton = useRef<HTMLButtonElement>(null);
  function closeInspector() {
    setHistoryEntries(null);
    inspectorButton.current?.focus();
  }
  const [name, ...steps] = challenges[starter];
  const done = progress === steps.length;
  const retailOrder = useRef<string | undefined>(undefined);
  const reset = () => {
    const url = new URL(location.href);
    if (starter === 'chat') url.hash = '';
    for (const key of ['view','article']) url.searchParams.delete(key);
    history.replaceState(history.state,'',url);
    retailOrder.current = undefined;
    setProgress(0);
    setHistoryEntries(previous => previous && []);
    refresh(n => n+1);
  };
  const onActivity = useCallback<Activity>((event,body,result) => {
    if (event === 'reset') {
      retailOrder.current = undefined;
      setHistoryEntries(previous => previous && []);
      setProgress(0);
      return;
    }
    const entry = event === 'promoted' ? 'promoted' : observe(starter, event, body, result);
    if (entry) setHistoryEntries(previous => remember(previous, entry));
    if (!active) return;
    if (starter === 'retail') {
      if (event === 'POST orders') retailOrder.current ??= (result as {id:string}).id;
      if (event.endsWith('/transition') && event !== 'POST orders/' + retailOrder.current + '/transition') return;
    }
    setProgress(n => advance(starter,n,event,body,result));
  },[active,starter]);
  function toggle() {
    const url = new URL(location.href);
    if (active) url.searchParams.delete('challenge');
    else url.searchParams.set('challenge','1');
    history.replaceState(history.state,'',url);
    setProgress(0);
    retailOrder.current = undefined;
    setActive(!active);
  }
  useLayoutEffect(() => {
    document.documentElement.dataset.liveDemo = starter;
    if (!Demo) document.documentElement.dataset.workspaceDemo = '';
    window.scrollTo({ top:0, behavior:'instant' });
    preview.current?.focus({ preventScroll:true });
    return () => { delete document.documentElement.dataset.liveDemo; delete document.documentElement.dataset.workspaceDemo; };
  },[starter]);

  const props = { navigate, reset, onActivity };
  return <div ref={preview} tabIndex={-1} className="live-demo" role="region" aria-label="Live starter preview">
    <div className="play-guide">
      <span>Default configuration <code>{configuration}</code></span>
      <span className="play-progress" role="status">{active && <>
        <strong>{done ? 'Challenge complete' : name} · {progress}/{steps.length}</strong>
        {!done && <span>{steps[progress][0]}</span>}
      </>}</span>
      {prompts[starter] && <button type="button" className="bc-toggle" ref={inspectorButton} aria-pressed={historyEntries !== null}
        onClick={() => historyEntries ? closeInspector() : setHistoryEntries([])}>Behind the Click</button>}
      {active && <button onClick={reset}>Retry challenge</button>}
      <button aria-pressed={active} onClick={toggle}>{active ? 'Explore freely' : 'Try challenge'}</button>
    </div>
    {historyEntries && <Suspense fallback={<span role="status">Opening inspector…</span>}>
      <Inspector starter={starter} entries={historyEntries} close={closeInspector} />
    </Suspense>}
    <Suspense fallback={<p className="play-loading" role="status">Loading live demo…</p>}>
      {Demo ? <Demo key={revision} {...props} />
        : <WorkspaceDemo key={revision} starter={starter} configuration={configuration} {...props} />}
    </Suspense>
  </div>;
}

export function DemoLinks({ configuration, navigate }: DemoProps & { configuration:string }) {
  return <nav className="demo-links" aria-label="Starter demo navigation">
    <a href={routeHref('catalog')} onClick={navigate}>← Starter Kits catalog</a>
    <a href={routeHref('build', {configuration})} onClick={navigate}>Use this starter <span aria-hidden="true">→</span></a>
  </nav>;
}
