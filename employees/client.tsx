import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, call, type User } from '../ops/client';
import { Controls, dateTime, Metrics, Rows, useDesk } from '../ops/pro-ui';

type Employee = { id: string; name: string; department: string; title: string; managerId: string | null; managerName: string | null; startsOn: string; balance: number | null };
type Leave = { id: string; employeeId: string; name: string; startsOn: string; endsOn: string; units: number; status: string; decisionNote: string | null };
type State = { directory: Employee[]; leave: Leave[]; journal: { id: string; name: string; units: number; requestId: string | null; createdAt: string }[];
  accounts: { id: string; name: string; email: string }[] };

function PeopleDesk({ user }: { user: User }) {
  const hr = user.role === 'hr';
  const manager = user.role === 'manager';
  const [view, setView] = useState(hr ? 'Directory' : 'Leave desk');
  const [search, setSearch] = useState('');
  const { data, busy, error, message, run, submit } = useDesk<State>('workspace');
  const { directory = [], leave = [], journal = [], accounts = [] } = data ?? {};
  const self = directory.find((employee) => employee.id === user.id);
  const profiles = directory.filter((employee) => `${employee.name} ${employee.department} ${employee.title}`.toLowerCase().includes(search.trim().toLowerCase()));
  const pending = leave.filter((request) => request.status === 'pending');
  return <>
    <Metrics values={[["Employees", directory.length], ["Departments", new Set(directory.map((entry) => entry.department)).size],
      ["Pending leave requests", pending.length], ["Your leave balance", self?.balance ?? 'No profile']]} />
    <Controls tabs={['Directory','Leave desk','Leave journal']} selected={view} onSelect={setView} refresh={() => void run()} {...{ busy, error, message }} />
    {view === 'Directory' && <div className="pro-layout"><section><h2>Employee directory</h2>
      <label>Find employees and teams <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <Rows caption="People and reporting lines" headings={['Employee','Department','Reports to','Starts','Leave days']}>
        {profiles.map((entry) => <tr key={entry.id}><th scope="row">{entry.name}<br /><small>{entry.title}</small></th><td>{entry.department}</td>
          <td>{entry.managerName ?? '—'}</td><td>{entry.startsOn}</td><td>{entry.balance ?? '—'}</td></tr>)}
      </Rows>{!profiles.length && <p>No matching employee profiles.</p>}</section>
      {hr && <form onSubmit={(event) => submit(event,'employees',(form) => ({ ...Object.fromEntries(form), managerId: form.get('managerId') || null,
        allowance: Number(form.get('allowance')) }), 'Employee profile created.')}><fieldset disabled={busy || !accounts.length}>
        <legend>Link an employee profile</legend>{!accounts.length && <p>Registered accounts without a profile appear here.</p>}
        <label>Registered account <select name="accountId" required>{accounts.map(({ id,name,email }) => <option value={id} key={id}>{name} · {email}</option>)}</select></label>
        <label>Department <input name="department" required maxLength={100} /></label><label>Job title <input name="title" required maxLength={100} /></label>
        <label>Manager <select name="managerId"><option value="">No manager</option>{directory.map(({ id,name }) => <option value={id} key={id}>{name}</option>)}</select></label>
        <label>Start date <input name="startsOn" type="date" min="1900-01-01" required /></label><label>Opening leave allowance <input name="allowance" type="number" min={0} max={260} required /></label>
        <button>Create employee profile</button></fieldset></form>}</div>}
    {view === 'Leave desk' && <div className="pro-layout"><section><h2>{hr || manager ? 'Leave inbox' : 'Your leave requests'}</h2>
      {!leave.length && <p>No leave requests in your workspace.</p>}
      <div className="pro-items">{leave.map((entry) => {
        const own = entry.employeeId === user.id;
        const report = directory.some((employee) => employee.id === entry.employeeId && employee.managerId === user.id);
        return <article key={entry.id}><h3>{entry.name}</h3><p>{entry.startsOn} to {entry.endsOn}</p>
          <p>{entry.units} weekdays · <span className="pro-table-status" data-attention={entry.status === 'pending'}>{entry.status}</span></p>
          {entry.decisionNote && <p>{entry.decisionNote}</p>}
          {entry.status === 'pending' && own && <button disabled={busy} onClick={() => void run(async () => {
            await call(`leave/${entry.id}/withdraw`, 'POST', {}); return 'Leave request withdrawn.';
          })}>Withdraw request</button>}
          {entry.status === 'pending' && !own && (hr || (manager && report)) && <form onSubmit={(event) => submit(event,`leave/${entry.id}/decide`,(form) => Object.fromEntries(form), 'Decision recorded.')}>
            <fieldset disabled={busy}><legend>Review request</legend><label>Decision <select name="decision"><option value="approved">Approve</option><option value="declined">Decline</option></select></label>
              <label>Decision note <textarea name="note" required maxLength={400} rows={2} /></label><button>Record decision</button></fieldset></form>}
        </article>;
      })}</div></section>
      <form onSubmit={(event) => submit(event,'leave',(form) => Object.fromEntries(form), 'Leave requested.')}><fieldset disabled={busy || !self}>
        <legend>Request leave</legend><p>{self ? 'Weekdays count toward your allowance. Dates are inclusive.' : 'Ask HR to link your registered account to an employee profile.'}</p>
        <label>First day <input type="date" name="startsOn" min={self?.startsOn ?? '1900-01-01'} required /></label>
        <label>Last day <input type="date" name="endsOn" min={self?.startsOn ?? '1900-01-01'} required /></label><button>Submit leave request</button>
      </fieldset></form></div>}
    {view === 'Leave journal' && <section><h2>Entitlement journal</h2><Rows caption="Recent leave balance changes" headings={['Employee','Change','Reason','Recorded']}>
      {journal.map((entry) => <tr key={entry.id}><th scope="row">{entry.name}</th><td>{entry.units > 0 ? `+${entry.units}` : entry.units}</td>
        <td>{entry.requestId ? 'Approved leave' : 'Opening allowance'}</td><td>{dateTime(entry.createdAt)}</td></tr>)}
    </Rows>{!journal.length && <p>No visible balance changes.</p>}</section>}
  </>;
}

createRoot(document.getElementById('root')!).render(<OpsShell title="Employee Management System">{(user) => <PeopleDesk key={user.id} user={user} />}</OpsShell>);
