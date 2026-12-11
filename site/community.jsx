import React, { useEffect, useRef, useState } from 'react';
import { archiveBytes, communityCategories, screenshotBytes, screenshotType } from '../community/contract.mjs';
import curated from '../community/curated.json';
import './community.css';

const base = '/api/v1/community';
const collection = '?view=community';
const labels = { draft: 'Draft', pending: 'In review', changes_requested: 'Changes requested', published: 'Published', withdrawn: 'Withdrawn' };

async function api(path, { method = 'GET', data, file, headers } = {}) {
  const response = await fetch(path.startsWith('/api/') ? path : base + path, {
    method, headers: file ? headers : data === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: file || (data === undefined ? undefined : JSON.stringify(data)),
  });
  const value = await response.json().catch(() => null);
  if (!response.ok || !value) throw new Error(value?.error ?? 'Community templates are temporarily unavailable.');
  return value;
}

async function upload(id, slot, file) {
  if (!file.size || file.size > (slot === 'archive' ? archiveBytes : screenshotBytes)) {
    throw new Error('Use a ZIP up to 16 MiB and screenshots up to 2 MiB each.');
  }
  const bytes = await file.arrayBuffer();
  const type = slot === 'archive' ? 'application/zip' : screenshotType(new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength)));
  if (!type) throw new Error('Choose PNG, JPEG, or WebP screenshots.');
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    (byte) => byte.toString(16).padStart(2, '0')).join('');
  await api(`/submissions/${id}/${slot}`, { method: 'PUT', file, headers: {
    'Content-Type': type, 'X-Upload-Length': String(file.size), 'X-Upload-Sha256': hash,
  } });
}

async function readManifest(file) {
  if (!file || file.size > archiveBytes) throw new Error('Choose a project ZIP up to 16 MiB.');
  const { inspectCommunityPackage } = await import('../community/package.mjs');
  return inspectCommunityPackage(new Uint8Array(await file.arrayBuffer()));
}

function ProjectForm({ detail, onUpload, busy }) {
  const existing = detail?.submission;
  const assets = new Set(detail?.assets.map(({ slot }) => slot));
  return <form className="community-form" onSubmit={(event) => {
    event.preventDefault();
    onUpload(new FormData(event.currentTarget), detail);
  }}>
    <fieldset disabled={busy}>
      {!existing && <>
        <label>Template name<input name="title" required minLength={3} maxLength={100} /></label>
        <label>Description<textarea name="description" required minLength={20} maxLength={2000} rows={4} /></label>
        <label>Category<select name="category" required>{communityCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label>Live demo URL <small>Optional HTTPS link</small><input name="demoUrl" type="url" maxLength={500} /></label>
        <label>Source URL <small>Optional HTTPS link</small><input name="sourceUrl" type="url" maxLength={500} /></label>
      </>}
      {!assets.has('archive') && <label>Project ZIP <small>Up to 16 MiB</small><input name="archive" type="file" accept=".zip,application/zip" required /></label>}
      {!existing && <label>Screenshots <small>One to three PNG, JPEG, or WebP files, up to 2 MiB each</small>
        <input name="screenshots" type="file" accept="image/png,image/jpeg,image/webp" required multiple />
      </label>}
      {existing && Array.from({ length: existing.screenshotCount }, (_, index) => String(index + 1))
        .filter((slot) => !assets.has(slot)).map((slot) => <label key={slot}>Screenshot {slot}
          <input name={`screenshot-${slot}`} type="file" accept="image/png,image/jpeg,image/webp" required />
        </label>)}
      {!existing && <label className="community-checkbox"><input name="rights" type="checkbox" required />
        I can publish this project under MIT and have included the required notices and example configuration.
      </label>}
      <button type="submit" className="primary">{busy ? 'Uploading…' : 'Submit for review'}</button>
    </fieldset>
  </form>;
}

function Screenshot({ src, alt }) {
  return <img className="community-screenshot" src={src} alt={alt} loading="lazy" />;
}

function Listing({ template }) {
  return <>
    <p className="community-meta">{template.category} · v{template.version} · MIT · by {template.author}</p>
    <p className="community-description">{template.description}</p>
    <div className="community-actions">
      <a className="primary" href={template.archiveUrl}>Download ZIP</a>
      {template.demoUrl && <a className="secondary" href={template.demoUrl} target="_blank" rel="noopener noreferrer">Open live demo ↗</a>}
      {template.sourceUrl && <a className="secondary" href={template.sourceUrl} target="_blank" rel="noopener noreferrer">View source ↗</a>}
    </div>
    <div className="community-previews">{template.screenshots.map((src, index) => <Screenshot src={src} key={src} alt={`${template.title} preview ${index + 1}`} />)}</div>
    <p className="community-meta">React · Node.js · PostgreSQL · Docker Compose</p>
    <p className="community-meta">ZIP checksum <code>{template.sha256}</code></p>
  </>;
}

function Review({ detail, busy, onDecision }) {
  const [digest, setDigest] = useState('');
  const [verified, setVerified] = useState(false);
  const [note, setNote] = useState('');
  const checksum = detail.assets.find(({ slot }) => slot === 'archive')?.sha256;
  const assetUrl = (slot) => `${base}/submissions/${detail.submission.id}/${slot}`;
  return <>
    <p className="community-description">{detail.submission.description}</p>
    <a className="secondary" href={assetUrl('archive')}>Download submission ZIP</a>
    <div className="community-previews">{detail.assets.filter(({ slot }) => slot !== 'archive').map(({ slot }) =>
      <Screenshot key={slot} src={assetUrl(slot)} alt={`Submitted screenshot ${slot}`} />)}</div>
    <p className="community-meta">Expected checksum <code>{checksum}</code></p>
    <form className="community-form" onSubmit={(event) => { event.preventDefault(); onDecision({ decision: 'approve', sha256: digest.trim().toLowerCase(), verified }); }}>
      <fieldset disabled={busy}>
        <label>Verified ZIP checksum<input value={digest} onChange={(event) => setDigest(event.target.value)} required pattern="[0-9a-fA-F]{64}" maxLength={64} /></label>
        <label className="community-checkbox"><input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} required />
          I checked the archive, licensing, screenshots, and Docker setup in an isolated environment.
        </label>
        <button type="submit" className="primary" disabled={!verified || digest.trim().toLowerCase() !== checksum}>Approve and publish</button>
      </fieldset>
    </form>
    <form className="community-form" onSubmit={(event) => { event.preventDefault(); onDecision({ decision: 'request_changes', note }); }}>
      <fieldset disabled={busy}>
        <label>Review feedback<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={3} required /></label>
        <button type="submit" className="secondary">Request changes</button>
      </fieldset>
    </form>
  </>;
}

export default function Community({ listingId, navigate }) {
  const [capability, setCapability] = useState(null);
  const [session, setSession] = useState(null);
  const [panel, setPanel] = useState('catalog');
  const [items, setItems] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [template, setTemplate] = useState(null);
  const [detail, setDetail] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [filters, setFilters] = useState({ q: '', category: '', offset: 0 });
  const [next, setNext] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const heading = useRef(null);

  useEffect(() => { heading.current?.focus(); }, [panel, listingId]);

  useEffect(() => {
    let active = true;
    api('/status').then((status) => {
      if (!active) return;
      setCapability(status.enabled);
      if (status.enabled) api('/session').then((profile) => { if (active) setSession(profile); }).catch(() => {
        if (active) setSession({});
      });
    }).catch(() => { if (active) setCapability(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!capability || panel !== 'catalog') return;
    let active = true;
    setLoading(true); setTemplate(null); setError('');
    const path = listingId ? `/templates/${encodeURIComponent(listingId)}` : `/templates?${new URLSearchParams(filters)}`;
    api(path).then((result) => {
      if (!active) return;
      if (listingId) setTemplate(result.template);
      else { setTemplates(result.templates); setNext(result.nextOffset); }
    }).catch((failure) => { if (active) setError(failure.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [capability, listingId, filters, panel]);

  function perform(action) {
    setBusy(true); setError(''); setMessage('');
    void action().catch((failure) => setError(failure.message)).finally(() => setBusy(false));
  }

  function signInToPreview(role) {
    perform(async () => {
      await api('/api/v1/community-preview/session', { method: 'POST', data: { role } });
      setSession(await api('/session'));
    });
  }

  async function openPanel(nextPanel) {
    const result = await api(nextPanel === 'queue' ? '/queue' : '/submissions');
    setItems(result.submissions);
    setDetail(null);
    setPanel(nextPanel);
  }

  function send(form, draft) {
    perform(async () => {
      const file = form.get('archive');
      const known = draft?.submission;
      const manifest = file?.size ? await readManifest(file) : undefined;
      let id = known?.id;
      if (known && manifest && (manifest.slug !== known.slug || manifest.version !== known.version)) {
        throw new Error('Choose the ZIP with the same slug and version as this draft.');
      }
      const images = form.getAll('screenshots');
      if (!known) {
        if (images.length < 1 || images.length > 3 || images.some((image) => image.size > screenshotBytes)) {
          throw new Error('Choose one to three screenshots of 2 MiB or less.');
        }
        const data = {
          manifest, title: form.get('title'), description: form.get('description'), category: form.get('category'),
          demoUrl: form.get('demoUrl') || undefined, sourceUrl: form.get('sourceUrl') || undefined,
          screenshotCount: images.length, rightsConfirmed: form.has('rights'),
        };
        ({ id } = await api('/submissions', { method: 'POST', data }));
      }
      try {
        if (file?.size) await upload(id, 'archive', file);
        if (known) {
          for (let slot = 1; slot <= known.screenshotCount; slot++) {
            const image = form.get(`screenshot-${slot}`);
            if (image?.size) await upload(id, String(slot), image);
          }
        } else {
          for (const [index, image] of images.entries()) await upload(id, String(index + 1), image);
        }
        await api(`/submissions/${id}/submit`, { method: 'POST' });
      } catch (failure) {
        setDetail(await api(`/submissions/${id}`));
        setPanel('detail');
        throw failure;
      }
      await openPanel('mine');
      setMessage('Template submitted for review.');
    });
  }

  const showBack = panel !== 'catalog' || listingId;
  const demoSignIn = session?.demoSignIn && location.protocol === 'http:' && location.hostname === '127.0.0.1';
  return <section className="community" aria-labelledby="community-title">
    <header className="community-hero">
      {showBack && <a href={collection} onClick={(event) => { navigate(event); setPanel('catalog'); setError(''); setMessage(''); }}>← Community catalog</a>}
      <h1 id="community-title" ref={heading} tabIndex={-1}>{panel === 'catalog' && template ? template.title
        : { catalog: 'Community templates', submit: 'Submit a template', mine: 'My submissions', queue: 'Maintainer review',
          detail: detail?.submission.title }[panel]}</h1>
      {panel === 'catalog' && !listingId && <p>Download complete projects with source code, database setup, and Docker Compose.</p>}
    </header>
    {error && <p role="alert" className="community-message">{error}</p>}
    {message && <p role="status" className="community-message">{message}</p>}
    {capability === null && <p role="status">Checking availability…</p>}
    {panel === 'catalog' && !listingId && <section className="community-curated" aria-labelledby="curated-title">
      <h2 id="curated-title">Repository-reviewed downloads</h2>
      <ul>{curated.map(({ slug, title, description, version, sha256 }) => <li key={slug}>
        <h3>{title}</h3>
        <p>{description}</p>
        <p><a href={`./community/${slug}-${version}.zip`} download>Download ZIP</a> · v{version} · MIT</p>
        <details><summary>SHA-256 checksum</summary><code>{sha256}</code></details>
      </li>)}</ul>
      <a href="https://github.com/Gururaj-1107/ai-starter-kits/issues/new?template=starter-request.yml">Propose a template on GitHub</a>
    </section>}
    {capability === false && <p>Direct uploads are unavailable here. Repository-reviewed downloads are available above.</p>}
    {capability && <>
      <div className="community-actions">
        {session?.signedIn ? <>
          <button className="primary" type="button" disabled={busy} onClick={() => { setPanel('submit'); setDetail(null); setError(''); setMessage(''); }}>Submit a template</button>
          <button className="secondary" type="button" disabled={busy} onClick={() => perform(() => openPanel('mine'))}>My submissions</button>
          {session.reviewer && <button className="secondary" type="button" disabled={busy} onClick={() => perform(() => openPanel('queue'))}>Maintainer queue</button>}
          <button className="secondary" type="button" disabled={busy} onClick={() => perform(async () => {
            await api('/api/auth/sign-out', { method: 'POST', data: {} });
            setSession({ ...session, signedIn: false, reviewer: false }); setDetail(null); setPanel('catalog'); setFilters({ ...filters });
          })}>Sign out</button>
        </> : session?.githubSignIn && <button className="primary" type="button" disabled={busy} onClick={() => perform(async () => {
          const callbackURL = new URL(collection, location.href);
          const result = await api('/api/auth/sign-in/social', { method: 'POST', data: { provider: 'github', callbackURL: callbackURL.href } });
          const destination = new URL(result.url);
          if (destination.origin !== 'https://github.com') throw new Error('Invalid GitHub sign-in URL.');
          location.assign(destination.href);
        })}>Sign in with GitHub to contribute</button>}
        {demoSignIn && !session.signedIn && <>
          <button className="primary" type="button" disabled={busy} onClick={() => signInToPreview('contributor')}>Continue as demo contributor</button>
          <button className="secondary" type="button" disabled={busy} onClick={() => signInToPreview('maintainer')}>Continue as demo maintainer</button>
        </>}
      </div>
      {demoSignIn && <p>Local preview uses sample accounts. Submissions reset when the preview restarts.</p>}
      {session && !session.signedIn && !session.githubSignIn && !demoSignIn && <p>GitHub sign-in is unavailable on this instance.</p>}
      {panel === 'catalog' && <>
        {loading ? <p role="status">Loading community templates…</p> : listingId
          ? template && <Listing template={template} />
          : <>
            <form className="community-filters" onSubmit={(event) => { event.preventDefault(); setFilters({ q: search, category, offset: 0 }); }}>
              <label>Search templates<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
              <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">All categories</option>{communityCategories.map((entry) => <option key={entry}>{entry}</option>)}
              </select></label>
              <button type="submit" className="secondary">Search</button>
            </form>
            <div className="community-grid">{templates.map((item) => <article key={item.id}>
              <Screenshot src={item.screenshots[0]} alt={`${item.title} preview`} />
              <div>
                <p className="community-meta">{item.category} · v{item.version}</p>
                <h2><a href={`${collection}&template=${item.id}`} onClick={navigate}>{item.title}</a></h2>
                <p className="community-meta">By {item.author}</p>
              </div>
            </article>)}</div>
            {!templates.length && !error && <p>No published templates match this search.</p>}
            <div className="community-actions">
              {filters.offset > 0 && <button className="secondary" onClick={() => setFilters({ ...filters, offset: filters.offset - 24 })}>Previous page</button>}
              {next !== null && <button className="secondary" onClick={() => setFilters({ ...filters, offset: next })}>Next page</button>}
            </div>
          </>}
      </>}
      {panel === 'submit' && <>
        <p>Include a React, Node.js, and PostgreSQL project, Docker Compose, setup instructions, an npm lockfile, and an MIT license.</p>
        <p>Put <code>starterkit.json</code> at the root of the ZIP with this format.</p>
        <pre>{'{ "schemaVersion": 1, "slug": "my-template", "version": "1.0.0", "license": "MIT" }'}</pre>
        <ProjectForm busy={busy} onUpload={send} />
      </>}
      {['mine', 'queue'].includes(panel) && <ul className="community-submissions">
        {!items.length && <li>No submissions yet.</li>}
        {items.map((item) => <li key={item.id}>
          <button type="button" className="secondary" disabled={busy} onClick={() => perform(async () => {
            const result = await api(`/submissions/${item.id}`);
            setDetail({ ...result, reviewing: panel === 'queue' });
            setPanel('detail');
          })}>{item.title} · v{item.version}</button>
          <span>{item.unlisted && item.status === 'published' ? 'Unlisted' : labels[item.status]}</span>
        </li>)}
      </ul>}
      {panel === 'detail' && detail && <>
        <p className="community-meta">v{detail.submission.version} · {labels[detail.submission.status]}</p>
        {detail.submission.reviewNote && <p className="community-message">{detail.submission.reviewNote}</p>}
        {!detail.reviewing && detail.submission.status === 'draft' && <ProjectForm detail={detail} busy={busy} onUpload={send} />}
        {!detail.reviewing && ['draft', 'pending', 'changes_requested'].includes(detail.submission.status) &&
          <button type="button" className="secondary" disabled={busy} onClick={() => perform(async () => {
            await api(`/submissions/${detail.submission.id}/withdraw`, { method: 'POST' }); await openPanel('mine');
            setMessage('Submission withdrawn.');
          })}>Withdraw submission</button>}
        {detail.reviewing && detail.submission.status === 'pending' &&
          <Review key={detail.submission.id} detail={detail} busy={busy} onDecision={(data) => perform(async () => {
            await api(`/submissions/${detail.submission.id}/review`, { method: 'POST', data });
            await openPanel('queue');
            setMessage(data.decision === 'approve' ? 'Template published.' : 'Feedback sent to the contributor.');
          })} />}
        {detail.reviewing && detail.submission.status === 'published' &&
          <button type="button" className="secondary" disabled={busy} onClick={() => {
            if (!window.confirm('Unlist this template from the public catalog and disable its downloads?')) return;
            perform(async () => {
              await api(`/listings/${detail.submission.listingId}/unlist`, { method: 'POST' });
              await openPanel('queue'); setMessage('Template unlisted.');
            });
          }}>Unlist template</button>}
      </>}
    </>}
  </section>;
}
