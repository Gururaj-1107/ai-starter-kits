import type { call } from '../ops/client';
import type { PeopleState } from '../employees/workspace';

export type EmployeeRole = 'employee' | 'manager' | 'hr';
type Person = Omit<PeopleState['directory'][number], 'managerName' | 'balance'> & { balance: number };
type Leave = PeopleState['leave'][number];
type Attendance = PeopleState['attendance'][number];
type JournalEntry = PeopleState['journal'][number] & { employeeId: string };
type Dates = Pick<Leave, 'startsOn' | 'endsOn'>;
type NewProfile = Pick<Person, 'managerId' | 'department' | 'title' | 'startsOn'> & { accountId: string; allowance: number };
const dateString = (date: Date) => date.toISOString().slice(0, 10);

function weekdays({ startsOn, endsOn }: Dates) {
  const date = new Date(startsOn);
  const end = new Date(endsOn);
  if (end.getTime() - date.getTime() > 90 * 86400000) throw new Error('A request can span up to 91 calendar days.');
  let units = 0;
  for (; date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.getUTCDay();
    if (day > 0 && day < 6) units++;
  }
  return units;
}

export function createEmployeesDemo() {
  const people: Person[] = [
    { id: 'hr', name: 'Sam Rivera', department: 'People', title: 'HR Partner', managerId: null, startsOn: '2025-02-03', balance: 24 },
    { id: 'manager', name: 'Ava Kapoor', department: 'Operations', title: 'Operations Lead', managerId: null, startsOn: '2025-02-03', balance: 20 },
    { id: 'employee', name: 'Maya Chen', department: 'Operations', title: 'Logistics Analyst', managerId: 'manager', startsOn: '2026-03-09', balance: 15 },
    { id: 'demo-noah', name: 'Noah Martin', department: 'Product', title: 'Product Designer', managerId: null, startsOn: '2025-07-21', balance: 18 },
    { id: 'demo-priya', name: 'Priya Shah', department: 'Operations', title: 'Supply Coordinator', managerId: 'manager', startsOn: '2025-10-08', balance: 22 },
    { id: 'demo-leo', name: 'Leo Brooks', department: 'Product', title: 'Engineering Lead', managerId: null, startsOn: '2025-05-15', balance: 19 },
    { id: 'demo-talia', name: 'Talia Morgan', department: 'People', title: 'People Coordinator', managerId: 'hr', startsOn: '2026-01-12', balance: 17 },
  ];
  const accounts: PeopleState['accounts'] = [{ id: 'demo-new', name: 'Jordan Ellis', email: 'jordan@example.com' }];
  const leave: Leave[] = [];
  const journal: JournalEntry[] = [];
  const attendance: Attendance[] = [];

  function log(person: Person, units: number, requestId: string | null = null) {
    journal.unshift({ id: crypto.randomUUID(), employeeId: person.id, name: person.name, units, requestId, createdAt: new Date().toISOString() });
  }
  for (const person of people) log(person, person.balance);

  function requestLeave(person: Person, { startsOn, endsOn }: Dates) {
    if (startsOn < person.startsOn) throw new Error('Leave cannot start before employment starts.');
    const units = weekdays({ startsOn, endsOn });
    if (!units || units > person.balance) throw new Error('The request needs at least one weekday and must fit the remaining allowance.');
    if (leave.some((item) => item.employeeId === person.id && ['pending', 'approved'].includes(item.status)
      && item.startsOn <= endsOn && item.endsOn >= startsOn)) throw new Error('This request overlaps existing leave.');
    const request = { id: crypto.randomUUID(), employeeId: person.id, name: person.name, startsOn, endsOn, units, status: 'pending', decisionNote: null };
    leave.unshift(request);
    return request;
  }

  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() + (8 - monday.getUTCDay()) % 7 + 7);
  const wednesday = new Date(monday);
  wednesday.setUTCDate(wednesday.getUTCDate() + 2);
  const sampleDates = { startsOn: dateString(monday), endsOn: dateString(wednesday) };
  requestLeave(people[2], sampleDates);
  requestLeave(people[3], sampleDates);

  const today = new Date();
  for (let offset = 1; offset <= 7; offset++) {
    const previous = new Date(today);
    previous.setUTCDate(previous.getUTCDate() - offset);
    if ([0, 6].includes(previous.getUTCDay())) continue;
    const workDate = dateString(previous);
    for (const person of people) {
      if (person.id === 'demo-noah' && offset % 2 === 0) continue;
      attendance.push({ employeeId: person.id, name: person.name, workDate,
        checkedInAt: `${workDate}T09:00:00.000Z`, checkedOutAt: `${workDate}T17:00:00.000Z` });
    }
  }
  attendance.unshift({ employeeId: 'demo-noah', name: 'Noah Martin', workDate: dateString(today),
    checkedInAt: today.toISOString(), checkedOutAt: null });

  function dispatch(role: EmployeeRole, path: string, method: string, body: unknown): unknown {
    const self = people.find(({ id }) => id === role)!;
    const now = new Date();
    const workDate = dateString(now);
    const canSee = (person: Person) => role === 'hr' || person.id === self.id || (role === 'manager' && person.managerId === self.id);
    if (method === 'GET' && path === 'workspace') {
      const visible = new Set(people.filter(canSee).map(({ id }) => id));
      const result: PeopleState = {
        directory: people.map((person) => ({ ...person, managerName: people.find((item) => item.id === person.managerId)?.name ?? null,
          balance: visible.has(person.id) ? person.balance : null })),
        leave: leave.filter((item) => visible.has(item.employeeId)).sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending')),
        journal: journal.filter((item) => role === 'hr' || item.employeeId === self.id),
        accounts: role === 'hr' ? accounts.filter((account) => !people.some(({ id }) => id === account.id)) : [],
        attendance: attendance.filter((item) => visible.has(item.employeeId)),
        workDate,
      };
      return result;
    }
    if (method !== 'POST') throw new Error('This action is unavailable in the demo.');
    if (path === 'attendance') {
      const action = body as { action: 'check-in' | 'check-out'; workDate: string };
      const open = attendance.find((item) => item.employeeId === self.id && !item.checkedOutAt);
      if (action.action === 'check-in') {
        if (action.workDate !== workDate || open || attendance.some((item) => item.employeeId === self.id && item.workDate === workDate)) {
          throw new Error('A check-in could not be recorded. Refresh to see your current shift.');
        }
        attendance.unshift({ employeeId: self.id, name: self.name, workDate, checkedInAt: now.toISOString(), checkedOutAt: null });
      } else {
        if (!open || open.workDate !== action.workDate) throw new Error('You have no open shift to check out of.');
        open.checkedOutAt = now.toISOString();
      }
      return { action: action.action };
    }
    if (path === 'employees' && role === 'hr') {
      const input = body as NewProfile;
      const account = accounts.find(({ id }) => id === input.accountId);
      if (!account || people.some(({ id }) => id === account.id) || (input.managerId && !people.some(({ id }) => id === input.managerId))) {
        throw new Error('Choose an unlinked account and an existing manager.');
      }
      if (!input.department.trim() || !input.title.trim() || !Number.isInteger(input.allowance) || input.allowance < 0 || input.allowance > 260) {
        throw new Error('Enter a department, title, and valid allowance.');
      }
      const person = { id: account.id, name: account.name, department: input.department.trim(), title: input.title.trim(),
        managerId: input.managerId, startsOn: input.startsOn, balance: input.allowance };
      people.push(person);
      log(person, input.allowance);
      return { id: person.id };
    }
    if (path === 'leave') return requestLeave(self, body as Dates);
    const [group, id, action] = path.split('/');
    if (group === 'leave') {
      const request = leave.find((item) => item.id === id && item.status === 'pending');
      const person = people.find((item) => item.id === request?.employeeId);
      if (!request || !person || !canSee(person)) throw new Error('This pending request is outside your queue.');
      if (action === 'withdraw' && person.id === self.id) {
        request.status = 'withdrawn';
        return request;
      }
      if (action === 'decide' && role !== 'employee' && person.id !== self.id) {
        const { decision, note } = body as { decision: 'approved' | 'declined'; note: string };
        if (!note.trim()) throw new Error('Enter a decision note.');
        if (decision === 'approved') {
          if (request.units > person.balance) throw new Error('The employee has insufficient leave allowance.');
          person.balance -= request.units;
          log(person, -request.units, request.id);
        }
        request.status = decision;
        request.decisionNote = note.trim();
        return request;
      }
    }
    throw new Error('This action is unavailable for this role.');
  }

  return (role: EmployeeRole): typeof call => async <T>(path: string, method = 'GET', body?: unknown) =>
    structuredClone(dispatch(role, path, method, body)) as T;
}
