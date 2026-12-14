import React, { lazy, Suspense, useLayoutEffect, useRef } from 'react';
import { routeHref } from './routes.mjs';

export type DemoProps = { navigate?: React.MouseEventHandler<HTMLAnchorElement> };

function studio(load: () => Promise<{default: React.ComponentType<{demo?:boolean; navigation?:React.ReactNode}>}>, id:string) {
  const App = lazy(load);
  return ({navigate}: DemoProps) => <App demo navigation={<DemoLinks configuration={id + '-local'} navigate={navigate} />} />;
}

const demos = {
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

export function LiveDemo({ starter, navigate }: DemoProps & { starter: keyof typeof demos }) {
  const preview = useRef<HTMLDivElement>(null);
  const Demo = demos[starter];

  useLayoutEffect(() => {
    document.documentElement.dataset.liveDemo = starter;
    window.scrollTo({ top: 0, behavior: 'instant' });
    preview.current?.focus({ preventScroll: true });
    return () => { delete document.documentElement.dataset.liveDemo; };
  }, [starter]);

  return <div ref={preview} tabIndex={-1} className="live-demo" role="region" aria-label="Live starter preview">
    <Suspense fallback={<p role="status">Loading live demo…</p>}>
      <Demo navigate={navigate} />
    </Suspense>
  </div>;
}

export function DemoLinks({ configuration, navigate }: DemoProps & { configuration: string }) {
  return <nav className="demo-links" aria-label="Starter demo navigation">
    <a href={routeHref('catalog')} onClick={navigate}>← Starter Kits catalog</a>
    <a href={routeHref('build', { configuration })} onClick={navigate}>Use this starter <span aria-hidden="true">→</span></a>
  </nav>;
}
