import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell } from '../ops/client';
import { Grocery } from './workspace';

createRoot(document.getElementById('root')!).render(
  <OpsShell title="Grocery Management System">{(user) => <Grocery key={user.id} user={user} />}</OpsShell>,
);
