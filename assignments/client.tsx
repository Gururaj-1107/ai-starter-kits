import { Workbench } from '../ops/workbench';
import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell, type User } from '../ops/client';

type Assignment = { id: string; title: string; instructions: string };
type Submission = { id: string; assignmentId: string; title: string; response: string; feedback: string | null };

function ReviewBoard({ user }: { user: User }) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reviewer = user.role === 'reviewer';

  async function refresh() {
    const [assignments, submissions] = await Promise.all([call<Assignment[]>('assignments'), call<Submission[]>('submissions')]);
    setAssignments(assignments);
    setSubmissions(submissions);
  }
  useEffect(() => { void refresh().catch((error: Error) => setError(error.message)); }, []);

  async function submit(event: FormEvent<HTMLFormElement>, path: string, success: string) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await call(path, 'POST', Object.fromEntries(new FormData(form)));
      form.reset();
      await refresh();
      setMessage(success);
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  return <>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {reviewer && <section aria-labelledby="publish-heading"><h2 id="publish-heading">Publish an assignment</h2>
      <form onSubmit={(event) => void submit(event, 'assignments', 'Assignment published.')}>
        <label>Title <input name="title" required maxLength={100} /></label>
        <label>Instructions <textarea name="instructions" required maxLength={1200} /></label>
        <button disabled={busy}>Publish assignment</button>
      </form></section>}
    <section aria-labelledby="assignment-heading"><h2 id="assignment-heading">Assignments</h2>
      {assignments.length === 0 && <p>No assignments have been published.</p>}
      {assignments.map((assignment) => <article key={assignment.id}><h3>{assignment.title}</h3><p>{assignment.instructions}</p>
        {!reviewer && !submissions.some(({ assignmentId }) => assignmentId === assignment.id) &&
          <form onSubmit={(event) => void submit(event, `assignments/${assignment.id}/submissions`, 'Response submitted.')}>
            <label>Response <textarea name="response" required maxLength={1200} /></label>
            <button disabled={busy}>Submit response</button>
          </form>}
      </article>)}
    </section>
    <section aria-labelledby="submission-heading"><h2 id="submission-heading">{reviewer ? 'Review queue' : 'My submissions'}</h2>
      {submissions.length === 0 && <p>No submissions yet.</p>}
      {submissions.map((submission) => <article key={submission.id}><h3>{submission.title}</h3><p>{submission.response}</p>
        {submission.feedback ? <p><strong>Feedback:</strong> {submission.feedback}</p> : reviewer ?
          <form onSubmit={(event) => void submit(event, `submissions/${submission.id}/review`, 'Feedback published.')}>
            <label>Feedback <textarea name="feedback" required maxLength={1200} /></label>
            <button disabled={busy}>Publish feedback</button>
          </form> : <p>Awaiting review</p>}
      </article>)}
    </section>
  </>;
}

export default function AppScreen() {
  return <Workbench name="Coursework" tone="#373b94" layout="board">
    <OpsShell title="Assignment Review">
  {(user) => <ReviewBoard key={user.id} user={user} />}
</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
