import { Workbench } from '../ops/workbench';
import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, call, type User } from '../ops/client';
import '../ops/queue.css';

const locales = { de: 'German', es: 'Spanish', fr: 'French', ja: 'Japanese' };
const outcomes = { pending: 'Pending review', approved: 'Approved', changes_requested: 'Changes requested' };
type Outcome = Exclude<keyof typeof outcomes, 'pending'>;
type Draft = { id: string; authorId: string; title: string; locale: keyof typeof locales; source: string; draft: string;
  revision: number; status: keyof typeof outcomes; reviews: { revision: number; outcome: Outcome; note: string }[] };

function Translations({ user }: { user: User }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const reviewer = user.role === 'reviewer';
  const pending = drafts.filter((draft) => draft.status === 'pending' && draft.authorId !== user.id).length;

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setStatus('');
    setError('');
    try { setStatus(await action()); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  async function refresh() {
    setDrafts(await call<Draft[]>('translations'));
    return '';
  }
  useEffect(() => { void run(refresh); }, []);

  function submit(event: FormEvent<HTMLFormElement>, item?: Draft, review = false) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    void run(async () => {
      const path = item ? `translations/${item.id}/${review ? 'review' : 'revise'}` : 'translations';
      await call(path, 'POST', { ...values, ...(item && { revision: item.revision }) });
      form.reset();
      await refresh();
      if (review) return 'Review recorded.';
      return item ? 'Revision submitted.' : 'Translation submitted.';
    });
  }

  return <>
    {error && <p role="alert">{error}</p>}
    <p className="queue-feedback" role="status">{busy ? 'Loading translations…' : status}</p>
    <div className="queue-layout">
      {!reviewer ? <form onSubmit={submit}><fieldset disabled={busy}>
        <legend>Submit a translation</legend>
        <label>Title <input name="title" maxLength={120} required /></label>
        <label>Target language <select name="locale">{Object.entries(locales).map(([code, label]) => <option value={code} key={code}>{label}</option>)}</select></label>
        <label>Source text <textarea name="source" maxLength={1200} rows={3} required /></label>
        <label>Translated draft <textarea name="draft" maxLength={1200} rows={3} required /></label>
        <button>Submit translation</button>
      </fieldset></form> : <section><h2>Pending review</h2><p>{pending} {pending === 1 ? 'draft' : 'drafts'} ready for review</p></section>}
      <section><h2>{reviewer ? 'Review queue' : 'Your translations'}</h2>
        <button disabled={busy} onClick={() => void run(refresh)}>Refresh queue</button>
        {!busy && drafts.length === 0 && <p>No translations yet.</p>}
        <ul className="queue-list">{drafts.map((item) => <li key={item.id}>
          <div className="queue-item-heading"><h3 className="queue-text">{item.title}</h3><span className="queue-state">{outcomes[item.status]}</span></div>
          <p>{locales[item.locale]} · Revision {item.revision}</p>
          <div className="queue-compare"><div><strong>Source text</strong><p className="queue-text">{item.source}</p></div>
            <div><strong>Translation</strong><p lang={item.locale} className="queue-text">{item.draft}</p></div></div>
          {item.reviews.length > 0 && <details open={item.status === 'changes_requested'}><summary>Review history</summary>
            <ul>{item.reviews.map((entry) => <li key={entry.revision}><strong>Revision {entry.revision} · {outcomes[entry.outcome]}</strong>
              <p className="queue-text">{entry.note}</p></li>)}</ul></details>}
          {reviewer && item.status === 'pending' && item.authorId !== user.id && <form onSubmit={(event) => submit(event, item, true)}>
            <fieldset disabled={busy}><legend>Review revision {item.revision}</legend>
              <label>Decision <select name="outcome"><option value="approved">Approve</option><option value="changes_requested">Request changes</option></select></label>
              <label>Reviewer feedback <textarea name="note" maxLength={500} rows={2} required /></label><button>Record review</button>
            </fieldset>
          </form>}
          {!reviewer && item.status === 'changes_requested' && <form key={item.revision} onSubmit={(event) => submit(event, item)}>
            <fieldset disabled={busy}><legend>Update translation</legend><label>Revised draft <textarea name="draft" maxLength={1200} defaultValue={item.draft} rows={3} required /></label>
              <button>Submit revision</button></fieldset>
          </form>}
        </li>)}</ul>
      </section>
    </div>
  </>;
}

export default function AppScreen() {
  return <Workbench name="Language desk" tone="#5e4482" layout="journal">
    <OpsShell title="Translation Review Queue">
  {(user) => <Translations key={`${user.id}:${user.role}`} user={user} />}
</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
