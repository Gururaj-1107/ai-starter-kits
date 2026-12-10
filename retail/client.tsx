import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell } from '../ops/client';
import { Retail } from './workspace';

createRoot(document.getElementById('root')!).render(
  <OpsShell title="Retail E-commerce">{(user) => <Retail key={user.id} user={user} />}</OpsShell>,
);
