import React from 'react';
import { createRoot } from 'react-dom/client';
import { PeopleDesk } from '../employees/workspace';
import { DemoShell } from './demo-shell';
import { createEmployeesDemo } from './employees-demo-data';

createRoot(document.getElementById('root')!).render(
  <DemoShell title="Employee Management System" configuration="employees-docker-auth"
    description="Explore a sample team, request leave, and review approvals." Desk={PeopleDesk} createDemo={createEmployeesDemo}
    personas={[
      { role: 'employee', label: 'Employee', hint: 'You are Maya Chen. Review your pending request or submit leave for another weekday.' },
      { role: 'manager', label: 'Manager', hint: 'You are Ava Kapoor. Review Maya’s leave in your inbox.' },
      { role: 'hr', label: 'HR', hint: 'You are Sam Rivera. Check the leave journal or link Jordan Ellis to an employee profile.' },
    ]} />,
);
