import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell } from '../ops/client';
import { PeopleDesk } from './workspace';

createRoot(document.getElementById('root')!).render(
  <OpsShell title="Employee Management System">{(user) => <PeopleDesk key={user.id} user={user} />}</OpsShell>,
);
