import React, { useMemo, useState, type ComponentType } from 'react';
import type { User, call } from '../ops/client';
import { OperationsRequest } from '../ops/pro-ui';
import { routeHref } from './routes.mjs';
import './demo-shell.css';

type Persona<Role> = { role: Role; label: string; hint: string; id?: string };

export function DemoShell<Role extends string>({
  title, configuration, description, personas, createDemo, Desk, storefrontRole,
}: {
  title: string;
  configuration: string;
  description: string;
  personas: [Persona<Role>, ...Persona<Role>[]];
  createDemo: () => (role: Role) => typeof call;
  Desk: ComponentType<{ user: User }>;
  storefrontRole?: Role;
}) {
  const [persona, setPersona] = useState(personas[0]);
  const [requestFor, setRequestFor] = useState(() => createDemo());
  const [revision, setRevision] = useState(0);
  const request = useMemo(() => requestFor(persona.role), [requestFor, persona.role]);
  const embedded = new URLSearchParams(location.search).get('embed') === '1';
  const storefront = persona.role === storefrontRole;
  return <main className={storefront ? 'demo-storefront' : undefined}>
    {!storefront && !embedded && <header className="demo-header">
      <a href={routeHref('catalog')}>← Starter Kits catalog</a>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>}
    <section className="demo-toolbar" aria-label="Interactive demo controls">
      <div>
        <fieldset>
          <legend>View as</legend>
          {personas.map((item) => <button key={item.role} type="button" aria-pressed={persona.role === item.role}
            onClick={() => setPersona(item)}>{item.label}</button>)}
        </fieldset>
        {!storefront && <><p>{persona.hint}</p><p>Changes stay in this tab and clear on reload.</p></>}
      </div>
      <div className="demo-actions">
        {storefront && !embedded && <a href={routeHref('catalog')}>← Starter Kits catalog</a>}
        <button type="button" onClick={() => {
          const next = createDemo();
          setRequestFor(() => next);
          setRevision((previous) => previous + 1);
        }}>Reset sample data</button>
        {!embedded && <a href={routeHref('build', { configuration }, '#export-heading')}>Use this starter →</a>}
      </div>
    </section>
    <OperationsRequest.Provider value={request}>
      <Desk key={`${persona.role}-${revision}`} user={{ id: persona.id ?? persona.role, email: '', role: persona.role }} />
    </OperationsRequest.Provider>
  </main>;
}
