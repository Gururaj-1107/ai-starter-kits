import React from 'react';
import { createRoot } from 'react-dom/client';
import { PeopleDesk } from '../employees/workspace';
import { DemoShell } from './demo-shell';
import { createEmployeesDemo } from './employees-demo-data';

createRoot(document.getElementById('root')!).render(
  <DemoShell title="Employee Management System" configuration="employees-docker-auth"
    description="Run a sample team in Daymark. Track attendance, browse staff profiles, and review time off." Desk={PeopleDesk} createDemo={createEmployeesDemo}
    personas={[
      { role: 'employee', label: 'Employee', hint: 'You are Maya Chen. Check in to work or request time off.' },
      { role: 'manager', label: 'Manager', hint: 'You are Ava Kapoor. See your direct reports’ shifts and leave requests.' },
      { role: 'hr', label: 'HR', hint: 'You are Sam Rivera. Review company activity or link Jordan Ellis to a profile.' },
    ]} />,
);
