import { Workbench } from '../ops/workbench';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell, type User } from '../ops/client';

type Question = { text: string; options: string[]; answer?: number };
type Quiz = { id: string; title: string; published?: boolean; questions: Question[]; score?: number | null; total?: number };
function Classroom({ user }: { user: User }) {
  const [items, setItems] = useState<Quiz[]>([]);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const teacher = user.role === 'teacher';
  const refresh = async () => setItems(await call<Quiz[]>('quizzes'));
  useEffect(() => { void refresh().catch((cause: Error) => setError(cause.message)); }, []);
  async function act(path: string, body?: unknown) {
    setBusy(true); setError(''); setMessage('');
    try { await call(path, 'POST', body); await refresh(); setMessage('Quiz updated.'); return true; }
    catch (cause) { setError((cause as Error).message); return false; }
    finally { setBusy(false); }
  }
  return <>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {teacher && <section><h2>Create a quiz</h2><form onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const questions = Array.from({ length: count }, (_, index) => ({
        text: data.get(`question-${index}`), options: data.getAll(`option-${index}`), answer: Number(data.get(`answer-${index}`)),
      }));
      if (await act('quizzes', { title: data.get('title'), questions })) { form.reset(); setCount(1); }
    }}>
      <label>Quiz title <input name="title" required maxLength={120} /></label>
      {Array.from({ length: count }, (_, index) => <fieldset key={index}><legend>Question {index + 1}</legend>
        <label>Question text <input name={`question-${index}`} maxLength={260} required /></label>
        {[1, 2, 3].map((number) => <label key={number}>Option {number} <input name={`option-${index}`} maxLength={100} required /></label>)}
        <label>Correct option <select name={`answer-${index}`}>{[1, 2, 3].map((value) =>
          <option key={value} value={value - 1}>{value}</option>)}</select></label>
      </fieldset>)}
      <button type="button" disabled={busy || count >= 10} onClick={() => setCount(count + 1)}>Add question</button>
      {count > 1 && <button type="button" disabled={busy} onClick={() => setCount(count - 1)}>Remove last question</button>}
      <button disabled={busy}>Save draft quiz</button>
    </form></section>}
    <section><h2>{teacher ? 'My quizzes' : 'Published quizzes'}</h2>
      <button disabled={busy} onClick={() => void refresh().catch((cause: Error) => setError(cause.message))}>Refresh quizzes</button>
      {!items.length && <p>No quizzes yet.</p>}
      {items.map((item) => <article key={item.id}><h3>{item.title}</h3>
        {teacher ? <>
          <p>{item.published ? 'Published' : 'Draft'} · {item.questions.length} questions</p>
          {!item.published && <button disabled={busy} onClick={() => void act(`quizzes/${item.id}/publish`)}>Publish quiz</button>}
        </> : item.score != null ? <p>Your score: {item.score} / {item.total}</p>
          : <form onSubmit={(event) => {
            event.preventDefault(); const fields = new FormData(event.currentTarget);
            void act(`quizzes/${item.id}/attempt`, { answers: item.questions.map((_question, index) => Number(fields.get(`answer-${index}`))) });
          }}>
            {item.questions.map(({ text, options }, index) => <fieldset key={index}><legend>{text}</legend>
              {options.map((option, code) => <label key={code}><input type="radio" name={`answer-${index}`} value={code} required /> {option}</label>)}
            </fieldset>)}
            <button disabled={busy}>Submit attempt</button>
          </form>}
      </article>)}
    </section>
  </>;
}
export default function AppScreen() {
  return <Workbench name="Quiz room" tone="#584b95" layout="board">
    <OpsShell title="Classroom Quiz">{(user) => <Classroom user={user} />}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
