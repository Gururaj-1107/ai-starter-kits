import React, { useRef, useState, useMemo } from 'react';
import { siteHref, routeHref } from './routes.mjs';
import { QualityBadge } from './quality-score';
import { starterQuality } from './template-quality.mjs';
import './catalog-gallery.css';

type Starter = {
  id: string;
  version: string;
  name: string;
  description: string;
  stack: string;
  capabilities: string[];
  discovery?: { genre: string; audiences: string[] };
  keywords: string[];
  defaultConfiguration: string;
  configurations: { id: string; features?: string[]; modules: { deployment: string; auth: string } }[];
  presentation?: { screenshot: string };
};
type Recommendation = { template: Starter; matches: string[]; score: number };

const taxonomy: Record<string, [domain: string, workflow: string]> = {
  "resume-analyzer": ["AI Tools","Career writing"],
  "pdf-chat": ["AI Tools","Document search"],
  "personal-assistant": ["AI Tools","Daily planning"],
  practice: ['Education', 'Coding practice'],
  construction: ['Operations', 'Construction costs'],
  recruitment: ['Team Tools', 'Interview scheduling'],
  restaurant: ['Commerce', 'Restaurant orders'],
  placement: ['Education', 'Placement drives'],
  freelance: ['Team Tools', 'Client milestones'],
  warehouse: ['Operations', 'Warehouse transfers'],
  submission: ['Events & Community', 'Team submissions'],
  roadmap: ['Education', 'Skill dependencies'],
  'service-sla': ['Operations', 'Service requests'],
  'hackathon-judging': ['Events & Community', 'Hackathon judging'],
  'experiment-tracker': ['Education', 'Research experiment'],
  'subscription-planner': ['Data & Reporting', 'Subscription renewals'],
  'feedback-roadmap': ['Product development', 'Customer feedback'],
  'equipment-lending': ['Equipment', 'Equipment reservations'],
  'incident-status': ['Service operations', 'Incident status'],
  'hackathon-team': ['Hackathons', 'Hackathon team'],
  'study-planner': ['Education', 'Study scheduling'],
  'csv-review': ['Data & reporting', 'Data quality'],
  appointments: ['Operations', 'Service scheduling'],
  tracker: ['Productivity', 'Task management'],
  'help-desk': ['Customer support', 'Knowledge base'],
  approvals: ['Operations', 'Approvals'],
  inventory: ['Operations', 'Stock management'],
  incidents: ['IT and engineering', 'Incident management'],
  assignments: ['Education', 'Assignment review'],
  events: ['Events and community', 'Event registration'],
  lending: ['Operations', 'Equipment lending'],
  volunteers: ['Events and community', 'Shift scheduling'],
  'supplier-quotes': ['Procurement', 'Quote comparison'],
  'plant-care': ['Facilities', 'Recurring care rounds'],
  grocery: ['Retail', 'Grocery inventory'],
  retail: ['Retail', 'E-commerce and fulfillment'],
  employees: ['Human resources', 'Employee and leave management'],
  chat: ['Collaboration', 'Team messaging'],
  'print-jobs': ['Production', 'Job tickets'],
  'translation-review': ['Localization', 'Translation review'],
  'reading-library': ['Education', 'Research reading'],
  'budget-ledger': ['Personal finance', 'Expense tracking'],
  'grant-tracker': ['Operations', 'Grant applications'],
  'classroom-quiz': ['Education', 'Scored quizzes'],
  'publishing-desk': ['Publishing', 'Editorial review'],
  'accessibility-remediation': ['IT and engineering', 'Accessibility remediation'],
  'field-inspection': ['Operations', 'Field inspections'],
  'dataset-labeling': ['Data & reporting', 'Dataset labeling'],
  'conference-review': ['Events and community', 'Proposal review'],
  'procedure-acknowledgment': ['Operations', 'Procedure acknowledgments'],
  'recipe-scaling': ['Food and hospitality', 'Recipe scaling'],
  'public-changelog': ['IT and engineering', 'Release notes'],
  'resource-directory': ['Events and community', 'Resource moderation'],
  'training-matrix': ['Events and community', 'Volunteer training'],
};
const readable = (id: string) => id.replaceAll('-', ' ').replace(/^./, (letter) => letter.toUpperCase());
export function stackLabel(stack: string) {
  if (stack === 'react-express-sqlite') return 'React / Express / SQLite';
  if (stack === 'react-express-postgres') return 'React / Express / PostgreSQL';
  return readable(stack);
}

function deploymentLabel(reference: string) {
  const id = reference.split('@')[0];
  if (id === 'local') return 'Local Node.js';
  if (id === 'docker-compose') return 'Docker Compose';
  return readable(id);
}

const facets = [
  { key: 'audience', label: 'Audience' },
  { key: 'domain', label: 'Domain' },
  { key: 'workflow', label: 'Workflow' },
  { key: 'stack', label: 'Stack' },
  { key: 'deployment', label: 'Deployment' },
] as const;
type Facet = typeof facets[number]['key'];
const empty: Record<Facet, string> = { audience: '', domain: '', workflow: '', stack: '', deployment: '' };
import {genres,audiences,shareableFilters} from './catalog-filters';
const normalize = (value: string) => value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const pageSize = 12;

function catalogConfiguration(starter: Starter, deployment: string) {
  const fallback = starter.defaultConfiguration;
  if (!deployment) return fallback;
  const options = starter.configurations.filter(({ modules }) => deploymentLabel(modules.deployment) === (deployment==='No Docker required'?'Local Node.js':deployment));
  return options.find(({ id }) => id === fallback)?.id ?? options[0]?.id ?? fallback;
}

const demos:Record<string,string[]>={
  placement:['Create student profile','Apply to eligible drive','Shortlist candidate','Record placement'],
  freelance:['Create milestone','Send deliverable','Accept work','Issue invoice','Mark paid'],
  warehouse:['Receive 10 units at A','Transfer to B','Count 5 at A','Record adjustment'],
  submission:['Register team','Submit revision','Approve latest revision','Publish project'],
  roadmap:['Add a skill','Link a prerequisite','Master the prerequisite','Schedule review']
};
function Detail({t}:{t:Starter}){
 const [index,advance]=useState(0);
 const [qty,setQty]=useState(4);
 const labels:Record<string,string>={placement:'Student GPA (minimum 6)',warehouse:'Units to transfer (10 available)',freelance:'Fee in dollars',submission:'Team size (maximum 5)',roadmap:'Hours per skill'};
 const progress:Record<string,string>={
   warehouse:'Bin A '+(index>=3?5:index>=2?10-qty:index===1?10:0)+' / B '+(index>=2?qty:0)+(index>=4?' / Adjustment '+(qty-5):''),
   freelance:'Outstanding $'+(index===4?qty:0)+' / Received $'+(index===5?qty:0),
   placement:qty<6?'Ineligible for this drive':'Eligible for this drive',
   submission:qty>5?'Reduce team size to register':index===4?'Published':'Private',
   roadmap:'Study hours completed '+(index>=3?qty:0)+' of '+(2*qty)
 };
 const denied=(t.id==='placement'&&index===1&&qty<6)||(t.id==='submission'&&qty>5)||(t.id==='warehouse'&&qty>10);
 const steps=demos[t.id];
 const team=t.stack.includes('postgres');
 return <details className="kit-detail"><summary>Workflow and setup</summary>
   <p>{team?'Team / Docker and PostgreSQL':'Local / SQLite'} / {t.configurations.length} configurations</p>
   <p>React interface / Express API / {team?'PostgreSQL':'SQLite'}</p>
   <p>Included / {t.capabilities.join(', ')}</p>
   {steps&&<section><strong>Quick calculation</strong><p>Simulated with sample data in this tab.</p>
     <label>{labels[t.id]}<input type="number" min={1} max={10000} value={qty} onChange={e=>{setQty(Math.min(10000,Math.max(1,Math.floor(Number(e.target.value)))));advance(0);}}/></label>
     <p aria-live="polite">{progress[t.id]}</p>
     <progress value={index} max={steps.length}/><ol>{steps.slice(0,index).map(step=><li key={step}>{step}</li>)}</ol>
     <button className="secondary" disabled={denied} onClick={()=>advance(index===steps.length?0:index+1)}>{steps[index]??'Reset example'}</button></section>}
   <a href={new URL('build/?configuration='+t.defaultConfiguration,siteHref('')).href}>View full setup and tests</a>
 </details>;
}
export function CatalogView({ entries, recommendedConfigurations, selected, hasBrief, busy, onSelect, publicFilters, onFiltersChange, children }: {
  entries: Recommendation[];
  recommendedConfigurations: Record<string, string>;
  selected: string;
  hasBrief: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  publicFilters: Record<string, string>;
  onFiltersChange: (filters: Record<string, string>) => void;
  children: React.ReactNode;
}) {
  const [search, setSearch] = useState('');
  const [localFilters, setLocalFilters] = useState(empty);
  const filters = { ...localFilters, audience: publicFilters.audience ?? '' };
  const genre = publicFilters.genre ?? '';
  const [page, setPage] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterToggle = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [difficulty,setDifficulty]=useState('');
  React.useEffect(()=>{
    const search=(e:KeyboardEvent)=>{
      if(e.key!=='/'||e.metaKey||e.ctrlKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName))return;
      const el = searchInput.current;
      if(el?.offsetWidth){e.preventDefault();el.focus();}
    };
    document.addEventListener('keydown',search);return ()=>document.removeEventListener('keydown',search);
  },[]);
  const [ability,setAbility]=useState('');
  const [shortlist,setShortlist]=useState<string[]>([]);
  const [recent,setRecent]=useState<string[]>([]);
  const [notice,setNotice]=useState('');
  const [saved,setSaved]=useState<string[]>(()=>{
    try{
      const value=JSON.parse(localStorage.getItem('starter-favorites')??'[]');
      return Array.isArray(value)?value.filter(id=>entries.some(e=>e.template.id===id)):[];
    }catch{return [];}
  });
  const compared=shortlist.map(id=>entries.find(entry=>entry.template.id===id)?.template).filter((t):t is Starter=>!!t);
  function favorite(id:string){
    const next=saved.includes(id)?saved.filter(k=>k!==id):[...saved,id];
    setSaved(next);setPage(0);
    try{localStorage.setItem('starter-favorites',JSON.stringify(next));}
    catch{setNotice('Favorites will last only until you close this page.');}
  }
  const query = normalize(search);
  const annotated = useMemo(()=>entries.map((entry) => {
    const { template } = entry;
    const [domain, workflow] = taxonomy[template.id] ?? ['Other', readable(template.capabilities[0] ?? template.id)];
    return { ...entry, metadata: { audience: template.discovery?.audiences ?? [], domain: [domain], workflow: [workflow], stack: [stackLabel(template.stack)],
      deployment: [...new Set(template.configurations.map(({ modules }) => deploymentLabel(modules.deployment))),
        ...(template.stack === 'react-express-sqlite' && template.configurations.some(c=>c.modules.deployment.startsWith('local@')) ? ['No Docker required'] : [])] } };
  }).map(entry=>{const {template,metadata}=entry;
    const words = normalize([template.name, template.description, template.discovery?.genre, ...template.keywords, ...Object.values(metadata).flat()].join(' ')).join(' ');
    return {...entry,words};
  }),[entries]);
  const results = annotated.filter(({template,metadata,words})=>{
    const has=template.configurations.some(c=>ability==='accounts'?c.modules.auth&&!c.modules.auth.startsWith('no-auth'):
      c.features?.some(ref=>ref.startsWith(ability+'@')));
    const level=template.stack.includes('postgres')?'Team':template.configurations.length>1?'Intermediate':'Beginner';
    return (!difficulty||level===difficulty)&&(!ability||(ability==='favorites'?saved.includes(template.id):has))
      && query.every((term) => words.includes(term))
      && (!genre || template.discovery?.genre === genre)
      && facets.every(({ key }) => !filters[key] || metadata[key].includes(filters[key]));
  });
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const shown = results.slice(page * pageSize, (page + 1) * pageSize);
  const filterCount = [genre, difficulty, ability, ...Object.values(filters)].filter(Boolean).length;
  const filtered = Boolean(search.trim() || filterCount);
  const top = new Set(Object.keys(recommendedConfigurations));
  const shelves = !filtered && !hasBrief
    ? genres.filter((label) => shown.some(({ template }) => template.discovery?.genre === label))
      .map((label) => ({ label, cards: shown.filter(({ template }) => template.discovery?.genre === label) }))
    : [{ label: '', cards: shown }];

  function changePage(nextPage: number) {
    if (nextPage < 0 || nextPage >= pageCount) return;
    setPage(nextPage);
    heading.current?.focus();
  }

  function changePublicFilter(key: keyof typeof shareableFilters, value: string) {
    const next = { ...publicFilters };
    if (value) next[key] = value;
    else delete next[key];
    onFiltersChange(next);
    setPage(0);
  }

  function clearFilters() {
    setSearch('');
    setAbility('');
    setDifficulty('');
    setLocalFilters(empty);
    setPage(0);
    onFiltersChange({});
    searchInput.current?.focus();
  }

  return <section aria-labelledby="browse-heading" className="browse catalog-gallery">
    <div className="catalog-gallery-heading">
      <h1 id="browse-heading" ref={heading} tabIndex={-1}>Browse starters</h1>
      <div className="catalog-gallery-status">
        <span role="status" className="catalog-size">
          {filtered && `${results.length} of `}{entries.length} {entries.length === 1 ? 'starter' : 'starters'}
        </span>
        {filtered && <button type="button" className="text-button" onClick={clearFilters}>Clear filters</button>}
      </div>
    </div>
    <div className="catalog-gallery-tools">
      <label className="catalog-gallery-search">
        <span className="sr-only">Search starters</span>
        <span className="catalog-search-icon" aria-hidden="true" />
        <input type="search" ref={searchInput} accessKey="k" aria-keyshortcuts="/" placeholder="Search starters"
          value={search} onChange={event => { setSearch(event.target.value); setPage(0); }}
          onKeyDown={event => { if (event.key === 'Escape') { setSearch(''); setPage(0); } }} />
        {!search && <kbd aria-hidden="true">/</kbd>}
      </label>
      <button className="secondary catalog-filter-toggle" type="button" ref={filterToggle}
        aria-expanded={filtersOpen} aria-controls="catalog-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
          <circle cx="8.5" cy="7" r="2.5" /><circle cx="15.5" cy="17" r="2.5" />
        </svg>
        Filters
        {filterCount > 0 && <span>{filterCount}<span className="sr-only"> active</span></span>}
      </button>
      <div id="catalog-filters" className="catalog-gallery-facets" role="group" aria-label="Starter filters"
        hidden={!filtersOpen} onKeyDown={event => {
          if (event.key === 'Escape') {
            setFiltersOpen(false);
            filterToggle.current?.focus();
          }
        }}>
        <label>Genre
          <select aria-label="Filter by genre" value={genre} onChange={event => changePublicFilter('genre', event.target.value)}>
            <option value="">All genres</option>
            {genres.map(label => <option key={label}>{label}</option>)}
          </select>
        </label>
        {facets.map(({ key, label }) => <label key={key}>{label}
          <select aria-label={`Filter by ${label.toLowerCase()}`} value={filters[key]}
            onChange={event => {
              const value = event.target.value;
              if (key === 'audience') changePublicFilter(key, value);
              else {
                setLocalFilters({ ...localFilters, [key]: value });
                setPage(0);
              }
            }}>
            <option value="">{key === 'audience' ? 'All audiences' : `Any ${label.toLowerCase()}`}</option>
            {(key === 'audience' ? audiences : [...new Set(annotated.flatMap(({ metadata }) => metadata[key]))].sort((a, b) => a.localeCompare(b)))
              .map(value => <option key={value}>{value}</option>)}
          </select>
        </label>)}
        <label>Setup difficulty
          <select value={difficulty} onChange={event => { setDifficulty(event.target.value); setPage(0); }}>
            <option value="">All levels</option><option>Beginner</option><option>Intermediate</option><option>Team</option>
          </select>
        </label>
        <label>Capability or collection
          <select value={ability} onChange={event => { setAbility(event.target.value); setPage(0); }}>
            <option value="">All capabilities</option><option value="favorites">My favorites ({saved.length})</option>
            <option value="csv-import">Import CSV</option><option value="notifications">Notifications</option>
            <option value="kanban">Kanban board</option><option value="filters">Saved filters</option>
            <option value="comments">Discussions</option><option value="accounts">Account sign-in</option>
            <option value="calendar">Calendar export</option><option value="reporting">CSV reporting</option>
            <option value="activity">Activity history</option>
          </select>
        </label>
      </div>
    </div>
    {!!recent.length && <div className="catalog-recent">Recent in this tab
      {recent.map(id => <button key={id} className="text-button" onClick={() => onSelect(id)}>{id}</button>)}
    </div>}
    {notice && <p role="status">{notice}</p>}
    {compared.length>0&&<section aria-label="Starter comparison" className="catalog-comparison">
      <h3>Compare starters ({compared.length}/3)</h3>
      <div>{compared.map(t=><article key={t.id}><strong>{t.name}</strong>
        <p>{stackLabel(t.stack)}</p><p>{t.description}</p>
        <p>{t.configurations.length} presets / {t.configurations.some(c=>!c.modules.auth.startsWith('no-auth'))?'Sign-in available':'No sign-in'}</p>
        <p>{[...new Set(t.configurations.flatMap(c=>c.features?.map(ref=>ref.split('@')[0])??[]))].join(', ')||'Base workflow'}</p>
        <button className="secondary" onClick={()=>onSelect(t.defaultConfiguration)}>Open {t.name}</button>
        <button className="text-button" onClick={()=>setShortlist(shortlist.filter(id=>id!==t.id))}>Remove {t.name}</button>
      </article>)}</div>
    </section>}
    {children}
    {hasBrief && !top.size && <p className="catalog-gallery-feedback" role="status">No strong match. Select any starter to see what it includes.</p>}
    {results.length === 0 && <p className="catalog-gallery-feedback" role="status">No starters match this search. Clear a filter or try a broader term.</p>}
    {filters.deployment==='No Docker required' && <p className="catalog-gallery-feedback">Showing local SQLite presets. PostgreSQL needs Docker for its bundled database, even with host Node.</p>}
    {shelves.map(({ label, cards }) => <div className="catalog-shelf" key={label}>
    {label && <h3>{label}</h3>}
    <div className="catalog-gallery-grid">
      {cards.map(({ template, matches, metadata }) => <div className="catalog-entry" key={template.id}><button className="catalog-gallery-card" type="button"
        aria-pressed={template.id === selected} aria-labelledby={`title-${template.id}`}
        aria-describedby={`summary-${template.id} details-${template.id} score-${template.id}${matches.length || top.has(template.id) ? ` match-${template.id}` : ''}`}
        onClick={()=>{
          const id=template.configurations.find(c=>c.features?.some(ref=>ref.startsWith(ability+'@')))?.id
            ||(!filters.deployment && recommendedConfigurations[template.id])||catalogConfiguration(template,filters.deployment);
          setRecent([id,...recent.filter(k=>k!==id)].slice(0,3));onSelect(id);
        }} disabled={busy}>
        <span className="catalog-gallery-media" data-starter={template.id} aria-hidden="true">{template.presentation
          ? <span className="catalog-gallery-frame"><img src={siteHref(template.presentation.screenshot)} alt="" loading="lazy" decoding="async" /></span>
          : <span className="catalog-gallery-symbol"><i /><i /><i /></span>}</span>
        <span className="catalog-gallery-content">
          <span className="catalog-gallery-title" id={`title-${template.id}`}>{template.name}</span>
          <span className="catalog-gallery-arrow" aria-hidden="true">→</span>
          <span className="catalog-gallery-description" id={`summary-${template.id}`}>{template.description}</span>
          <span className="catalog-gallery-meta" id={`details-${template.id}`}><span>{metadata.workflow[0]}</span><span>{metadata.deployment.join(' / ')}</span></span>
          <QualityBadge score={starterQuality(template)} id={`score-${template.id}`} />
          {(matches.length > 0 || top.has(template.id)) && <span className="catalog-gallery-matches" id={`match-${template.id}`}>
            {top.has(template.id) && 'Recommended'}{top.has(template.id) && matches.length > 0 && ' · '}
            {matches.length > 0 && `Matched on ${matches.join(', ')}`}</span>}
        </span>
      </button>
      <a className="starter-detail-link" href={siteHref('starter/?id='+template.id)}>Explore {template.name}</a>
      <Detail t={template}/>
      <div className="catalog-save" role="group" aria-labelledby={`title-${template.id}`}>
        <a href={routeHref('demo',{starter:template.id})} aria-label={'Try live demo of ' + template.name}>Try live demo</a>
        <button className="text-button" aria-label="Favorite" aria-describedby={`title-${template.id}`} aria-pressed={saved.includes(template.id)}
          onClick={()=>favorite(template.id)}>{saved.includes(template.id)?'Saved on device':'Favorite'}</button>
        <button className="text-button" aria-label="Compare" aria-describedby={`title-${template.id}`} aria-pressed={shortlist.includes(template.id)}
          disabled={shortlist.length===3&&!shortlist.includes(template.id)}
          onClick={()=>setShortlist(shortlist.includes(template.id)?shortlist.filter(k=>k!==template.id):[...shortlist,template.id])}>
          {shortlist.includes(template.id)?'Comparing':'Compare'}</button>
      </div></div>)}
    </div></div>)}
    {pageCount > 1 && <nav className="catalog-gallery-pages" aria-label="Catalog pages">
      <button type="button" className="secondary" aria-disabled={page === 0} onClick={() => changePage(page - 1)}>Previous</button>
      <span role="status">Page {page + 1} of {pageCount}</span>
      <button type="button" className="secondary" aria-disabled={page === pageCount - 1} onClick={() => changePage(page + 1)}>Next</button>
    </nav>}
  </section>;
}
