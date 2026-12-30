import {Filters,results,Activity,Timeline,IssueEditor} from './creator21.jsx';
import { technologies } from '../community/stack.mjs';
import {StackMarks} from './stack-marks';
import CommunityCard from './community-card.jsx';
import Showcase from './showcase.jsx';
import Repositories from './repositories.jsx';
import {SignIn} from './login';
import {logout,changed,useIdentity} from './session';
import React, { useEffect, useRef, useState } from 'react';
import { archiveBytes, communityCategories, compareVersions, screenshotBytes, screenshotType } from '../community/contract.mjs';
import curated from '../community/curated.json';
import { evidenceNoteLength, qualityRubric } from '../community/quality.mjs';
import { curatedQuality } from './template-quality.mjs';
import { QualityBadge } from './quality-score';
import { routeHref, siteHref } from './routes.mjs';
import './community.css';

const base = '/api/v1/community';
const labels = { rejected:'Rejected', draft: 'Draft', pending: 'In review', changes_requested: 'Changes requested', published: 'Published', withdrawn: 'Withdrawn' };

async function api(path, { method = 'GET', data, file, headers } = {}) {
  const response = await fetch(path.startsWith('/api/') ? path : base + path, {
    method, headers: file ? headers : data === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: file || (data === undefined ? undefined : JSON.stringify(data)),
  });
  const value = await response.json().catch(() => null);
  if (!response.ok || !value) throw new Error(value?.error ?? 'Community templates are temporarily unavailable.');
  return value;
}

async function upload(id, slot, file, previousHash) {
  if (!file.size || file.size > (slot === 'archive' ? archiveBytes : screenshotBytes)) {
    throw new Error('Use a ZIP up to 16 MiB and screenshots up to 2 MiB each.');
  }
  const bytes = await file.arrayBuffer();
  const type = slot === 'archive' ? 'application/zip' : screenshotType(new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength)));
  if (!type) throw new Error('Choose PNG, JPEG, or WebP screenshots.');
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    (byte) => byte.toString(16).padStart(2, '0')).join('');
  await api(`/submissions/${id}/${slot}`, { method: 'PUT', file, headers: {
    ...(previousHash ? {'If-Match': '"'+previousHash+'"'} : {}),
    'Content-Type': type, 'X-Upload-Length': String(file.size), 'X-Upload-Sha256': hash,
  } });
  return hash;
}

async function readManifest(file) {
  if (!file || file.size > archiveBytes) throw new Error('Choose a project ZIP up to 16 MiB.');
  const { inspectCommunityPackage } = await import('../community/package.mjs');
  return inspectCommunityPackage(new Uint8Array(await file.arrayBuffer()));
}

async function inspectUpload(file,previous,issues){
 if(file.size>archiveBytes)throw Error();
 const {inspectArchive}=await import('./project-import.mjs');
 const files=inspectArchive(new Uint8Array(await file.arrayBuffer()));
 const paths=[...files.keys()];
 const manifests=paths.filter(p=>/(?:requirements.txt|pyproject.toml|package.json|go.mod|pom.xml|compose.yaml)$/.test(p)).slice(0,25);
 const hints=manifests.map(p=>new TextDecoder().decode(files.get(p).slice(0,32000))).join(' ');
 const tags=technologies.filter(t=>hints.toLowerCase().includes(t.toLowerCase())&&t.length>2||paths.some(p=>p.endsWith(({Python:'.py',Go:'.go',Java:'.java',TypeScript:'.ts',JavaScript:'.js',Docker:'Dockerfile'})[t]??'@@@')));
 const required=[],passed=[],changes=[];
 try{await readManifest(file);passed.push('Package structure, required documents and license')}catch{required.push('Check the manifest, required documents and MIT license.')}
 const missingHints=[];
 for(const [path,bytes] of files){
   if(/\.(png|jpg|webp|ico|gif|woff2?)$/i.test(path))continue;
   const text=new TextDecoder().decode(bytes);
   if(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{36}|AKIA[A-Z0-9]{16}/.test(text))required.push('Remove potential credential from '+path);
 }
 if(!required.length)passed.push('No common key patterns detected');
 if(!paths.some(p=>/lock|go\.sum|pom\.xml/.test(p))&&!hints.includes('=='))missingHints.push('Pin dependencies or include a lockfile');
 for(const [name,re,hint] of [['README.md',/run|install|start|setup/i,'Startup commands'],['README.md',/test|verify|check/i,'Verification steps'],['PROJECT.md',/architecture|stack|structure/i,'Architecture overview'],['AGENTS.md',/test|verify|check/i,'Agent checks'],['prompts/task-1.md',/accept|test|verify|check/i,'Task acceptance check']]){
   if(!re.test(new TextDecoder().decode(files.get(name))))missingHints.push(hint+' in '+name);
   else passed.push(hint);
 }
 if(previous){
   const response=await fetch(previous);
   if(!response.ok)throw Error();
   const {snapshot,compare}=await import('./task-review.mjs');
   const old=inspectArchive(new Uint8Array(await response.arrayBuffer()));
   for(const item of compare(await snapshot(old),await snapshot(files)).changes){
     const kind=/\.(md|txt)$/i.test(item.path)?'Documentation':/lock|requirements|go\.mod|pom.xml|package.json/.test(item.path)?'Dependencies':'Source';
     changes.push({...item,group:kind,flag:issues.some(i=>i.path===item.path)});
   }
 }
 return {tags,manifests,required,passed,changes,previous,missing:[...missingHints,...['README.md','LICENSE','starterkit.json','PROJECT.md','AGENTS.md','TROUBLESHOOTING.md','.env.example'].filter(p=>!files.has(p))]};
}
const guideFields = [
  ['setup', 'Setup and run commands', 500],
  ['example', 'Example workflow and expected result', 500],
  ['test', 'Test command', 300],
  ['handoff', 'First AI task and acceptance check', 500],
];

function Guide({guide}) {
  if (!guide) return null;
  return <dl className="community-guide">{guideFields.map(([key,label]) =>
    <div key={key}><dt>{label}</dt><dd>{guide[key]}</dd></div>
  )}</dl>;
}

function readGuide(fields) {
  return Object.fromEntries(guideFields.map(([key]) => [key, fields.get(key).trim()]));
}

function ProjectForm({ detail, update = detail?.submission, onUpload, busy }) {
  const existing = detail?.submission;
  const assets = new Set(detail?.assets.map(({slot}) => slot));
  const [step, setStep] = useState(0);
  const [review, setReview] = useState(null);
  const [audit,report]=useState(null);
  const [checking,check]=useState(false);
  const [replies,respond]=useState({});
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [photos, setPhotos] = useState([]);
  const [cover, setCover] = useState(0);
  const [thumbnail, setThumbnail] = useState('');
  const heading = useRef(null);
  useEffect(() => {
    if (!photos[cover]) { setThumbnail(''); return; }
    const url = URL.createObjectURL(photos[cover]);
    setThumbnail(url);
    return () => URL.revokeObjectURL(url);
  }, [photos,cover]);

  function move(next) {
    setError('');
    setStep(next);
    heading.current?.focus();
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (step === 0) {
      if (guideFields.some(([key]) => !fields.get(key).trim())) {
        setError('Complete each setup and handoff field.');
        return;
      }
      move(1);
      return;
    }
    if (step === 1) {
      const count = fields.getAll('stack').length;
      if (count < 1 || count > 12) return setError('Choose between one and twelve technologies.');
      if (photos.length > 3 || photos.some(photo => photo.size > screenshotBytes))
        return setError('Choose one to three screenshots of 2 MiB or less.');
      try {
        const archive=fields.get('archive');
        if(archive?.size){
          if(!audit||audit.warning||audit.required.length)throw Error('Complete the required ZIP checks before previewing.');
        }
        if(archive?.size || !assets.has('archive'))await readManifest(archive);
        for(const [key,file] of fields){
          if(!key.startsWith('screenshot')||!file.name)continue;
          if(!file.size||file.size>screenshotBytes||!screenshotType(new Uint8Array(await file.slice(0,12).arrayBuffer())))
            throw Error('Choose valid PNG, JPEG or WebP files up to 2 MiB.');
        }
      }catch(err){return setError(err.message)}
      setReview(fields);
      move(2);
      return;
    }
    if(existing?.issues?.some(i=>!replies[i.id]?.trim())){setError('Reply to each review issue.');return}
    fields.set('cover', String(cover));
    onUpload(fields, detail);
  }

  return <form className="community-form" onSubmit={submit}>
    {update&&<details><summary>Review changes before submitting</summary><PackageDiff/></details>}
    <progress aria-label="Submission progress" value={step+1} max={3}/>
    <h3 ref={heading} tabIndex={-1}>{['Project details','Stack and files','Preview your listing'][step]}</h3>
    {error && <p role="alert">{error}</p>}
    <fieldset hidden={step !== 0} disabled={busy}>
      <label>Template name<input name="title" defaultValue={update?.title} required minLength={3} maxLength={100}/></label>
      <label>Description<textarea name="description" defaultValue={update?.description} required minLength={20} maxLength={2000} rows={4}/></label>
      <label>Category<select name="category" defaultValue={update?.category} required>{communityCategories.map(category => <option key={category}>{category}</option>)}</select></label>
      <label>Live demo URL <small>Optional HTTPS link</small><input name="demoUrl" pattern="https://.+" defaultValue={update?.demoUrl ?? ''} type="url" maxLength={500}/></label>
      <label>Source URL <small>Public GitHub repository</small><input name="sourceUrl" required pattern="https://github[.]com/[^/]+/[^/]+/?" placeholder="https://github.com/owner/project" defaultValue={update?.sourceUrl ?? ''} type="url" maxLength={500}/></label>
      {guideFields.map(([key,label,limit]) => <label key={key}>{label}
        <textarea rows={2} name={key} required maxLength={limit} defaultValue={update?.guide?.[key]}/>
      </label>)}
      <button type="submit" className="primary">Choose stack and files</button>
    </fieldset>
    <fieldset hidden={step !== 1} disabled={busy || step === 0}>
        <label>Find a technology<input value={search} onChange={e => setSearch(e.target.value)}/></label>
        <fieldset className="stack-options"><legend>Select up to 12 technologies</legend>
          {technologies.map(name => <label key={name} hidden={!name.toLowerCase().includes(search.trim().toLowerCase())}>
            <input type="checkbox" name="stack" value={name} defaultChecked={update?.stack?.includes(name)}/>
            <StackMarks stack={name}/>
          </label>)}
        </fieldset>
      <label>{assets.has('archive') ? 'Replace ZIP (optional)' : 'Project ZIP'} <small>Up to 16 MiB</small>
        <input name="archive" onChange={async e=>{
         const el=e.target,file=el.files[0];report(null);check(!!file);if(!file)return;
         try{const result=await inspectUpload(file,assets.has('archive')?base+'/submissions/'+existing.id+'/archive':update?.isPublic?base+'/templates/'+update.listingId+'/'+update.id+'/archive':null,existing?.issues??[]);if(el.files[0]===file)report(result)}catch{if(el.files[0]===file)report({warning:'Check ZIP documentation, dependency files, license and private paths.'})}finally{if(el.files[0]===file)check(false)}
       }} type="file"  accept=".zip,application/zip" required={!assets.has('archive')}/>
      </label>
      {checking&&<p role="status">Checking files locally…</p>}
      {audit&&<section className="insights"><h4>Local readiness review</h4>
        {audit.warning?<p>{audit.warning}</p>:<>
        <p>Suggested technologies · {audit.tags.join(' / ')||'Unknown'}. Review and select the correct stack above.</p>
        <div className="creator21" role="status"><p>Required fixes · {audit.required.join(' · ')||'None found'}</p>
        <p>Passed checks · {audit.passed.join(' · ')||'None yet'}</p><p>Static checks only. Run tests separately.</p>
        {audit.previous&&<><h4>Changes since the uploaded ZIP</h4><div className="changes">{['Removed','Modified','Added'].map(kind=><div key={kind}><strong>{kind}</strong>
        {audit.changes.filter(c=>c.kind===kind).map(c=><p key={c.path}>{c.group} · {c.path} {c.flag?' · Review requested':''}</p>)}</div>)}</div></>}
        </div><p>Recommended additions · {audit.missing.join(', ')||'None detected'}</p>
        <p>{audit.manifests.join(', ')||'No recognized dependency manifest'}</p></>}
       </section>}
      {!existing && <label>Screenshots <small>One to three PNG, JPEG, or WebP files, up to 2 MiB each</small>
        <input name="screenshots" onChange={e => { setPhotos(Array.from(e.target.files)); setCover(0); }} type="file" accept="image/png,image/jpeg,image/webp" required multiple/>
      </label>}
      {photos.length > 1 && <label>Cover thumbnail<select value={cover} onChange={e => setCover(Number(e.target.value))}>
        {photos.map((photo,i) => <option key={i} value={i}>{photo.name}</option>)}
      </select></label>}
      {existing && Array.from({length:existing.screenshotCount}, (_,i) => String(i+1))
        .map(slot => <label key={slot}>Screenshot {slot} {assets.has(slot) && '(optional replacement)'}
          <input name={`screenshot-${slot}`} onChange={e => {if (slot === '1') setPhotos(Array.from(e.target.files));}} type="file" accept="image/png,image/jpeg,image/webp" required={!assets.has(slot)}/>
        </label>)}
      {!existing && <label className="community-checkbox"><input name="rights" type="checkbox" required/>
        I can publish this project under MIT and have included the required notices and example configuration.
      </label>}
      <div className="community-actions">
        <button type="button" className="secondary" onClick={() => move(0)}>Edit details</button>
        <button type="submit" className="primary" disabled={busy||checking||!!audit?.warning||!!audit?.required?.length}>Preview submission</button>
      </div>
    </fieldset>
    {step === 2 && review && <section className="community-curated">
      <CommunityCard title={review.get('title')} image={thumbnail || (existing && base+'/submissions/'+existing.id+'/1')} download meta={review.get('category')+' · MIT'}>
        <p>{review.get('description')}</p><StackMarks stack={review.getAll('stack').join(' / ')}/>
        <p>{review.get('archive').name || 'Keep uploaded ZIP'}</p><p>{review.get('sourceUrl')}</p><p>{review.get('demoUrl')}</p>
      </CommunityCard>
      <h4>Ready for review</h4>
      {existing?.issues?.map(i=><label key={i.id}>Response to {i.description}<textarea name={'reply-'+i.id} value={replies[i.id]??''} onChange={e=>respond({...replies,[i.id]:e.target.value})} maxLength={500} required={step===2} rows={3}/></label>)}
      <ul><li>ZIP structure, required documentation and MIT text checked or previously uploaded</li>
        <li>Technology choices and screenshot formats checked</li><li>Run, test and AI handoff instructions provided</li></ul>
      <p>A maintainer still needs to verify repository rights and run the project in isolation.</p>
      <Guide guide={readGuide(review)}/>
      <div className="community-actions">
        <button type="button" className="secondary" disabled={busy} onClick={() => move(1)}>Edit submission</button>
        <button type="submit" className="primary" disabled={busy}>Submit for review</button>
      </div>
    </section>}
  </form>;
}

function Screenshot({ src, alt }) {
  return <img className="community-screenshot" src={src} alt={alt} loading="lazy" />;
}

function ShareLink({ href, label }) {
  const [status, setStatus] = useState(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(href);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  }

  return <div className="community-share">
    <button className="secondary" type="button" onClick={copy}>{label}</button>
    {status === 'copied' && <p role="status">Link copied.</p>}
    {status === 'manual' && <label>Link to share
      <input readOnly type="url" value={href} autoFocus onFocus={(event) => event.currentTarget.select()} />
    </label>}
  </div>;
}

function CreatorByline({ template, navigate }) {
  const creator = template.creator;
  return creator ? <a className="community-byline" href={routeHref('community', { creator: creator.id })}
    onClick={navigate}>{creator.name}</a> : template.author;
}

function TemplateGrid({ templates, navigate, showCreator = true }) {
  return <div className="catalog-gallery-grid">{templates.map(item =>
    <CommunityCard key={item.id} title={item.title} image={item.screenshots[0]}
      href={routeHref('community', { template: item.id })} navigate={navigate}
      heading={showCreator ? 'h2' : 'h3'} score={item.quality ?? null}
      meta={<>{item.category} · v{item.version}{showCreator && <> · <CreatorByline template={item} navigate={navigate} /></>}</>} />
  )}</div>;
}

function PublishedTemplateActions({ listingId, navigate }) {
  const href = routeHref('community', { template: listingId });
  return <div className="community-actions">
    <a className="secondary" href={href} onClick={navigate}>View public template</a>
    <ShareLink key={href} href={href} label="Copy template link" />
  </div>;
}

function bookmarks(){
 try{
  const entries=JSON.parse(localStorage.getItem('community-bookmarks')||'[]');
  if(Array.isArray(entries))return entries.filter(x=>typeof x?.id==='string'&&typeof x.title==='string').slice(0,100);
 }catch{}
 return [];
}

function Maintenance(){
 const [page,set]=useState(null),[status,say]=useState('');
 const [offset,move]=useState(0);
 useEffect(()=>{
  let active=true;
  say('Checking releases…');
  api('/contributor-summary?offset='+offset).then(result=>{
   if(active){set(result);say('')}
  }).catch(()=>{if(active)say('Summary unavailable. Open a submission below to review it.')});
  return ()=>{active=false};
 },[offset]);
 return <section aria-label="Revision maintenance">
   <h3>Revision maintenance</h3>
   <p role="status">{status}</p>
   {!status&&page&&<>
    {page.items.length===0&&<p>Your first submission will appear here.</p>}
    {page.items.map(item=><details key={item.id}>
      <summary>{item.title} · v{item.version} · {item.current?'Current release':item.status} · {item.unresolved} unresolved {item.needsRetest?'· Retest needed':''}</summary>
      <p>{item.stack.join(' / ')} · Updated {new Date(item.updatedAt).toLocaleDateString()}</p>
      <p>{item.outcome?'Reviewer result · '+item.outcome+' on '+new Date(item.testedAt).toLocaleDateString():'No matching review run.'}</p>
      <p>{item.unresolved?'Check reports above and address the feedback. ':''}{item.current?'Choose Submit update below to send a replacement through maintainer review.':'Select the submission below for its review history.'}</p>
    </details>)}
    {offset>0&&<button className="secondary" onClick={()=>move(offset-12)}>Previous revisions</button>}
    {page.next!==null&&<button className="secondary" onClick={()=>move(page.next)}>More revisions</button>}
   </>}
 </section>
}

function Reports({reviewer}){
 const [reports,set]=useState([]),[status,say]=useState('');
 async function load(id){
  try{
   if(id)await api('/reports/'+id+'/resolve',{method:'POST'});
   const data=await api('/reports');
   set(data.reports);
   say(data.reports.length?'':'No reports to review.');
  }catch(error){say(error.message)}
 }
 return <details onToggle={e=>{if(e.currentTarget.open)load()}}>
   <summary>{reviewer?'Moderate template reports':'Reports on my templates'}</summary>
   <p role="status">{status}</p>
   {reports.length>0&&<p>{reports.filter(r=>!r.resolvedAt).length} unresolved in the latest {reports.length} reports</p>}
   {reports.map(r=><article key={r.id}><strong>{r.title} · {r.version} · {r.category}</strong>
    <p style={{overflowWrap:'anywhere'}}>{r.note}</p>
    {r.resolvedAt?'Resolved':reviewer?<button className="secondary" onClick={()=>load(r.id)}>Mark resolved</button>:'Open'}
   </article>)}
 </details>
}

function Feedback({template,signedIn}){
 const [saved,toggle]=useState(()=>bookmarks().some(x=>x.id===template.id));
 const [status,say]=useState('');
 function bookmark(){
  try{
   const next=bookmarks().filter(x=>x.id!==template.id);
   if(!saved)next.unshift({id:template.id,title:template.title,revision:template.revision,version:template.version});
   localStorage.setItem('community-bookmarks',JSON.stringify(next.slice(0,100)));
   toggle(!saved);say('');
  }catch{say('Local storage unavailable. Copy the template link instead.')}
 }
 async function send(e){
  e.preventDefault();
  const form=e.currentTarget;
  try{
   await api('/reports',{method:'POST',data:{revision:template.revision,...Object.fromEntries(new FormData(form))}});
   form.reset();say('Report shared with the creator and reviewers.');
  }catch(error){say(error.message)}
 }
 return <>
  <button className="secondary" onClick={bookmark}>{saved?'Remove bookmark':'Bookmark on this device'}</button>
  {template.reviewedAt&&<p>Reviewed {new Date(template.reviewedAt).toLocaleDateString()}
   {Date.now()-template.reviewedAt>90*86400000?' · Check dependencies again before use.':''}</p>}
  {template.revision&&<details><summary>Report a problem</summary>
   {signedIn?<form onSubmit={send}>
    <p>The creator and reviewers can read your note. Omit personal data, secrets and raw logs. One report per version.</p>
    <label>Problem<select name="category">{['setup','workflow','documentation','other'].map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Steps to reproduce<textarea required name="note" minLength={5} maxLength={500}/></label>
    <button className="primary">Send report</button>
   </form>:<p>Sign in to send a report.</p>}
  </details>}<p role="status">{status}</p>
 </>
}

function Releases({template,reviewer}){
 const [items,set]=useState([]);
 const [message,say]=useState('');
 const [busy,wait]=useState(false);
 const bookmark=bookmarks().find(b=>b.id===template.id);
 async function refresh(id,data){
  wait(true);
  try{
   if(id)await api('/retests/'+id,{method:'POST',data});
   const result=await api('/releases/'+template.id);
   set(result.releases);
   say(id?'Retest recorded.':'');
  }catch(e){say(e.message)}
  finally{wait(false)}
 }
 return <>
  {bookmark?.revision&&bookmark.revision!==template.revision&&<p role="status">
    A newer version is available. You bookmarked v{bookmark.version}. Compare revisions before replacing your files.
  </p>}
  <details onToggle={e=>{if(e.currentTarget.open&&!items.length)refresh()}}>
   <summary>Release history and compatibility</summary>
   <p role="status">{busy?'Checking revisions…':message}</p>
   {items.map(item=><article key={item.revision}>
    <h3>v{item.version} {item.current?'· Current':''}</h3>
    <p>Reviewed {new Date(item.reviewedAt).toLocaleDateString()} · {item.stack.join(' / ')}</p>
    <p>{item.testedAt?'Latest workflow retest · '+item.environment+' · '+item.outcome+' · '+new Date(item.testedAt).toLocaleDateString():'No workflow retest recorded.'}</p>
    <a href={base+'/templates/'+template.id+'/'+item.revision+'/archive'}>Download v{item.version}</a>
    <p style={{overflowWrap:'anywhere'}}>SHA-256 · <code>{item.sha256}</code></p>
    {reviewer&&<form onSubmit={e=>{
      e.preventDefault();
      refresh(item.revision,Object.fromEntries(new FormData(e.currentTarget)));
    }}>
     <p>Test the actual sample workflow in an isolated environment. Record only this version.</p>
     <label>Test system<select name="environment">{['Linux','Windows','macOS'].map(os=><option key={os}>{os}</option>)}</select></label>
     <label>Tested ZIP checksum<input required pattern="[a-f0-9]{64}" name="sha256"/></label>
     <label>Workflow outcome<select name="outcome" required defaultValue=""><option value="">Choose result</option><option value="passed">Passed</option><option value="failed">Failed</option></select></label>
     <button className="secondary" disabled={busy}>Record retest</button>
    </form>}
   </article>)}
  </details>
 </>
}

function Listing({ template, navigate, signedIn, reviewer }) {
  const href = routeHref('community', { template: template.id });
  return <>
    <p className="community-meta">{template.category} · v{template.version} · MIT · by <CreatorByline template={template} navigate={navigate} /></p>
    <p className="community-description">{template.description}</p>
    <QualityBadge score={template.quality} /><a href={routeHref('community',{post:'zip-'+template.id})}>View setup discussions and solutions</a>
    <div className="community-actions">
      <a className="primary" href={template.archiveUrl}>Download ZIP</a>
      {template.demoUrl && <a className="secondary" href={template.demoUrl}>Open live demo →</a>}
      {template.stack?.length>0 && <StackMarks stack={template.stack.join(' / ')}/>}
      {template.sourceUrl?.startsWith('https://github.com/') && <a className="secondary" href={template.sourceUrl}>Star on GitHub</a>}
      {template.sourceUrl && <a className="secondary" href={template.sourceUrl}>View source →</a>}
      <ShareLink key={href} href={href} label="Copy template link" />
    </div>
    <div className="community-previews">{template.screenshots.map((src, index) => <Screenshot src={src} key={src} alt={`${template.title} preview ${index + 1}`} />)}</div>
    <Guide guide={template.guide}/>
    {template.revision&&<Releases key={template.revision} template={template} reviewer={reviewer}/>}
    <Feedback key={template.id} template={template} signedIn={signedIn}/>
    <p className="community-meta">ZIP checksum <code>{template.sha256}</code></p>
  </>;
}

function PackageDiff(){
 const [note,say]=useState(''),[old,baseline]=useState(null),[next,candidate]=useState(null),[checking,wait]=useState(false);
 return <div><p>Compare eligible files locally without running the code.</p>
 <label>Published ZIP<input type="file" disabled={checking} accept=".zip" onChange={e=>{baseline(e.target.files[0]);say('')}}/></label>
 <label>Candidate ZIP<input type="file" disabled={checking} accept=".zip" onChange={e=>{candidate(e.target.files[0]);say('')}}/></label>
 <button type="button" disabled={checking||!old||!next} onClick={async ()=>{
  wait(true);
  const files=[old,next];
  try{
   if(files.length!==2||files.some(f=>f.size>archiveBytes))throw Error();
   const {inspectArchive}=await import('./project-import.mjs');
   const {compare,snapshot}=await import('./task-review.mjs');
   const {analyze}=await import('./workspace18.mjs');
   const [a,b]=await Promise.all(files.map(async f=>inspectArchive(new Uint8Array(await f.arrayBuffer()))));
   const changes=compare(await snapshot(a),await snapshot(b)).changes;
   say(analyze(b,a,changes).map(c=>[c.kind,c.path,c.versions.join(', '),c.check].join(' ')).join(' · ')||'No tracked differences.');
  }catch{say('Choose two valid starter ZIPs.')}
  finally{wait(false)}
 }}>Compare ZIP files</button><p role="status">{note}</p></div>
}
function Review({ detail, busy, onDecision, backfill = false }) {
  const [digest, setDigest] = useState('');
  const [verified, setVerified] = useState(false);
  const [note, setNote] = useState('');
  const [issues,setIssues]=useState([]),[confirmed,confirmFix]=useState([]);
  const open=detail.submission.issues;
  const checksum = detail.assets.find(({ slot }) => slot === 'archive')?.sha256;
  const assetUrl = (slot) => `${base}/submissions/${detail.submission.id}/${slot}`;
  function score(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const factors = Object.fromEntries(qualityRubric.map(({ id }) => [id, {
      rating: Number(form.get(`rating-${id}`)), note: form.get(`note-${id}`),
    }]));
    onDecision({
      decision: backfill ? 'score_published' : 'approve',
      sha256: digest.trim().toLowerCase(),
      ...(!backfill&&{round:detail.submission.round,confirmed}),verified,
      quality: { rubricVersion: 1, testedConfiguration: form.get('configuration'), factors },
    });
  }
  return <>
    {!backfill&&open.map(i=><label key={i.id}><input type="checkbox" checked={confirmed.includes(i.id)} onChange={e=>confirmFix(e.target.checked?[...confirmed,i.id]:confirmed.filter(id=>id!==i.id))}/> Confirm fix for {i.description}</label>)}
    {!backfill&&open.length>0&&<p>Request changes to reopen unchecked issues. Confirm blocking fixes before approval.</p>}
    <p className="community-description">{detail.submission.description}</p>
    <Guide guide={detail.submission.guide}/>
    <details><summary>Compare candidate and released packages locally</summary>
     <PackageDiff/>
    </details>
    {detail.submission.sourceUrl && <a href={detail.submission.sourceUrl} rel="noreferrer">Verify public repository and MIT license</a>}
    <a className="secondary" href={assetUrl('archive')}>Download submission ZIP</a>
    <div className="community-previews">{detail.assets.filter(({ slot }) => slot !== 'archive').map(({ slot }) =>
      <Screenshot key={slot} src={assetUrl(slot)} alt={`Submitted screenshot ${slot}`} />)}</div>
    <p className="community-meta">Expected checksum <code>{checksum}</code></p>
    <form className="community-form" onSubmit={score}>
      <fieldset disabled={busy}>
        <label>Verified ZIP checksum<input value={digest} onChange={(event) => setDigest(event.target.value)} required pattern="[0-9a-fA-F]{64}" maxLength={64} /></label>
        <label className="community-checkbox"><input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} required />
          I checked the archive, the public repository, licensing, screenshots, and setup in an isolated environment.
        </label>
        <label>Tested configuration<input name="configuration" maxLength={120} placeholder="Docker Compose, seeded PostgreSQL" required /></label>
        <h2>Quality score</h2>
        <p>Rate each factor from 0 to 5. Use 0 for absent or unverified evidence, 1–2 for substantial gaps, 3 for meeting expectations, 4 for strong evidence, and 5 for comprehensive evidence. These notes are public.</p>
        <div className="quality-review-fields">{qualityRubric.map(({ id, label, weight, guidance }) => <fieldset key={id}>
          <legend>{label} · {weight} points</legend>
          <p>{guidance}</p>
          <label>{label} rating<select aria-label={`${label} rating`} name={`rating-${id}`} required defaultValue="">
            <option value="" disabled>Select a rating</option>
            {[0, 1, 2, 3, 4, 5].map((rating) => <option key={rating}>{rating}</option>)}
          </select></label>
          <label>{label} evidence<textarea name={`note-${id}`} maxLength={evidenceNoteLength} rows={2} required /></label>
        </fieldset>)}</div>
        <button type="submit" className="primary" disabled={issues.length>0||open.some(i=>i.blocking&&!confirmed.includes(i.id))||!verified || digest.trim().toLowerCase() !== checksum}>
          {backfill ? 'Publish quality score' : 'Approve and publish'}
        </button>
      </fieldset>
    </form>
    {!backfill && <form className="community-form" onSubmit={(event) => { event.preventDefault(); onDecision({ decision: 'request_changes', note, issues,confirmed,round:detail.submission.round,sha256:checksum }); }}>
      <fieldset disabled={busy}>
        <IssueEditor value={issues} set={setIssues}/>
        <label>Review feedback<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={3} required /></label>
        <p>Include feedback on functionality, documentation, security and reproducibility. Request changes for fixable issues.</p>
        <button type="submit" className="secondary">Request changes</button>
        <button type="button" className="secondary" disabled={!note.trim()} onClick={()=>{
          if(window.confirm('Reject this revision permanently? The creator will receive your feedback.'))onDecision({decision:'reject',note,round:detail.submission.round,sha256:checksum});
        }}>Reject revision</button>
      </fieldset>
    </form>}
  </>;
}

export default function Community({ catalog,start, listingId, creatorId: requestedCreatorId, navigate }) {
  const creatorId = listingId ? null : requestedCreatorId;
  const isPublicDetail = Boolean(listingId || creatorId);
  const socialDetail=['post','profile','activity','solutions'].some(k=>new URLSearchParams(location.search).has(k));
  const {user} = useIdentity();
  const [capability, setCapability] = useState(null);
  const [session, setSession] = useState(null);
  const [panel, setPanel] = useState('catalog');
  const [items, setItems] = useState([]);
  const [notifications,notify]=useState([]);
  const [filter,setFilter]=useState({q:'',state:'',sort:'recent'});
  const visible=results(items,filter);
  useEffect(()=>setFilter({q:'',state:'',sort:'recent'}),[panel]);
  const [publicPage, setPublicPage] = useState(null);
  const [detail, setDetail] = useState(null);
  const [search, setSearch] = useState('');
  const [stack, setStack] = useState('');
  const [category, setCategory] = useState('');
  const [filters, setFilters] = useState({ q: '', category: '', offset: 0 });
  const [creatorPage, setCreatorPage] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const heading = useRef(null);
  const offset = creatorId ? (creatorPage?.id === creatorId ? creatorPage.offset : 0) : filters.offset;
  const publicPath = listingId ? `/templates/${encodeURIComponent(listingId)}`
    : creatorId ? `/creators/${encodeURIComponent(creatorId)}?offset=${offset}`
    : `/templates?${new URLSearchParams(filters)}`;
  const page = publicPage?.path === publicPath ? publicPage.value : null;
  const template = page?.template;
  const creator = creatorId ? page?.creator : null;

  useEffect(() => { heading.current?.focus(); }, [panel, listingId, creatorId]);

  useEffect(() => {
    setPanel('catalog');
    setDetail(null);
    setMessage('');
    setError('');
  }, [listingId, creatorId]);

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
  }, [user?.id]);

  useEffect(() => {
    if (!capability || panel !== 'catalog') return;
    let active = true;
    setPublicPage(null);
    setError('');
    api(publicPath).then((value) => {
      if (active) setPublicPage({ path: publicPath, value });
    }).catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [capability, publicPath, panel]);

  function goToPage(nextOffset) {
    if (creatorId) setCreatorPage({ id: creatorId, offset: nextOffset });
    else setFilters({ ...filters, offset: nextOffset });
  }

  function perform(action) {
    setBusy(true); setError(''); setMessage('');
    void action().catch((failure) => setError(failure.message)).finally(() => setBusy(false));
  }

  function signInToPreview(role) {
    perform(async () => {
      await api('/api/v1/community-preview/session', { method: 'POST', data: { role } });
      await changed();
      setSession(await api('/session'));
    });
  }

  async function openPanel(nextPanel) {
    const result = await api(nextPanel === 'queue' ? '/queue' : '/submissions');
    setItems(result.submissions);notify(result.notifications??[]);
    setDetail(null);
    setPanel(nextPanel);
  }

  function send(form, draft) {
    perform(async () => {
      const file = form.get('archive');
      const known = draft?.submission;
      const manifest = file?.size ? await readManifest(file) : undefined;
      const update = panel === 'submit' && detail?.submission;
      if (update && (!manifest || manifest.slug !== update.slug || compareVersions(manifest.version, update.version) <= 0)) {
        throw new Error('Keep the slug ' + update.slug + ' and use a version newer than ' + update.version + '.');
      }
      let id = known?.id;
      if (known && manifest && (manifest.slug !== known.slug || manifest.version !== known.version)) {
        throw new Error('Choose the ZIP with the same slug and version as this draft.');
      }
      const listing = {
        guide: readGuide(form), stack: form.getAll('stack'), title: form.get('title'),
        description: form.get('description'), category: form.get('category'),
        demoUrl: form.get('demoUrl') || undefined, sourceUrl: form.get('sourceUrl'),
      };
      const images = form.getAll('screenshots');
      const cover=Number(form.get('cover'));
      if(cover>0 && cover<images.length)images.unshift(...images.splice(cover,1));
      if (!known) {
        if (images.length < 1 || images.length > 3 || images.some((image) => image.size > screenshotBytes)) {
          throw new Error('Choose one to three screenshots of 2 MiB or less.');
        }
        const data = { ...listing, manifest, screenshotCount: images.length, rightsConfirmed: form.has('rights') };
        ({ id } = await api('/submissions', { method: 'POST', data }));
      }
      try {
        const previousHash = slot => draft?.assets.find(asset => asset.slot === slot)?.sha256;
        const digest=file?.size?await upload(id,'archive',file,previousHash('archive')):previousHash('archive');
        if(known){
          listing.digest=digest;
          listing.round=known.round;
          listing.replies=Object.fromEntries(known.issues.map(i=>[i.id,form.get('reply-'+i.id)]));
        }
        if (known) {
          for (let slot = 1; slot <= known.screenshotCount; slot++) {
            const image = form.get(`screenshot-${slot}`);
            if (image?.size) await upload(id, String(slot), image, previousHash(String(slot)));
          }
        } else {
          for (const [index, image] of images.entries()) await upload(id, String(index + 1), image);
        }
        await api(`/submissions/${id}/submit`, { method: 'POST', data: known ? listing : undefined });
      } catch (failure) {
        setDetail(await api(`/submissions/${id}`));
        setPanel('detail');
        throw failure;
      }
      await openPanel('mine');
      setMessage('Template submitted for review.');
    });
  }

  if(socialDetail&&!isPublicDetail)return <section className="community">
    <h1 id="community-title" ref={heading} tabIndex={-1}>Community</h1>
    <Showcase {...{catalog,start}}/>
  </section>;
  const showBack = panel !== 'catalog' || isPublicDetail;
  const portfolioHref = creator ? routeHref('community', { creator: creator.id }) : null;
  const demoSignIn = session?.demoSignIn && location.protocol === 'http:' && location.hostname === '127.0.0.1';
  return <section className="community" aria-labelledby="community-title">
    <header className="community-hero" data-gallery={panel === 'catalog' && !isPublicDetail} data-portfolio={Boolean(creatorId && panel === 'catalog')}>
      {showBack && <a href={routeHref('community')} onClick={(event) => { navigate(event); if (event.defaultPrevented) { setPanel('catalog'); setError(''); setMessage(''); } }}>← Community catalog</a>}
      <h1 id="community-title" ref={heading} tabIndex={-1}>{panel === 'catalog'
        ? (template?.title ?? creator?.name ?? (creatorId ? 'Creator portfolio' : 'Community templates'))
        : { submit: detail ? 'Update ' + detail.submission.title : 'Submit a template', mine: 'My submissions', queue: 'Admin review', detail: detail?.submission.title }[panel]}</h1>
      {panel === 'catalog' && !isPublicDetail && <p>Browse reviewed projects, explore their source and share your own work.</p>}
      {panel==='catalog'&&!isPublicDetail&&!!page?.templates?.length&&<div className="finder-options">
        {page.templates.filter((item,index,all)=>item.creator&&all.findIndex(t=>t.creator?.id===item.creator.id)===index).slice(0,3).map(item=>
          <article key={item.creator.id}>
            <small>CREATOR SPOTLIGHT · {item.category}</small>
            <h3>{item.creator.name}</h3>
            <p>Creator of {item.title}</p>
            <a href={routeHref('community',{creator:item.creator.id})} onClick={navigate}>Visit portfolio ↗</a>
          </article>)}
      </div>}
    </header>
    {panel==='catalog'&&!isPublicDetail&&<Showcase {...{catalog,start,upload:capability}}/>}
    {error && <p role="alert" className="community-message">{error}</p>}
    {message && <p role="status" className="community-message">{message}</p>}
    {capability === null && <p role="status">Checking availability…</p>}
    {panel === 'catalog' && !isPublicDetail && <section className="community-curated" aria-labelledby="curated-title">
      <h2 id="curated-title">Repository-reviewed downloads</h2>
      <div className="catalog-gallery-grid">{curated.map(({ slug, title, description, screenshot, version, sha256 }) => {
        const archive = siteHref(`community/${slug}-${version}.zip`);
        return <CommunityCard key={slug} title={title} image={screenshot && siteHref(screenshot)} href={archive} download
          score={curatedQuality(slug, version) ?? null} meta={`v${version} · MIT`}>
          <p>{description}</p>
          <a className="primary" href={archive} download>Download ZIP</a>
          <details><summary>SHA-256 checksum</summary><code>{sha256}</code></details>
        </CommunityCard>;
      })}</div>
    </section>}
    {panel==='catalog'&&!isPublicDetail&&bookmarks().length>0&&<details><summary>Bookmarked community projects</summary>
      {bookmarks().map(b=><p key={b.id}><a href={routeHref('community',{template:b.id})} onClick={navigate}>{b.title}</a></p>)}
    </details>}
    {session?.signedIn&&<Reports key={panel} reviewer={session.reviewer}/>}
    {panel==="catalog"&&!isPublicDetail&&<div id="repository-studio"><Repositories showSignIn={!capability}/></div>}
    {capability === false && (isPublicDetail
      ? <p>This Community page is unavailable here. <a href={routeHref('community')} onClick={navigate}>Browse repository-reviewed downloads</a>.</p>
      : <p>Direct uploads are unavailable here. Use a public GitHub repository for admin review.</p>)}
    {capability && <>
      <div id="upload-studio" className="community-actions">
        {session?.signedIn ? <>
          {session.canPublish === false
            ? <a href={routeHref('login')}>Connect GitHub to submit a template</a>
            : <button className="primary" type="button" disabled={busy} onClick={() => { setPanel('submit'); setDetail(null); setError(''); setMessage(''); }}>Submit a template</button>}
          <button className="secondary" type="button" disabled={busy} onClick={() => perform(() => openPanel('mine'))}>My submissions</button>
          {session.reviewer && <button className="secondary" type="button" disabled={busy} onClick={() => perform(() => openPanel('queue'))}>Admin queue</button>}
          <button className="secondary" type="button" disabled={busy} onClick={() => perform(async () => {
            await logout();
            setSession({ ...session, signedIn: false, reviewer: false }); setDetail(null); setPanel('catalog');
          })}>Sign out</button>
        </> : (session?.githubSignIn||session?.googleSignIn) && <SignIn/>}
        {demoSignIn && !session.signedIn && <>
          <button className="primary" type="button" disabled={busy} onClick={() => signInToPreview('user')}>User</button>
          <button className="secondary" type="button" disabled={busy} onClick={() => signInToPreview('admin')}>Admin</button>
        </>}
      </div>
      {demoSignIn && <p>Local preview uses sample accounts. Submissions reset when the preview restarts.</p>}
      {session && !session.signedIn && !session.githubSignIn && !session.googleSignIn && !demoSignIn && <p>GitHub sign-in is unavailable on this instance.</p>}
      {panel === 'catalog' && <>
        {!isPublicDetail && <form className="community-filters" onSubmit={(event) => { event.preventDefault(); setFilters({ q: search, category, stack, offset: 0 }); }}>
          <label>Search templates<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>{communityCategories.map((entry) => <option key={entry}>{entry}</option>)}
          </select></label>
          <label>Technology<select value={stack} onChange={e => setStack(e.target.value)}>
            <option value="">All technologies</option>{technologies.map(name => <option key={name}>{name}</option>)}
          </select></label>
          <button type="submit" className="secondary">Search</button>
        </form>}
        {!page && !error && <p role="status">Loading community templates…</p>}
        {template && <Listing reviewer={session?.reviewer} signedIn={session?.signedIn} template={template} navigate={navigate} />}
        {creator && <section className="community-portfolio" aria-labelledby="published-templates-heading">
          <div className="community-portfolio-heading">
            <h2 id="published-templates-heading">Published templates</h2>
            <ShareLink key={portfolioHref} href={portfolioHref} label="Copy portfolio link" />
          </div>
          <TemplateGrid templates={page.templates} navigate={navigate} showCreator={false} />
          {!page.templates.length && <p>No published templates on this page.</p>}
        </section>}
        {!isPublicDetail && page && <>
          <TemplateGrid templates={page.templates} navigate={navigate} />
          {!page.templates.length && <p>No published templates match this search.</p>}
        </>}
        {page?.templates && <div className="community-actions">
          {offset > 0 && <button className="secondary" onClick={() => goToPage(Math.max(0, offset - 24))}>Previous page</button>}
          {page.nextOffset !== null && <button className="secondary" onClick={() => goToPage(page.nextOffset)}>Next page</button>}
        </div>}
      </>}
      {panel === 'submit' && <>
        <p>Include an MIT license, README.md, PROJECT.md, AGENTS.md, prompts/task-1.md and a dependency manifest at the ZIP root.</p>
        <p>Put <code>starterkit.json</code> at the root of the ZIP with this format.</p>
        {detail ? <p>Keep the slug <code>{detail.submission.slug}</code> and use a version newer than <code>{detail.submission.version}</code>. The published version remains available during review.</p>
          : <pre>{'{ "schemaVersion": 2, "slug": "my-template", "version": "1.0.0", "license": "MIT" }'}</pre>}
        <ProjectForm key={detail?.submission.id ?? 'new'} update={detail?.submission} busy={busy} onUpload={send} />
      </>}
      {panel==='mine'&&<section className="health-guide">
        <h2>Contributor dashboard</h2>
        <p>Templates require review before publication. Showcase posts and official starters are separate.</p>
        <a href={routeHref('trials')+'#feedback'}>Give private workflow feedback</a><Maintenance/>
        <p>{items.filter(i=>i.isPublic).length} current releases · {items.filter(i=>i.status==='changes_requested').length} revisions need attention</p>
        {items.filter(i=>i.status==='changes_requested').map(i=><p key={i.id}>{i.title} · {i.reviewNote||'Open the submission for feedback.'}</p>)}
        <p>Review reports above and select a project to update its ZIP or respond to feedback.</p>
      </section>}
      {panel==='mine'&&items.length>0&&<p className="community-meta">{Object.entries(labels).map(([key,label])=>[label,items.filter(item=>item.status===key).length]).filter(([,n])=>n).map(row=>row.join(' · ')).join('  /  ')}</p>}
      {['mine','queue'].includes(panel)&&<>
        <details className="creator21"><summary>Private notifications · Recent activity</summary>
        <button type="button" className="secondary" disabled={busy} onClick={()=>perform(()=>openPanel(panel))}>Refresh activity</button>
        {!notifications.length&&<p>No updates yet.</p>}
        {notifications.map(i=><p key={i.id}>{i.title} v{i.version} · {i.outcome==='pending'&&i.round>1?'Resubmitted':labels[i.outcome]} · {new Date(i.occurred).toLocaleString()}</p>)}</details>
        <Filters items={items} labels={labels} filter={filter} set={setFilter}/>
        {!!items.length&&!visible.length&&<p role="status">No matching submissions. Try clearing the filters.</p>}</>}
      {['mine', 'queue'].includes(panel) && <ul className="community-submissions">
        {!items.length && <li>No submissions yet.</li>}
        {visible.map((item) => <li key={item.id}><Activity item={item} admin={panel==="queue"}/>
          <button type="button" className="secondary" disabled={busy} onClick={() => perform(async () => {
            const result = await api(`/submissions/${item.id}`);
            setDetail({ ...result, reviewing: panel === 'queue' });
            setPanel('detail');
          })}>{item.title} · v{item.version}</button>
          <span>{item.unlisted && item.status === 'published' ? 'Unlisted' : labels[item.status]}</span>
          {item.status === 'published' && <QualityBadge score={item.quality} />}
          {panel === 'mine' && item.isPublic && <>
            <PublishedTemplateActions listingId={item.listingId} navigate={navigate} />
            <button type="button" className="secondary" disabled={busy} onClick={() => {
              setDetail({ submission: item }); setPanel('submit'); setError(''); setMessage('');
            }}>Submit update</button>
          </>}
        </li>)}
      </ul>}
      {panel === 'detail' && detail && <>
        <p className="community-meta">v{detail.submission.version} · {labels[detail.submission.status]}</p>
        <Timeline key={detail.submission.id} detail={detail} labels={labels}/>
        {!!detail.history?.length&&<details><summary>Review history</summary>
          {detail.history.map((row,i)=><p key={i}>{new Date(row.time).toLocaleDateString()} · {labels[row.outcome]}{row.note!==detail.submission.reviewNote&&row.note?' · '+row.note:''}</p>)}
        </details>}
        {detail.submission.reviewNote && <p className="community-message">{detail.submission.reviewNote}</p>}
        {detail.submission.status === 'published' &&
          <QualityBadge score={detail.submission.quality} />}
        {!detail.reviewing && detail.submission.isPublic &&
          <PublishedTemplateActions listingId={detail.submission.listingId} navigate={navigate} />}
        {!detail.reviewing && detail.submission.status === 'changes_requested' && <button disabled={busy} onClick={()=>perform(async()=>{
          const path='/submissions/'+detail.submission.id;
          await api(path+'/revise',{method:'POST'});setDetail(await api(path));
        })}>Revise submission</button>}
        {!detail.reviewing && detail.submission.status === 'draft' && <ProjectForm detail={detail} busy={busy} onUpload={send} />}
        {!detail.reviewing && ['draft', 'pending', 'changes_requested'].includes(detail.submission.status) &&
          <button type="button" className="secondary" disabled={busy} onClick={() => perform(async () => {
            await api(`/submissions/${detail.submission.id}/withdraw`, { method: 'POST' }); await openPanel('mine');
            setMessage('Submission withdrawn.');
          })}>Withdraw submission</button>}
        {detail.reviewing && (detail.submission.status === 'pending' || (detail.submission.isPublic && !detail.submission.quality)) &&
          <Review key={detail.submission.id} detail={detail} busy={busy} backfill={detail.submission.isPublic} onDecision={(data) => perform(async () => {
            await api(`/submissions/${detail.submission.id}/review`, { method: 'POST', data });
            await openPanel('queue');
            const messages = { reject:'Revision rejected.', approve: 'Template and quality score published.', score_published: 'Quality score published.', request_changes: 'Feedback sent to the creator.' };
            setMessage(messages[data.decision]);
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
