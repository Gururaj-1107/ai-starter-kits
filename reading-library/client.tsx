import { Workbench } from '../ops/workbench';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Desk, useDesk } from '../local-workspace/desk';

type Paper = { id: number; title: string; topic: string; doi: string | null; stage: string; notes: string };
function Library() {
  const { data: papers, error, busy, act } = useDesk<Paper[]>('papers', []);
  const [topic, setTopic] = useState('');
  return <Desk title="Research Reading Library" description="Organize papers by topic and keep annotations with each citation."
    error={error} busy={busy} loadDemo={() => void act('demo', 'POST')}>
    <section><h2>Add a paper</h2>
      <form onSubmit={async (event) => { event.preventDefault(); const form = event.currentTarget;
        if (await act('papers', 'POST', Object.fromEntries(new FormData(form)))) form.reset(); }}>
        <label>Title <input name="title" required maxLength={180} /></label>
        <label>Topic <input name="topic" required maxLength={70} /></label>
        <label>DOI <input name="doi" maxLength={190} /></label>
        <button disabled={busy}>Add paper</button>
      </form>
    </section>
    <section><h2>Reading queue</h2>
      <label>Filter by topic <select value={topic} onChange={(event) => setTopic(event.target.value)}>
        <option value="">All topics</option>{[...new Set(papers.map((paper) => paper.topic))].map((value) => <option key={value}>{value}</option>)}
      </select></label>
      {!papers.length && <p>Add a paper or load a synthetic example.</p>}
      {papers.filter((paper) => !topic || paper.topic === topic).map((paper) => <article key={paper.id}>
        <h3>{paper.title}</h3><p>{paper.topic} · {paper.stage}{paper.doi && ` · ${paper.doi}`}</p>
        <form key={`${paper.stage}-${paper.notes}`} onSubmit={(event) => {
          event.preventDefault(); void act(`papers/${paper.id}`, 'PATCH', Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <label>Reading stage <select name="stage" defaultValue={paper.stage}><option value="queued">Queued</option>
            <option value="reading">Reading</option><option value="annotated">Annotated</option></select></label>
          <label>Annotation <textarea name="notes" maxLength={3000} defaultValue={paper.notes} /></label>
          <button disabled={busy}>Save reading progress</button>
        </form>
      </article>)}
    </section>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Research library" tone="#784636" layout="journal">
    <Library />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
