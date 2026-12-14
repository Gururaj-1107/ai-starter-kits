import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, type User } from '../ops/client';
import { useDesk } from '../local-workspace/desk';

type Proposal = { id: string; title: string; abstract: string; authorEmail?: string; assigned?: number; reviewed?: number;
  score?: number | null; feedback?: string | null };
function ReviewDesk({ user }: { user: User }) {
  const { data, error, busy, act } = useDesk<Proposal[]>('proposals', []);
  return <>
    {error && <p role="alert">{error}</p>}
    {user.role === 'author' && <section><h2>Submit a proposal</h2><form onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (await act('proposals','POST',Object.fromEntries(new FormData(form)))) form.reset();
    }}><p>Keep names and affiliations out of the title and abstract for anonymous review.</p>
      <label>Title <input name="title" maxLength={150} required /></label>
      <label>Abstract <textarea name="abstract" maxLength={4000} required /></label>
      <button disabled={busy}>Submit proposal</button></form></section>}
    <section><h2>{user.role === 'reviewer' ? 'Assigned proposals' : user.role === 'chair' ? 'Conference submissions' : 'My proposals'}</h2>
      {!data.length && <p>No proposals here yet.</p>}
      {data.map((proposal) => <article key={proposal.id}><h3>{proposal.title}</h3><p>{proposal.abstract}</p>
        {user.role === 'chair' && <><p>{proposal.authorEmail} · {proposal.reviewed} of {proposal.assigned} reviews complete</p>
          <form onSubmit={async (event) => {
            event.preventDefault(); const form = event.currentTarget;
            if (await act(`proposals/${proposal.id}/assign`,'POST',Object.fromEntries(new FormData(form)))) form.reset();
          }}><label>Reviewer account ID <input name="reviewer" maxLength={150} required /></label><button disabled={busy}>Assign reviewer</button></form></>}
        {user.role === 'reviewer' && (proposal.score ? <p>Review submitted · {proposal.score}/5 · {proposal.feedback}</p> :
          <form onSubmit={(event) => {
            event.preventDefault(); const values = new FormData(event.currentTarget);
            void act(`proposals/${proposal.id}/review`,'POST',{score:Number(values.get('score')),feedback:values.get('feedback')});
          }}><label>Score (1 to 5) <input name="score" type="number" min={1} max={5} required /></label>
            <label>Feedback <textarea name="feedback" maxLength={2000} required /></label><button disabled={busy}>Submit review</button>
          </form>)}
      </article>)}
    </section>
  </>;
}
export default function AppScreen() {
  return <Workbench name="Program committee" tone="#5c4384" layout="journal">
    <OpsShell title="Conference Proposal Review">{(user) => <ReviewDesk user={user} />}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
