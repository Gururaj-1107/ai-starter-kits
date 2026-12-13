import React, { useState } from 'react';
import { Frame, download, useRecords, type Mode } from '../ai-workspace/ui';
import { readPdf } from '../ai-workspace/pdf';
import { analyze, example, type Profile } from './analysis';
import './folio.css';

export default function App({ demo = false, navigation, onActivity }: Mode) {
  const db = useRecords<Profile>(demo);
  const [draft, setDraft] = useState(example);
  const [profile, setProfile] = useState<Profile | null>(example);
  const [coach, setCoach] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const reviews = db.rows.filter(row => row.payload.role.toLowerCase().includes(roleFilter.trim().toLowerCase()));
  const [history, setHistory] = useState(false);
  const [notice, setNotice] = useState('');
  const report = profile && analyze(profile);
  function edit(data: Profile) {
    setDraft(data);
    setProfile(null);
    setCoach('');
    setNotice('');
  }
  function load(data: Profile) {
    const clean = { role: data.role.trim(), job: data.job.trim(), resume: data.resume.trim() };
    edit(clean);
    setProfile(clean);
    setHistory(false);
  }
  const saved = db.rows.some(
    ({ payload: p }) => p.role === draft.role && p.job === draft.job && p.resume === draft.resume,
  );
  return (
    <Frame theme="folio" name="Folio" navigation={navigation} {...db}>
      <div className="line title">
        <div>
          <small>Resume studio</small>
          <h1>Find your fit.</h1>
        </div>
        <button onClick={() => setHistory(!history)} aria-expanded={history}>
          Saved reviews ({db.rows.length})
        </button>
      </div>
      {history && (
        <section className="card saved">
          {!db.rows.length && <p>Save a review to compare versions here.</p>}
          {db.rows.length > 0 && <label>Filter saved roles<input type="search" value={roleFilter} onChange={e => setRoleFilter(e.target.value)} /></label>}
          {db.rows.length > 0 && !reviews.length && <p>No saved roles match.</p>}
          {reviews.map((row) => (
            <div key={row.id} className="line">
              <button onClick={() => load(row.payload)}>
                {row.payload.role} · #{row.id} · {analyze(row.payload).score}/100
              </button>
              <button onClick={() => db.run(() => db.remove(row))}>Delete</button>
            </div>
          ))}
        </section>
      )}
      <div className="split">
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !draft.role.trim() ||
              draft.job.trim().length < 3 ||
              draft.resume.trim().length < 10 ||
              !analyze(draft).targets.length
            ) {
              setNotice('Enter a role, resume and specific job requirements.');
              return;
            }
            load(draft);
          }}
        >
          <div className="line">
            <h2>Application</h2>
            <div className="actions">
              <button type="button" onClick={() => load(example)}>
                Sample
              </button>
              <button type="button" onClick={() => edit({ role: '', job: '', resume: '' })}>
                Clear
              </button>
            </div>
          </div>
          <label>
            Target role
            <input
              required
              maxLength={100}
              value={draft.role}
              onChange={(e) => edit({ ...draft, role: e.target.value })}
            />
          </label>
          <label>
            Job description
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={12000}
              value={draft.job}
              onChange={(e) => edit({ ...draft, job: e.target.value })}
            />
          </label>
          <div className="line">
            <label htmlFor="resume">Resume text</label>
            <label className="file">
              ↑ Import PDF
              <input
                type="file"
                accept=".pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f)
                    db.run(async () => {
                      const resume = (await readPdf(f)).join('\n');
                      if (resume.length > 40000) throw Error('Use a resume under 40,000 characters.');
                      edit({ ...draft, resume });
                    });
                }}
              />
            </label>
          </div>
          <textarea
            id="resume"
            rows={10}
            required
            minLength={10}
            maxLength={40000}
            value={draft.resume}
            onChange={(e) => edit({ ...draft, resume: e.target.value })}
          />
          <button className="primary wide">
            Analyze resume <span>→</span>
          </button>
          {notice && <p role="status">{notice}</p>}
        </form>
        {profile && report ? (
          <div key={profile.role} className="result">
            <section className="match">
              <div
                className="gauge"
                style={{ background: 'conic-gradient(#bef883 ' + report.score + '%,#366054 0)' }}
              >
                <div>
                  <strong>{report.score}</strong> / 100
                </div>
              </div>
              <div>
                <small>Resume match</small>
                <h2>{profile.role}</h2>
                {report.stats.map(([label, n]) => (
                  <div key={label} className="bar">
                    <span>{label}</span>
                    <progress max="100" value={n} aria-label={label} />
                    {n}%
                  </div>
                ))}
              </div>
            </section>
            <section className="card">
              <div className="line">
                <h2>Keyword coverage</h2>
                <strong>
                  {report.matched.length} / {report.targets.length}
                </strong>
              </div>
              <div className="tags">
                {report.matched.map((t) => (
                  <span key={t}>✓ {t}</span>
                ))}
                {report.missing.map((t) => (
                  <span className="missing" key={t}>
                    + {t}
                  </span>
                ))}
              </div>
              <h2>Next edits</h2>
              <ol>
                {report.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ol>
              <p className="muted">
                Writing guide based on keyword overlap (60%), structure (20%) and quantified action statements
                (20%). Hiring outcomes may differ.
              </p>
              {db.model && (
                <button onClick={() => db.run(async () => setCoach(await db.ask(profile)))}>
                  Ask local AI for a rewrite
                </button>
              )}
              {coach && <p className="prose">{coach}</p>}
              <div className="actions">
                <button
                  className="primary"
                  disabled={saved}
                  onClick={() =>
                    db.run(async () => {
                      await db.save(profile);
                      onActivity?.('review');
                      setNotice('Review saved.');
                    })
                  }
                >
                  {saved ? 'Saved ✓' : 'Save review'}
                </button>
                <button
                  onClick={() =>
                    download(
                      'review.txt',
                      [
                        profile.role,
                        report.score + '/100',
                        'Matched: ' + report.matched.join(', '),
                        'Missing: ' + report.missing.join(', '),
                        ...report.tips,
                        coach,
                      ].join('\n\n'),
                    )
                  }
                >
                  Download report ↓
                </button>
              </div>
            </section>
          </div>
        ) : (
          <section className="card empty">
            <h2>Ready when you are.</h2>
            <p>Compare your experience against the role to see missing keywords and writing suggestions.</p>
          </section>
        )}
      </div>
    </Frame>
  );
}
