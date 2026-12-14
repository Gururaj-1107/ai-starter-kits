import { Workbench } from '../ops/workbench';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell, type User } from '../ops/client';

type Article = { id: string; slug: string; title: string; body: string; revision: number; state: string; publicRevision: number | null };
function PublicArticle({ slug }: { slug: string }) {
  const [article, setArticle] = useState<Pick<Article, 'title' | 'body' | 'revision'>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void call<Pick<Article, 'title' | 'body' | 'revision'>>(`public/articles/${encodeURIComponent(slug)}`).then(setArticle).catch(() => setFailed(true));
  }, [slug]);
  return <main><p><a href="/">Back to publishing desk</a></p>
    {article ? <article><h1>{article.title}</h1><p>Published revision {article.revision}</p>
      {article.body.split(/\n+/u).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</article>
      : failed ? <h1>Published article unavailable</h1> : <p role="status">Loading published article…</p>}
  </main>;
}
function Publishing({ user }: { user: User }) {
  const [articles, setArticles] = useState<Article[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const author = user.role === 'author';
  const refresh = async () => setArticles(await call<Article[]>('articles'));
  useEffect(() => { void refresh().catch((cause: Error) => setError(cause.message)); }, []);
  async function act(path: string, method: string, payload?: unknown) {
    setBusy(true); setError(''); setMessage('');
    try { await call(path, method, payload); await refresh(); setMessage('Article updated.'); return true; }
    catch (cause) { setError((cause as Error).message); return false; }
    finally { setBusy(false); }
  }
  function transition(article: Article, action: string) {
    void act(`articles/${article.id}/transition`, 'POST', { action, revision: article.revision });
  }
  return <>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {author && <section><h2>New draft</h2><form onSubmit={async (event) => {
      event.preventDefault(); const form = event.currentTarget;
      if (await act('articles', 'POST', Object.fromEntries(new FormData(form)))) form.reset();
    }}>
      <label>Title <input name="title" maxLength={120} required /></label>
      <label>Link slug <input name="slug" placeholder="community-news" maxLength={80} pattern={'[a-z0-9]+(?:\\x2d[a-z0-9]+)*'} required /></label>
      <label>Body <textarea name="body" rows={5} maxLength={7000} required /></label>
      <button disabled={busy}>Create draft</button>
    </form></section>}
    <section><h2>{author ? 'My articles' : 'Publishing queue'}</h2>
      <button disabled={busy} onClick={() => void refresh().catch((cause: Error) => setError(cause.message))}>Refresh articles</button>
      {!articles.length && <p>No articles in this view.</p>}
      {articles.map((article) => <article key={article.id}>
        <h3>{article.title}</h3><p>Revision {article.revision} · {article.state}</p><p>{article.body}</p>
        {article.publicRevision && <a href={`?article=${encodeURIComponent(article.slug)}`} target="_blank" rel="noreferrer">Open published article</a>}
        {author && ['draft', 'published'].includes(article.state) && <details><summary>Edit article</summary>
          <form key={article.revision} onSubmit={(event) => {
            event.preventDefault();
            void act(`articles/${article.id}`, 'PATCH', { ...Object.fromEntries(new FormData(event.currentTarget)), revision: article.revision });
          }}>
            <label>Title <input name="title" defaultValue={article.title} maxLength={120} required /></label>
            <label>Body <textarea name="body" defaultValue={article.body} rows={5} maxLength={7000} required /></label>
            <button disabled={busy}>Save as draft revision</button>
          </form>
        </details>}
        {author && article.state === 'draft' && <button disabled={busy} onClick={() => transition(article, 'submit')}>Request review</button>}
        {!author && article.state === 'review' && <>
          <button disabled={busy} onClick={() => transition(article, 'approve')}>Approve revision</button>
          <button disabled={busy} onClick={() => transition(article, 'return')}>Return to draft</button>
        </>}
        {!author && article.state === 'approved' && <button disabled={busy} onClick={() => transition(article, 'publish')}>Publish approved revision</button>}
      </article>)}
    </section>
  </>;
}
export default function AppScreen() {
  const slug = new URL(location.href).searchParams.get('article');
  return <Workbench name="Editorial" tone="#663744" layout="journal">
    {slug ? <PublicArticle slug={slug} />
  : <OpsShell title="Content Publishing Desk">{(user) => <Publishing user={user} />}</OpsShell>}
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
