import React, { useState } from 'react';
import { Frame, useRecords, type Mode, type Row, download } from '../ai-workspace/ui';
import { answerAgenda, day, blank, clock, asDate, parse, briefing, type Item } from './planner';
import './day.css';

const examples: Item[] = [
  { ...blank(day()), title: 'Review the launch checklist', time: '09:00', done: true },
  { ...blank(day()), title: 'Send the design proposal', time: '11:30', priority: true },
  { ...blank(day()), title: 'Team catch-up', time: '14:00' },
  { ...blank(day()), title: 'Pick up the birthday cake', time: '17:30' },
  { ...blank(day()), title: 'Try the ginger tea at the corner café.', kind: 'Note' },
  { ...blank(day(new Date(), 1)), title: 'Weekly budget review', time: '10:00' },
];
export default function App({ demo = false, navigation, onActivity }: Mode) {
  const db = useRecords<Item>(demo, examples);
  const [date, setDate] = useState(day());
  const [draft, setDraft] = useState<Item | null>(null);
  const [current, setCurrent] = useState<Row<Item>>();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [asking, setAsking] = useState(false);
  const [asked, setAsked] = useState('');
  const [plan, setPlan] = useState({ key: '', text: '' });
  const selected = asDate(date);
  const week = Array.from({ length: 7 }, (_, i) => day(selected, i - ((selected.getDay() + 6) % 7)));
  const rows = db.rows
    .filter((r) => r.payload.date === date)
    .sort(
      (a, b) =>
        (a.payload.time || '99').localeCompare(b.payload.time || '99') ||
        Number(b.payload.priority) - Number(a.payload.priority),
    );
  const tasks = rows.filter((r) => r.payload.kind === 'Task');
  const done = tasks.filter((r) => r.payload.done).length;
  const key = JSON.stringify(rows);
  const active = rows.filter(
    ({ payload: p }) =>
      filter === 'All' || (filter === 'Notes' ? p.kind === 'Note' : p.kind === 'Task' && !p.done),
  );
  const visible = search.trim()
    ? db.rows.filter(({ payload: p }) => p.title.toLowerCase().includes(search.trim().toLowerCase()))
    : active;
  function choose(d: string) {
    setDate(d);
    setSearch('');
    setFilter('All');
    setDraft(null);
  }
  function edit(item: Item, row?: Row<Item>) {
    setCurrent(row);
    setDraft(item);
    setAsking(false);
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  return (
    <Frame theme="day" name="Daylight" navigation={navigation} {...db}>
      <div className="line title">
        <div>
          <small>Personal assistant</small>
          <h1>
            {day() === date ? 'Today' : selected.toLocaleDateString('en-US', { weekday: 'long' })}
            <em>.</em>
          </h1>
        </div>
        <div className="actions">
          <button onClick={() => choose(day())}>Today</button>
          <button onClick={() => choose(day(new Date(), 1))}>Tomorrow</button>
          <input
            type="date"
            aria-label="Jump to date"
            value={date}
            onChange={(e) => {
              if (e.target.value) choose(e.target.value);
            }}
          />
          <button className="primary" onClick={() => edit(blank(date))}>
            + New item
          </button>
        </div>
      </div>
      <div className="actions mode-switch">
        <button
          aria-pressed={!asking}
          onClick={() => {
            setAsking(false);
            setQuery('');
          }}
        >
          Quick capture
        </button>
        <button
          aria-pressed={asking}
          onClick={() => {
            setAsking(true);
            setDraft(null);
            setQuery('');
          }}
        >
          Ask Daylight
        </button>
      </div>
      <form
        className="command"
        onSubmit={(e) => {
          e.preventDefault();
          if (asking) {
            setAsked(query);
            setQuery('');
          } else edit(parse(query, date));
        }}
      >
        <span aria-hidden="true">✳</span>
        <input
          aria-label={asking ? 'Ask about your agenda' : 'Quick capture'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={300}
          placeholder={
            asking
              ? 'What is on my agenda tomorrow?'
              : 'Try “Call Sam tomorrow at 3pm !” or “Note: book ideas”'
          }
        />
        <button disabled={!query.trim()}>{asking ? 'Ask →' : 'Review ↗'}</button>
      </form>
      {asking && (
        <section className="card responses">
          <div className="actions">
            {['What’s next?', 'Priorities this week', 'Any conflicts?', 'My notes'].map((q) => (
              <button key={q} onClick={() => setAsked(q)}>
                {q}
              </button>
            ))}
          </div>
          {asked && (
            <div role="status">
              <p>
                <b>{asked}</b>
              </p>
              <p className="prose">
                {answerAgenda(
                  db.rows.map((r) => r.payload),
                  asked,
                  date,
                )}
              </p>
            </div>
          )}
        </section>
      )}
      {draft && (
        <form
          className="card editor"
          onSubmit={(e) => {
            e.preventDefault();
            db.run(async () => {
              if (!draft.title.trim()) throw Error('Add a title first.');
              await db.save({ ...draft, title: draft.title.trim() }, current);
              if (draft.time) onActivity?.('scheduled');
              choose(draft.date);
              setQuery('');
            });
          }}
        >
          <label>
            Title
            <input
              required
              autoFocus
              maxLength={300}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            Type
            <select
              value={draft.kind}
              onChange={(e) => setDraft({ ...draft, kind: e.target.value as Item['kind'], done: false })}
            >
              <option>Task</option>
              <option>Note</option>
            </select>
          </label>
          <label>
            Date
            <input
              type="date"
              required
              value={draft.date}
              onChange={(e) => setDraft({ ...draft, date: e.target.value })}
            />
          </label>
          <label>
            Time
            <input
              type="time"
              value={draft.time}
              onChange={(e) => setDraft({ ...draft, time: e.target.value })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={draft.priority}
              onChange={(e) => setDraft({ ...draft, priority: e.target.checked })}
            />{' '}
            Priority
          </label>
          <button className="primary">Save item</button>
          <button type="button" onClick={() => setDraft(null)}>
            Cancel
          </button>
        </form>
      )}
      <div className="split">
        <aside>
          <section className="sun card">
            <small>
              {selected.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
            </small>
            <h2>Daily brief</h2>
            <p className="prose" aria-live="polite">
              {plan.key === key ? plan.text : briefing(rows.map((r) => r.payload))}
            </p>
            {db.model && rows.length > 0 && (
              <button
                onClick={() =>
                  db.run(async () =>
                    setPlan({ key, text: await db.ask({ date, items: rows.map((r) => r.payload) }) }),
                  )
                }
              >
                Plan with local AI
              </button>
            )}
            <svg viewBox="0 0 400 132" aria-hidden="true">
              <circle cx="290" cy="90" r="78" fill="#ff643c" />
              <path d="M0 26Q90 2 230 84T400 64V132H0Z" fill="#ffac62" />
              <path d="M0 87Q55 124 205 90T400 76V132H0Z" fill="#183e40" />
              <path d="M0 108Q93 70 244 118T400 94V132H0Z" fill="#12262b" />
            </svg>
          </section>
          <section className="card">
            <div className="line">
              <h2>Progress</h2>
              <strong>
                {done} / {tasks.length}
              </strong>
            </div>
            <progress value={done} max={tasks.length || 1} aria-label="Daily progress" />
            <div className="actions">
              {rows.length > 0 && (
                <button
                  onClick={() =>
                    download(
                      date + '.txt',
                      rows
                        .map(({ payload: p }) => (p.done ? '✓ ' : '') + clock(p.time) + ' · ' + p.title)
                        .join('\n'),
                    )
                  }
                >
                  Export day ↓
                </button>
              )}
              {!db.rows.length && (
                <button
                  onClick={() =>
                    db.run(async () => {
                      for (const item of examples) await db.save(item);
                      choose(day());
                    })
                  }
                >
                  Load sample day
                </button>
              )}
            </div>
          </section>
        </aside>
        <section className="card agenda">
          <div className="line">
            <h2>Your agenda</h2>
            <div className="actions">
              {[-7, 7].map((n) => (
                <button
                  aria-label={n < 0 ? 'Previous week' : 'Next week'}
                  key={n}
                  onClick={() => choose(day(selected, n))}
                >
                  {n < 0 ? '←' : '→'}
                </button>
              ))}
            </div>
          </div>
          <div className="week">
            {week.map((d) => (
              <button key={d} aria-pressed={d === date} onClick={() => choose(d)}>
                {asDate(d).toLocaleDateString('en-US', { weekday: 'short' })}
                <b>{asDate(d).getDate()}</b>
                <i data-filled={db.rows.some((r) => r.payload.date === d)} />
              </button>
            ))}
          </div>
          <div className="line">
            <div className="actions">
              {['All', 'Open', 'Notes'].map((f) => (
                <button
                  key={f}
                  aria-pressed={!search.trim() && filter === f}
                  onClick={() => {
                    setSearch('');
                    setFilter(f);
                  }}
                >
                  {f}
                </button>
              ))}
            </div>
            <input
              type="search"
              aria-label="Search all days"
              placeholder="Search all days"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {!visible.length && (
            <p className="muted">
              {search.trim() ? 'No matching items.' : 'Nothing here yet. Add an item above.'}
            </p>
          )}
          {visible.map((r) => {
            const p = r.payload;
            return (
              <div key={r.id} className="entry">
                {p.kind === 'Task' ? (
                  <input
                    type="checkbox"
                    aria-label={'Complete ' + p.title}
                    checked={p.done}
                    onChange={() =>
                      db.run(async () => {
                        await db.save({ ...p, done: !p.done }, r);
                      })
                    }
                  />
                ) : (
                  <span>✎</span>
                )}
                <button className="item" onClick={() => edit(p, r)}>
                  {p.done ? <s>{p.title}</s> : p.title} {p.priority && <em>Priority</em>}
                  <span>
                    {search.trim() ? p.date + ' · ' : ''}
                    {p.kind === 'Note' ? 'Note' : clock(p.time)}
                  </span>
                </button>
                <button
                  aria-label={'Delete ' + p.title}
                  onClick={() =>
                    db.run(async () => {
                      if (confirm('Delete this item?')) {
                        await db.remove(r);
                        if (current?.id === r.id) setDraft(null);
                      }
                    })
                  }
                >
                  ×
                </button>
              </div>
            );
          })}
        </section>
      </div>
    </Frame>
  );
}
