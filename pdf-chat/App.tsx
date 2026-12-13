import React, { useEffect, useRef, useState } from 'react';
import { Frame, useRecords, download, type Mode } from '../ai-workspace/ui';
import { readPdf } from '../ai-workspace/pdf';
import { sample, extract, retrieve, type Book, type Source } from './search';
import './reader.css';

export default function App({ demo = false, navigation, onActivity }: Mode) {
  const db = useRecords<Book>(demo);
  const [id, setId] = useState(0);
  const row = db.rows.find((r) => r.id === id);
  const [unsaved, setUnsaved] = useState<Book>(sample);
  const book = row?.payload ?? unsaved;
  const [question, setQuestion] = useState('');
  const [source, setSource] = useState<Source>({ page: 1, text: '' });
  const [ai, setAI] = useState(false);
  const conversation = useRef<HTMLDivElement>(null);
  const reader = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState('');
  const page = (n: number) => setSource({ page: n, text: '' });
  function select(key: number, doc = sample) {
    setId(key);
    setUnsaved(doc);
    page(1);
    setQuestion('');
    setProblem('');
  }
  useEffect(() => {
    const el = conversation.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [book.turns]);
  useEffect(() => {
    const el = reader.current;
    if (!el) return;
    const hit = el.querySelector('mark');
    el.scrollTop = hit ? Math.max(0, hit.offsetTop - 70) : 0;
  }, [source]);
  async function update(next: Book) {
    if (row) await db.save(next, row);
    else setUnsaved(next);
  }
  const ask = (value: string) =>
    db.run(async () => {
      const q = value.trim();
      if (!q) return;
      const previous = book.turns.at(-1)?.question;
      const sources = retrieve(book.pages, q, previous);
      const turn = { question: q, sources, answer: extract(sources, q) };
      setProblem('');
      if (ai && sources.length) {
        try {
          turn.answer = await db.ask({ question: q, previous, sources });
        } catch {
          setProblem('Local AI unavailable. Showing extracts instead.');
        }
      }
      await update({ ...book, turns: [...book.turns, turn].slice(-40) });
      if (book.pages === sample.pages && /grant/i.test(q) && sources.some(s => s.page === 2)) onActivity?.('grant');
      setQuestion('');
      if (sources.length) setSource(sources[0]);
    });
  const text = book.pages[source.page - 1] || 'No selectable text on this page.';
  const at = source.text ? text.indexOf(source.text) : -1;
  const prompts =
    book.pages === sample.pages
      ? ['How much is the travel grant?', 'When do applications close?', 'Summarize the document']
      : ['Summarize the document'];
  return (
    <Frame theme="leaf" name="Leaflet" navigation={navigation} {...db}>
      <div className="line title">
        <div>
          <small>Document library</small>
          <h1>Chat with PDF</h1>
        </div>
        <div className="actions">
          <select aria-label="Open a document" value={id} onChange={(e) => select(Number(e.target.value))}>
            <option value="0">
              {unsaved.name} · {unsaved === sample ? 'sample' : 'unsaved'}
            </option>
            {db.rows.map((r) => (
              <option value={r.id} key={r.id}>
                #{r.id} {r.payload.name}
              </option>
            ))}
          </select>
          {row ? (
            <button
              onClick={() =>
                db.run(async () => {
                  if (confirm('Delete this document and its chat?')) {
                    await db.remove(row);
                    select(0);
                  }
                })
              }
            >
              Delete
            </button>
          ) : (
            <button
              onClick={() =>
                db.run(async () => {
                  const r = await db.save(book);
                  setId(r.id);
                  setUnsaved(sample);
                })
              }
            >
              Save to library
            </button>
          )}
          <label className="file primary">
            ↑ Open PDF
            <input
              type="file"
              accept=".pdf"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f)
                  db.run(async () => {
                    if (!row && unsaved !== sample && !confirm('Replace this unsaved document and chat?'))
                      return;
                    select(0, { name: f.name, pages: await readPdf(f), turns: [] });
                  });
              }}
            />
          </label>
        </div>
      </div>
      <div className="split">
        <section className="card paper" ref={reader} aria-label="Text from document" tabIndex={-1}>
          <div className="line tools">
            <strong>{book.name}</strong>
            <div className="actions">
              <button
                aria-label="Previous page"
                disabled={source.page === 1}
                onClick={() => page(source.page - 1)}
              >
                ‹
              </button>
              {source.page} / {book.pages.length}
              <button
                aria-label="Next page"
                disabled={source.page === book.pages.length}
                onClick={() => page(source.page + 1)}
              >
                ›
              </button>
            </div>
          </div>
          <article>
            <small>Page {source.page} · Text view</small>
            <div className="prose">
              {at < 0 ? (
                text
              ) : (
                <>
                  {text.slice(0, at)}
                  <mark>{source.text}</mark>
                  {text.slice(at + source.text.length)}
                </>
              )}
            </div>
          </article>
        </section>
        <section className="card chat">
          <div className="line">
            <h2>Conversation</h2>
            {book.turns.length > 0 && (
              <div className="actions">
                <button
                  onClick={() =>
                    download(
                      'chat.txt',
                      book.turns
                        .map((t) =>
                          [
                            t.question,
                            t.answer,
                            ...t.sources.map((s) => 'p. ' + s.page + ' — ' + s.text),
                          ].join('\n'),
                        )
                        .join('\n\n'),
                    )
                  }
                >
                  Export
                </button>
                <button
                  onClick={() =>
                    db.run(async () => {
                      if (confirm('Clear the conversation?')) {
                        await update({ ...book, turns: [] });
                        page(1);
                      }
                    })
                  }
                >
                  Clear
                </button>
              </div>
            )}
          </div>
          <div
            className="thread"
            ref={conversation}
            aria-live="polite"
            tabIndex={0}
            aria-label="Conversation history"
          >
            {!book.turns.length && (
              <div className="welcome">
                <div className="star" aria-hidden="true">
                  ✳
                </div>
                <h2>What would you like to know?</h2>
                <p>Ask about the text or start with a question below. Open a citation to check the source.</p>
                {prompts.map((q) => (
                  <button key={q} onClick={() => ask(q)}>
                    {q} ↗
                  </button>
                ))}
              </div>
            )}
            {book.turns.map((turn, i) => (
              <div key={i}>
                <p className="bubble">{turn.question}</p>
                <p className="prose">{turn.answer}</p>
                <div className="actions">
                  {turn.sources.map((s, j) => (
                    <button
                      className="citation"
                      aria-pressed={source.page === s.page && source.text === s.text}
                      title={s.text.slice(0,120)}
                      key={j}
                      onClick={() => {
                        setSource({ ...s });
                        if (book.pages === sample.pages && /grant/i.test(turn.question) && s.page === 2) onActivity?.('citation');
                        reader.current?.focus({ preventScroll: true });
                        reader.current?.scrollIntoView({ block: 'nearest' });
                      }}
                    >
                      Page {s.page} ↗
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {book.turns.length > 0 && <p className="line"><small>{book.turns.length} / 40 questions · {new Set(book.turns.flatMap(t => t.sources.map(s => s.page))).size} pages cited</small></p>}
          {problem && <p role="status">{problem}</p>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(question);
            }}
          >
            <input
              aria-label="Question"
              value={question}
              maxLength={500}
              placeholder="Ask about this PDF…"
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button className="primary" disabled={!question.trim()} aria-label="Send question">
              ↑
            </button>
          </form>
          {db.model && (
            <label>
              <input type="checkbox" checked={ai} onChange={(e) => setAI(e.target.checked)} /> Synthesize with
              local AI
            </label>
          )}
          <p className="muted">
            {ai ? 'Check AI answers against the source.' : 'Local text retrieval · Extractive answers'} ·{' '}
            {row ? 'Last 40 turns saved' : 'Save to keep the last 40 turns'}
          </p>
        </section>
      </div>
    </Frame>
  );
}
