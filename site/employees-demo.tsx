import React from 'react';
import { PeopleDesk } from '../employees/workspace';
import { DemoShell } from './demo-shell';
import { createEmployeesDemo } from './employees-demo-data';

import type { DemoProps } from './live-demo';

export default function EmployeesDemo({ navigate, onActivity }: DemoProps) {
  return <DemoShell onActivity={onActivity} title="Employee Management System" configuration="employees-docker-auth" navigate={navigate}
    description="Run a sample team in Daymark. Track attendance, browse staff profiles, and review time off." Desk={PeopleDesk} createDemo={createEmployeesDemo}
    personas={[
      { role: 'employee', label: 'Employee', hint: 'You are Maya Chen. Check in to work or request time off.' },
      { role: 'manager', label: 'Manager', hint: 'You are Ava Kapoor. See your direct reports’ shifts and leave requests.' },
      { role: 'hr', label: 'HR', hint: 'You are Sam Rivera. Review company activity or link Jordan Ellis to a profile.' },
    ]} />;
}
