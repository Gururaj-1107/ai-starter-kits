import React, { useRef, useState } from 'react';
import type { User } from '../ops/client';
import { dateTime, Rows, useDesk, useOperationsRequest } from '../ops/pro-ui';
import './style.css';

type Employee = { id: string; name: string; department: string; title: string; managerId: string | null; managerName: string | null; startsOn: string; balance: number | null };
type Leave = { id: string; employeeId: string; name: string; startsOn: string; endsOn: string; units: number; status: string; decisionNote: string | null };
type Attendance = { employeeId: string; name: string; workDate: string; checkedInAt: string; checkedOutAt: string | null };
export type PeopleState = {
  directory: Employee[];
  leave: Leave[];
  journal: { id: string; name: string; units: number; requestId: string | null; createdAt: string }[];
  accounts: { id: string; name: string; email: string }[];
  attendance: Attendance[];
  workDate: string;
};

const views = ['Overview', 'Directory', 'Attendance', 'Leave desk', 'Leave journal'] as const;
type View = typeof views[number];
const descriptions: Record<View, string> = {
  Overview: 'People, attendance, and time off in one place.',
  Directory: 'Find people, teams, and reporting lines.',
  Attendance: 'Record your workday and review recent shifts.',
  'Leave desk': 'Submit time off and track the decision.',
  'Leave journal': 'Follow the changes to leave balances.',
};
const dayLabel = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const weekdayLabel = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });
const clockLabel = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
const dateLabel = (value: string) => dayLabel.format(new Date(value));
const timeLabel = (value: string) => clockLabel.format(new Date(value));
const leaveRange = (entry: Leave) => `${entry.startsOn} to ${entry.endsOn}`;

function Avatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const tone = (name.codePointAt(0) ?? 0) % 4;
  return <span className="people-avatar" data-tone={tone} aria-hidden="true">{initials}</span>;
}

function AttendanceChart({ attendance, workDate }: { attendance: Attendance[]; workDate: string }) {
  const week = Array.from({ length: 7 }, (_, day) => {
    const date = new Date(workDate);
    date.setUTCDate(date.getUTCDate() + day - 6);
    const key = date.toISOString().slice(0, 10);
    return { key, label: weekdayLabel.format(date), count: attendance.filter((shift) => shift.workDate === key).length };
  });
  const max = Math.max(1, ...week.map(({ count }) => count));
  return <ul className="people-chart" aria-label="Check-ins over the last seven days">
    {week.map(({ key, label, count }) => <li key={key}>
      <span className="pro-visually-hidden">{dateLabel(key)}, {count} {count === 1 ? 'check-in' : 'check-ins'}</span>
      <div className="people-chart-track" aria-hidden="true">
        <span style={{ blockSize: `${count / max * 100}%` }} data-today={key === workDate}>{count || ''}</span>
      </div>
      <span aria-hidden="true">{label}</span>
    </li>)}
  </ul>;
}

export function PeopleDesk({ user }: { user: User }) {
  const call = useOperationsRequest();
  const hr = user.role === 'hr';
  const manager = user.role === 'manager';
  const [view, setView] = useState<View>('Overview');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [attendanceFilter, setAttendanceFilter] = useState('');
  const [leaveFilter, setLeaveFilter] = useState('');
  const [profileId, setProfileId] = useState<string>();
  const profileDialog = useRef<HTMLDialogElement>(null);
  const { data, busy, error, message, run, submit } = useDesk<PeopleState>('workspace');
  const { directory = [], leave = [], journal = [], accounts = [], attendance = [], workDate } = data ?? {};
  const self = directory.find((employee) => employee.id === user.id);
  const worker = directory.find((employee) => employee.id === profileId);
  const departments = [...new Set(directory.map(({ department }) => department))].sort((a, b) => a.localeCompare(b));
  const profiles = directory.filter((employee) => (!department || employee.department === department)
    && `${employee.name} ${employee.department} ${employee.title}`.toLowerCase().includes(search.trim().toLowerCase()));
  const pending = leave.filter((request) => request.status === 'pending');
  const visibleLeave = leave.filter((request) => !leaveFilter || request.status === leaveFilter);
  const openShift = attendance.find((shift) => shift.employeeId === user.id && !shift.checkedOutAt);
  const todayShift = attendance.find((shift) => shift.employeeId === user.id && shift.workDate === workDate);
  const visibleAttendance = attendance.filter((shift) => !attendanceFilter || shift.employeeId === attendanceFilter);
  const attendanceIds = new Set(attendance.map(({ employeeId }) => employeeId));
  const attendancePeople = directory.filter(({ id }) => attendanceIds.has(id));
  const upcomingStart = Boolean(self && workDate && self.startsOn > workDate);
  const shiftStatus = openShift ? 'Checked in' : todayShift ? 'Shift complete' : upcomingStart ? 'Employment starts later' : 'Ready to check in';
  const role = hr ? 'HR' : manager ? 'Manager' : 'Employee';
  const leaveHeading = hr || manager ? 'Leave inbox' : 'Your leave requests';

  function recordAttendance() {
    const action = openShift ? 'check-out' : 'check-in';
    void run(async () => {
      await call('attendance', 'POST', { action, workDate: openShift?.workDate ?? workDate });
      return openShift ? 'Checked out. Your shift was recorded.' : 'Checked in. Your shift has started.';
    });
  }

  return <div className="people-desk">
    <aside className="people-sidebar">
      <div className="people-brand"><span className="people-mark" aria-hidden="true">D</span><div><strong>Daymark</strong><small>People workspace</small></div></div>
      <nav aria-label="Workspace views">
        {views.map((item) => <button type="button" key={item} aria-pressed={view === item} onClick={() => setView(item)}>{item}</button>)}
      </nav>
      <div className="people-sidebar-user"><Avatar name={self?.name ?? role} /><div><strong>{self?.name ?? role}</strong><small>{self ? role : 'Workspace access'}</small></div></div>
    </aside>
    <div className="people-main">
      <header className="people-page-heading">
        <div><h2>{view === 'Overview' ? 'People overview' : view === 'Directory' ? 'Employee directory' : view === 'Leave journal' ? 'Entitlement journal' : view}</h2>
          <p>{descriptions[view]}</p></div>
        <button type="button" className="people-secondary" disabled={busy} onClick={() => void run()}>Refresh data</button>
      </header>
      {error && <p role="alert" className="pro-feedback">{error}</p>}
      <p role="status" className={busy || message ? 'people-feedback' : 'pro-visually-hidden'}>{busy ? 'Updating workspace…' : message}</p>
      {data && view === 'Overview' && <div className="people-content">
        <div className="people-hero">
          <div><p>{workDate && dateLabel(workDate)}</p><h3>{self ? `Welcome, ${self.name.trim().split(/\s+/)[0]}.` : 'Welcome to Daymark.'}</h3>
            <p>{hr ? 'Review staff activity and manage the directory.' : manager ? 'Check in and keep up with your direct reports.' : 'Clock in, check your balance, and plan your time off.'}</p></div>
          <button type="button" onClick={() => setView('Attendance')}>Open attendance <span aria-hidden="true">↗</span></button>
        </div>
        <dl className="people-metrics">
          <div><dt>Employees</dt><dd>{directory.length}</dd></div>
          <div><dt>Departments</dt><dd>{departments.length}</dd></div>
          <div><dt>{hr || manager ? 'Pending leave in view' : 'Your pending leave'}</dt><dd>{pending.length}</dd></div>
          <div><dt>Your leave balance</dt><dd>{self?.balance ?? '—'}{self?.balance != null && <small> days</small>}</dd></div>
        </dl>
        <div className="people-grid">
          <section className="people-card"><h3>{hr ? 'Company check-ins' : manager ? 'Team check-ins' : 'Your check-ins'}</h3><p>Last 7 days · UTC</p>
            {workDate && <AttendanceChart attendance={attendance} workDate={workDate} />}
          </section>
          <section className="people-card"><div className="people-card-heading"><h3>Pending leave</h3>
            <button className="people-secondary" type="button" onClick={() => { setLeaveFilter('pending'); setView('Leave desk'); }}>View requests</button></div>
            {pending.length ? <ul className="people-activity">{pending.slice(0, 4).map((entry) => <li key={entry.id}>
              <Avatar name={entry.name} /><div><strong>{entry.name}</strong><small>{dateLabel(entry.startsOn)} – {dateLabel(entry.endsOn)}</small></div><span>{entry.units} {entry.units === 1 ? 'day' : 'days'}</span>
            </li>)}</ul> : <p>There are no pending requests in your view.</p>}
          </section>
        </div>
      </div>}
      {data && view === 'Directory' && <div className="people-grid people-directory-grid">
        <section className="people-card">
          <div className="people-card-heading"><h3>People and reporting lines</h3><span>{profiles.length} {profiles.length === 1 ? 'person' : 'people'}</span></div>
          <div className="people-filters">
            <label>Find employees and teams <input type="search" placeholder="Search by name or job title" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <label>Filter by department <select value={department} onChange={(event) => setDepartment(event.target.value)}>
              <option value="">All departments</option>{departments.map((name) => <option key={name}>{name}</option>)}
            </select></label>
          </div>
          {profiles.length ? <Rows caption="Employee profiles" headings={['Employee', 'Department', 'Reports to', 'Profile']}>
            {profiles.map((entry) => <tr key={entry.id}><th scope="row"><div className="people-identity"><Avatar name={entry.name} /><div>{entry.name}<small>{entry.title}</small></div></div></th>
              <td><span className="people-pill">{entry.department}</span></td><td>{entry.managerName ?? '—'}</td><td>
                <button type="button" className="people-secondary" aria-haspopup="dialog" aria-label={`View ${entry.name}'s profile`} onClick={() => {
                  setProfileId(entry.id);
                  profileDialog.current?.showModal();
                }}>View</button>
              </td></tr>)}
          </Rows> : <p>No matching employee profiles.</p>}
        </section>
        {hr && <section className="people-card"><form onSubmit={(event) => submit(event, 'employees', (form) => ({ ...Object.fromEntries(form),
          managerId: form.get('managerId') || null, allowance: Number(form.get('allowance')) }), 'Employee profile created.')}>
          <fieldset disabled={busy || !accounts.length}>
            <legend>Link an employee profile</legend>{!accounts.length && <p>Registered accounts without a profile appear here.</p>}
            <label>Registered account <select name="accountId" required>{accounts.map(({ id, name, email }) => <option value={id} key={id}>{name} · {email}</option>)}</select></label>
            <label>Department <input name="department" required maxLength={100} /></label><label>Job title <input name="title" required maxLength={100} /></label>
            <label>Manager <select name="managerId"><option value="">No manager</option>{directory.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select></label>
            <label>Start date <input name="startsOn" type="date" min="1900-01-01" required /></label><label>Opening leave allowance <input name="allowance" type="number" min={0} max={260} required /></label>
            <button>Create employee profile</button>
          </fieldset>
        </form></section>}
      </div>}
      {data && view === 'Attendance' && <div className="people-content">
        <section className="people-card people-workday"><div><h3>Your workday</h3>
          <p>{workDate && dateLabel(workDate)} · UTC</p>
          {self ? <><span className="people-pill" data-status={openShift ? 'active' : 'neutral'}>{shiftStatus}</span>
            {openShift && <p>Checked in at {timeLabel(openShift.checkedInAt)} UTC on {dateLabel(openShift.workDate)}.</p>}
            {todayShift?.checkedOutAt && <p>{timeLabel(todayShift.checkedInAt)} to {timeLabel(todayShift.checkedOutAt)} UTC</p>}
            {upcomingStart && <p>Check-in opens on {dateLabel(self.startsOn)}.</p>}
          </> : <p>Ask HR to link your account to an employee profile.</p>}
        </div>{self && (!todayShift || openShift) && <button type="button" disabled={busy || (!openShift && upcomingStart)}
          onClick={recordAttendance}>{openShift ? 'Check out' : 'Check in'}</button>}</section>
        <section className="people-card"><div className="people-card-heading"><div><h3>Attendance history</h3><p>Last 30 days and any open shifts · UTC</p></div>
          {(hr || manager) && <label>Employee <select value={attendanceFilter} onChange={(event) => setAttendanceFilter(event.target.value)}>
            <option value="">All visible employees</option>{attendancePeople.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>}
        </div>
          {visibleAttendance.length ? <Rows caption="Recorded shifts" headings={['Employee', 'Work date', 'Check-in', 'Check-out', 'Status']}>
            {visibleAttendance.map((shift) => <tr key={`${shift.employeeId}-${shift.workDate}`}><th scope="row">{shift.name}</th>
              <td>{dateLabel(shift.workDate)}</td><td>{timeLabel(shift.checkedInAt)}</td>
              <td>{shift.checkedOutAt ? `${timeLabel(shift.checkedOutAt)}${shift.checkedOutAt.slice(0, 10) === shift.workDate ? '' : ` · ${dateLabel(shift.checkedOutAt)}`}` : '—'}</td>
              <td><span className="people-pill" data-status={shift.checkedOutAt ? 'neutral' : 'active'}>{shift.checkedOutAt ? 'Completed' : 'Open'}</span></td>
            </tr>)}
          </Rows> : <p>No attendance records in this view.</p>}
        </section>
      </div>}
      {data && view === 'Leave desk' && <div className="people-grid people-directory-grid">
        <section className="people-card"><div className="people-card-heading"><h3>{leaveHeading}</h3><label>Status <select value={leaveFilter}
          onChange={(event) => setLeaveFilter(event.target.value)}><option value="">All requests</option><option value="pending">Pending</option>
          <option value="approved">Approved</option><option value="declined">Declined</option><option value="withdrawn">Withdrawn</option>
        </select></label></div>
          {visibleLeave.length > 0 && <p>{visibleLeave.length} requests · {visibleLeave.reduce((n, r) => n + Number(r.units), 0)} leave days in this view</p>}
          {!visibleLeave.length && <p>No leave requests in this view.</p>}
          <div className="people-requests">{visibleLeave.map((entry) => {
            const own = entry.employeeId === user.id;
            const report = directory.some((employee) => employee.id === entry.employeeId && employee.managerId === user.id);
            return <article key={entry.id}><div className="people-request-heading"><Avatar name={entry.name} /><div><h4>{entry.name}</h4><p>{leaveRange(entry)}</p></div>
              <span className="people-pill" data-status={entry.status}>{entry.status}</span></div>
              <p>{entry.units} {entry.units === 1 ? 'weekday' : 'weekdays'}</p>
              {entry.decisionNote && <p className="people-note">{entry.decisionNote}</p>}
              {entry.status === 'pending' && own && <button type="button" className="people-secondary" disabled={busy} onClick={() => void run(async () => {
                await call(`leave/${entry.id}/withdraw`, 'POST', {}); return 'Leave request withdrawn.';
              })}>Withdraw request</button>}
              {entry.status === 'pending' && !own && (hr || (manager && report)) && <form onSubmit={(event) => submit(event, `leave/${entry.id}/decide`,
                (form) => Object.fromEntries(form), 'Decision recorded.')}>
                <fieldset disabled={busy}><legend>Review request</legend><label>Decision <select name="decision"><option value="approved">Approve</option><option value="declined">Decline</option></select></label>
                  <label>Decision note <textarea name="note" required maxLength={400} rows={2} /></label><button>Record decision</button></fieldset>
              </form>}
            </article>;
          })}</div>
        </section>
        <section className="people-card"><form onSubmit={(event) => submit(event, 'leave', (form) => Object.fromEntries(form), 'Leave requested.')}>
          <fieldset disabled={busy || !self}>
            <legend>Request leave</legend><p>{self ? 'Weekdays count toward your allowance. Dates are inclusive.' : 'Ask HR to link your registered account to an employee profile.'}</p>
            <label>First day <input type="date" name="startsOn" min={self?.startsOn ?? '1900-01-01'} required /></label>
            <label>Last day <input type="date" name="endsOn" min={self?.startsOn ?? '1900-01-01'} required /></label><button>Submit leave request</button>
          </fieldset>
        </form></section>
      </div>}
      {data && view === 'Leave journal' && <section className="people-card">
        {journal.length ? <Rows caption="Recent leave balance changes" headings={['Employee', 'Change', 'Reason', 'Recorded']}>
          {journal.map((entry) => <tr key={entry.id}><th scope="row">{entry.name}</th><td>{entry.units > 0 ? `+${entry.units}` : entry.units}</td>
            <td>{entry.requestId ? 'Approved leave' : 'Opening allowance'}</td><td>{dateTime(entry.createdAt)}</td></tr>)}
        </Rows> : <p>No visible balance changes.</p>}
      </section>}
      <dialog ref={profileDialog} className="people-profile" aria-labelledby="employee-profile-title" onClose={() => setProfileId(undefined)}>
        <div className="people-card-heading"><div className="people-identity">{worker && <Avatar name={worker.name} />}
          <div><h3 id="employee-profile-title">{worker?.name ?? 'Employee profile'}</h3><p>{worker?.title}</p></div></div>
          <button type="button" autoFocus className="people-secondary" onClick={() => profileDialog.current?.close()}>Close</button></div>
        {worker && <dl><div><dt>Department</dt><dd>{worker.department}</dd></div><div><dt>Reports to</dt><dd>{worker.managerName ?? '—'}</dd></div>
          <div><dt>Started on</dt><dd>{dateLabel(worker.startsOn)}</dd></div>
          {worker.balance !== null && <div><dt>Leave balance</dt><dd>{worker.balance} {worker.balance === 1 ? 'day' : 'days'}</dd></div>}
        </dl>}
      </dialog>
    </div>
  </div>;
}
