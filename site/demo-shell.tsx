import React, { useMemo, useState, type ComponentType } from 'react';
import type { User, call } from '../ops/client';
import { OperationsRequest } from '../ops/pro-ui';
import { DemoLinks, type DemoProps } from './live-demo';
import './demo-shell.css';

type Persona<Role> = { role: Role; label: string; hint: string; id?: string };

export function DemoShell<Role extends string>({
  title, configuration, description, personas, createDemo, Desk, storefrontRole, navigate, onActivity,
}: DemoProps & {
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
  const request = useMemo(() => {
    const send = requestFor(persona.role);
    return async <T,>(path:string, method = 'GET', body?:unknown) => {
      const result = await send<T>(path,method,body);
      if (method !== 'GET') onActivity?.(method+' '+path, body, result);
      return result;
    };
  }, [requestFor, persona.role, onActivity]);
  const storefront = persona.role === storefrontRole;
  return <main className={storefront ? 'demo-storefront' : undefined}>
    {!storefront && <header className="demo-header">
      <h1>{title}</h1>
      <p>{description}</p>
    </header>}
    <section className="demo-toolbar" aria-label="Interactive demo controls">
      <div>
        <fieldset>
          <legend>View as</legend>
          {personas.map((item) => <button key={item.role} type="button" aria-pressed={persona.role === item.role}
            onClick={() => { setPersona(item); onActivity?.('role '+item.role); }}>{item.label}</button>)}
        </fieldset>
        {!storefront && <><p>{persona.hint}</p><p>Changes stay in this tab and clear on reload.</p></>}
      </div>
      <div className="demo-actions">
        <button type="button" onClick={() => {
          onActivity?.('reset');
          const next = createDemo();
          setRequestFor(() => next);
          setRevision((previous) => previous + 1);
        }}>Reset sample data</button>
        <DemoLinks configuration={configuration} navigate={navigate} />
      </div>
    </section>
    <OperationsRequest.Provider value={request}>
      <Desk key={`${persona.role}-${revision}`} user={{ id: persona.id ?? persona.role, email: '', role: persona.role }} />
    </OperationsRequest.Provider>
  </main>;
}
