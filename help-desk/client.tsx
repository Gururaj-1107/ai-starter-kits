/// <reference types="vite/client" />
import { Workbench } from '../ops/workbench';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

type Article = { id: number; title: string; body: string };

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path}`, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'Request failed.');
  return data;
}

function HelpDesk() {
  const [articles, setArticles] = useState<Article[]>();
  const [query, setQuery] = useState('');
  const [chat, setChat] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');

  function report(error: unknown) {
    setError(error instanceof Error ? error.message : 'Request failed.');
  }

  useEffect(() => {
    void api<Article[]>('articles').then(setArticles).catch(report);
    void api<{ chatbot: boolean }>('health').then(({ chatbot }) => setChat(chatbot)).catch(report);
  }, []);

  return <main>
    <h1>Help Desk</h1>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={(event) => {
      event.preventDefault();
      setError('');
      void api<Article[]>(`articles?q=${encodeURIComponent(query)}`).then(setArticles).catch(report);
    }}>
      <label>Search articles <input type="search" value={query} maxLength={160} onChange={(event) => setQuery(event.target.value)} /></label>
      <button>Search</button>
    </form>
    {!articles && !error && <p role="status">Loading articles…</p>}
    {articles?.length === 0 && <p role="status">No matching articles.</p>}
    {articles?.map((article) => <article key={article.id}><h2>{article.title}</h2><p>{article.body}</p></article>)}
    {chat && <section>
      <h2>Ask the help desk</h2>
      <form onSubmit={(event) => {
        event.preventDefault();
        setError('');
        setAnswer('');
        void api<{ answer: string }>('chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }),
        }).then(({ answer }) => setAnswer(answer)).catch(report);
      }}>
        <label>Question <input required maxLength={280} value={question} onChange={(event) => setQuestion(event.target.value)} /></label>
        <button>Ask</button>
      </form>
      <p role="status">{answer}</p>
    </section>}
  </main>;
}

export default function AppScreen() {
  return <Workbench name="Campus support" tone="#235a7d" layout="journal">
    <HelpDesk />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
