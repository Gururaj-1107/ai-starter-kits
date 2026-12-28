import {Scope} from './journey.jsx';
import React, { useRef, useState, useMemo } from 'react';
import { siteHref, routeHref } from './routes.mjs';
import { ThumbnailRating } from './quality-score';
import { starterQuality } from './template-quality.mjs';
import {StackMarks} from './stack-marks';
import {fit} from './fit.mjs';
import {kits} from '../kits/catalog.mjs';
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
  apartment: ['Facilities', 'Apartment management'],
  fleet: ['Operations', 'Fleet management'],
  research: ['Collaboration', 'Research collaboration'],
  assets: ['Productivity', 'Digital asset management'],
  career: ['Education', 'Career planning'],
  exchange: ['Education', 'Campus resource checkout'],
  rescue: ['Events & Community', 'Food rescue'],
  dispatch: ['Operations', 'Field service dispatch'],
  maintainer: ['IT and engineering', 'Release coordination'],
  shiftboard: ['Events & Community', 'Volunteer shift coordination'],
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
  'csv-review': ['Data & Reporting', 'Data quality'],
  appointments: ['Operations', 'Service scheduling'],
  tracker: ['Productivity', 'Task management'],
  'help-desk': ['Customer support', 'Knowledge base'],
  approvals: ['Operations', 'Approvals'],
  inventory: ['Operations', 'Stock management'],
  incidents: ['IT and engineering', 'Incident management'],
  assignments: ['Education', 'Assignment review'],
  events: ['Events & Community', 'Event registration'],
  lending: ['Operations', 'Equipment lending'],
  volunteers: ['Events & Community', 'Shift scheduling'],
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
  'dataset-labeling': ['Data & Reporting', 'Dataset labeling'],
  'conference-review': ['Events & Community', 'Proposal review'],
  'procedure-acknowledgment': ['Operations', 'Procedure acknowledgments'],
  'recipe-scaling': ['Food and hospitality', 'Recipe scaling'],
  'public-changelog': ['IT and engineering', 'Release notes'],
  'resource-directory': ['Events & Community', 'Resource moderation'],
  'training-matrix': ['Events & Community', 'Volunteer training'],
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
const pageSize = 16;

// A starter qualifies only when one tested preset satisfies both choices.
function catalogConfiguration(starter: Starter, deployment: string, ability: string, recommended?: string) {
  const options = starter.configurations.filter(({ modules, features }) => {
    if (deployment === 'No Docker required') {
      if (starter.stack !== 'react-express-sqlite' || !modules.deployment.startsWith('local@')) return false;
    } else if (deployment && deploymentLabel(modules.deployment) !== deployment) return false;
    if (!ability || ability === 'favorites') return true;
    if (ability === 'accounts') return !modules.auth.startsWith('no-auth@');
    return features?.some(ref => ref.startsWith(ability + '@'));
  });
  return options.find(c => c.id === recommended) ??
    options.find(c => c.id === starter.defaultConfiguration) ?? options[0];
}

export function CatalogView({ brief, saved, compared, setCompared, navigate, entries, features, recommendedConfigurations, selected, hasBrief, busy, onSelect, publicFilters, onFiltersChange, children }: {
  brief: string;
  saved: string[];
  compared: {starter:Starter; preset:string}[];
  setCompared: (items: {starter:Starter; preset:string}[]) => void;
  navigate: React.MouseEventHandler<HTMLAnchorElement>;
  entries: Recommendation[];
  features: {id: string; label: string}[];
  recommendedConfigurations: Record<string, string>;
  selected: string;
  hasBrief: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  publicFilters: Record<string, string>;
  onFiltersChange: (filters: Record<string, string>) => void;
  children: React.ReactNode;
}) {
  const [compact, layout] = useState(false);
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
  const [recent,setRecent]=useState<string[]>([]);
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
  const portable = kits.map(kit=>({...kit,metadata:{
    domain:[kit.domain],workflow:[kit.workflow],stack:[kit.stack,...kit.stack.split(' / ')],deployment:[kit.runtime.includes('Docker')?'Docker Compose':'No Docker required'],audience:audiences
  }}));
  const other = portable.filter(kit=>{
    const terms=normalize([kit.name,kit.stack,kit.domain,kit.workflow,kit.genre,kit.runtime,kit.description,kit.keywords].join(' '));
    const suitability=fit(brief,kit);
    return suitability.allowed && (!ability || (ability==='favorites' && saved.includes(kit.id))) && (!difficulty||difficulty===(kit.runtime.includes('Docker')?'Team':'Intermediate')) && (!genre||genre===kit.genre)
      && query.every(term=>terms.some(word=>word.includes(term)))
      && facets.every(({key})=>!filters[key]||kit.metadata[key].includes(filters[key]))
      && (!brief || search.trim() || kit.metadata.stack.includes(filters.stack) || suitability.hits.length || suitability.constrained);
  });
  const results = annotated.flatMap(entry => {
    const {template,metadata,words} = entry;
    const level = template.stack.includes('postgres') ? 'Team' : template.configurations.length > 1 ? 'Intermediate' : 'Beginner';
    if ((difficulty && level !== difficulty) || (ability === 'favorites' && !saved.includes(template.id))
      || !query.every(term => words.includes(term))
      || (genre && template.discovery?.genre !== genre)
      || facets.some(({key}) => filters[key] && !metadata[key].includes(filters[key]))) return [];
    const suitability=fit(brief,template);
    if((suitability.requireDocker&&filters.deployment&&filters.deployment!=='Docker Compose') || !suitability.allowed || (suitability.noDocker && filters.deployment==='Docker Compose'))return [];
    const preset = catalogConfiguration(template, suitability.requireDocker?'Docker Compose':suitability.noDocker?'No Docker required':filters.deployment, ability, recommendedConfigurations[template.id]);
    return preset ? [{...entry, preset}] : [];
  });
  // Share the first page with standalone kits while keeping ranked brief matches first.
  const split = hasBrief
    ? results.filter(({ template }) => recommendedConfigurations[template.id]).length
    : Math.max(pageSize / 2, pageSize - other.length);
  const pool = [...results.slice(0, split), ...other.map(kit => ({ kit })), ...results.slice(split)];
  const itemOf=(entry: typeof pool[number])=>'kit' in entry?entry.kit:entry.template;
  // Rank only the shortlist. Keep the rest in the existing discovery order.
  const best=hasBrief?pool.flatMap(entry=>{
    const item=itemOf(entry);
    const score=fit(brief,item).score+('kit' in entry?0:recommendedConfigurations[item.id]?12:0);
    return score>0?[{entry,score}]:[];
  }).sort((a,b)=>b.score-a.score).slice(0,3).map(row=>row.entry):[];
  const combined=[...best,...pool.filter(entry=>!best.includes(entry))];
  const pageCount = Math.max(1, Math.ceil(combined.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const shown = combined.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const filterCount = [genre, difficulty, ability, ...Object.values(filters)].filter(Boolean).length;
  const filtered = Boolean(search.trim() || filterCount);
  const top = new Set(results.filter(r => r.preset.id === recommendedConfigurations[r.template.id]).map(r => r.template.id));
  const genreOf = (entry: typeof combined[number]) => 'kit' in entry ? entry.kit.genre : entry.template.discovery?.genre;
  const shelves = !filtered && !hasBrief
    ? genres.filter((label) => shown.some(entry => genreOf(entry) === label))
      .map((label) => ({ label, cards: shown.filter(entry => genreOf(entry) === label) }))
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

  return <section aria-labelledby="browse-heading" data-compact={compact} className="browse catalog-gallery">
    <div className="catalog-gallery-heading">
      <h1 id="browse-heading" ref={heading} tabIndex={-1}>Browse starters</h1>
      <div className="catalog-gallery-status">
        <button className="secondary" type="button" aria-pressed={compact} onClick={()=>layout(!compact)}>Compact list</button>
        <span role="status" className="catalog-size">
          {filtered && `${combined.length} of `}{entries.length+kits.length} {entries.length+kits.length === 1 ? 'starter' : 'starters'}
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
            {(key === 'audience' ? audiences : [...new Set([...annotated,...portable].flatMap(({ metadata }) => metadata[key]))].sort((a, b) => a.localeCompare(b)))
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
            <option value="accounts">Account sign-in</option>
            {features.map(({id,label}) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
    </div>
    <div className="active-filters">{Object.entries({genre,difficulty,ability,...filters}).map(([key,value])=>value&&
      <button type="button" key={key} onClick={()=>{
        if(key==='genre'||key==='audience')changePublicFilter(key,'');
        else if(key==='difficulty')setDifficulty('');
        else if(key==='ability')setAbility('');
        else setLocalFilters({...localFilters,[key]:''});
        setPage(0);
        filterToggle.current?.focus();
      }} aria-label={'Remove '+value}>{value} ×</button>)}</div>
    {!!recent.length && <div className="catalog-recent">Recent in this tab
      {recent.map(id => <button key={id} className="text-button" onClick={() => onSelect(id)}>{id}</button>)}
    </div>}
    {compared.length>0&&<section aria-label="Starter comparison" className="catalog-comparison">
      <h3>Compare starters ({compared.length}/3)</h3>
      <div>{compared.map(({starter:t,preset})=><article key={t.id}><strong>{t.name}</strong>
        {preset==='standalone'?<>
        <p>{t.stack}</p><p>{t.description}</p><p>{kits.find(k=>k.id===t.id)?.runtime} · Local operator</p>
        <a onClick={navigate} href={routeHref('starter',{id:t.id})}>Open {t.name}</a>
        </>:<><p>{stackLabel(t.stack)}</p><p>{t.description}</p>
        <p>{t.configurations.length} presets / {t.configurations.some(c=>!c.modules.auth.startsWith('no-auth'))?'Sign-in available':'No sign-in'}</p>
        <p>{[...new Set(t.configurations.flatMap(c=>c.features?.map(ref=>ref.split('@')[0])??[]))].join(', ')||'Base workflow'}</p>
        <p>Selected preset <code>{preset}</code></p>
        <button className="secondary" onClick={()=>onSelect(preset)}>Open {t.name}</button></>}
        <button className="text-button" onClick={()=>setCompared(compared.filter(item=>item.starter.id!==t.id))}>Remove {t.name}</button>
      </article>)}</div>
    </section>}
    {children}
    {best.length>0 && <section className="catalog-comparison" aria-label="Closest matches">
      <h3>Closest matches</h3><div>{best.map(entry=>{
        const item=itemOf(entry), match=fit(brief,item);
        return <article key={item.id}><strong>{item.name}</strong><p>{item.description}</p>
          <Scope item={item} brief={brief} preset={'kit' in entry?null:entry.preset.id}/>
          <p>{'kit' in entry?entry.kit.runtime+' · '+(entry.kit.runtime.includes('Docker')?'Team setup':'Intermediate'):(item.stack.includes('postgres')?'Team setup · Docker Compose':entry.preset.modules.deployment.startsWith('docker')?'Docker Compose':'Local · Node.js and SQLite')}</p>
          <p>Matched on {match.hits.join(', ')||item.stack}</p>
          {match.gaps.length>0&&<p>Confirm or add · {match.gaps.join(', ')}. {/(hackathon|6 hours|12 hours|solo)/i.test(brief)?'Defer extras until your demo works.':'Review these before committing to scope.'}</p>}
          <a href={routeHref('starter','kit' in entry?{id:item.id}:{id:item.id,preset:entry.preset.id})} onClick={navigate}>Review {item.name}</a>
        </article>;
      })}</div>
    </section>}
    {hasBrief && !combined.length && <p>No tested combination matches these constraints. Check for conflicting requirements. Try Python with DuckDB for analysis, Go with SQLite for local tools, or Java with PostgreSQL and Docker for a transactional app. Clear filters before retrying.</p>}
    {hasBrief && !other.length && !top.size && <p className="catalog-gallery-feedback" role="status">No strong match. Select any starter to see what it includes.</p>}
    {results.length === 0 && !other.length && <p className="catalog-gallery-feedback" role="status">No starters match this search. Clear a filter or try a broader term.</p>}
    {filters.deployment==='No Docker required' && <p className="catalog-gallery-feedback">Showing local SQLite presets and standalone projects. PostgreSQL needs Docker for its bundled database, even with host Node.</p>}
    <div className="page-turn" key={currentPage}>
    {shelves.map(({ label, cards }) => <div className="catalog-shelf" key={label}>
    {label && <h2>{label}</h2>}
    <div className="catalog-gallery-grid">
      {cards.map(entry => {
        if ('kit' in entry) {
          const { kit } = entry;
          return <a key={kit.id} className="catalog-entry standalone-card" onClick={navigate}
            href={routeHref('starter', { id: kit.id })} aria-label={'Details for ' + kit.name}
            aria-describedby={'summary-' + kit.id}>
            <span className="catalog-gallery-media" data-starter={kit.id}>
              <span className="catalog-gallery-frame">{kit.example && !kit.preview ? <span className="kit-result">
                <strong>{kit.workflow}</strong>
                <span>{kit.example}</span>
              </span> : <img src={siteHref('previews/' + kit.id + '.webp')} alt="" loading="lazy" decoding="async" />}</span>
              <span className="thumbnail-language"><StackMarks stack={kit.stack.split(' / ')[0]} compact /></span>
            </span>
            <span className="catalog-gallery-title">{kit.name}</span>
            <span className="card-legend">{kit.stack} · {kit.runtime.includes('Docker')?'Team':'Intermediate'} · Includes tests</span>
            {best.includes(entry)&&<span className="catalog-gallery-matches">Recommended · {kit.workflow}</span>}
            <span className="sr-only" id={'summary-' + kit.id}>{kit.stack}. {kit.description}</span>
          </a>;
        }
        const { template, matches, preset } = entry;
        const score = starterQuality(template);
        return <div className="catalog-entry" key={template.id}>
          <button className="catalog-gallery-card" type="button" aria-pressed={template.id === selected}
            title={`Configure ${template.name}${score ? ' · Quality score ' + score.total + '/100' : ''}`}
            aria-label={template.name} aria-describedby={`summary-${template.id} score-${template.id}${matches.length || top.has(template.id) ? ' match-'+template.id : ''}`}
            onClick={() => {
              setRecent([preset.id,...recent.filter(k=>k!==preset.id)].slice(0,3));
              onSelect(preset.id);
            }} disabled={busy}>
            <span className="catalog-gallery-media" data-starter={template.id}>
              {template.presentation
                ? <span className="catalog-gallery-frame"><img src={siteHref(template.presentation.screenshot)} alt="" loading="lazy" decoding="async" /></span>
                : <span className="catalog-gallery-symbol"><i /><i /><i /></span>}
              <ThumbnailRating score={score} id={`score-${template.id}`} />
            </span>
            <span className="sr-only" id={`summary-${template.id}`}>Configure starter. {template.description}</span>
          </button>
          <a className="catalog-gallery-title" aria-label={'Details for ' + template.name} onClick={navigate}
            href={routeHref('starter',preset.id===template.defaultConfiguration?{id:template.id}:{id:template.id,preset:preset.id})}>
            {template.name}
          </a>
          <span className="card-legend">{stackLabel(template.stack)} · {template.stack.includes('postgres')?'Team':template.configurations.length>1?'Intermediate':'Beginner'} · {template.configurations.length>1?template.configurations.length+' tested presets':'Includes tests'}</span>
          {(matches.length > 0 || top.has(template.id)) && <span className="catalog-gallery-matches" id={'match-'+template.id}>
            {top.has(template.id) && 'Recommended'}{top.has(template.id) && matches.length > 0 && ' · '}
            {matches.length > 0 && `Matched on ${matches.join(', ')}`}</span>}
        </div>;
      })}
    </div></div>)}
    </div>
    {pageCount > 1 && <nav className="catalog-gallery-pages" aria-label="Catalog pages">
      <button type="button" className="secondary" aria-disabled={currentPage === 0} onClick={() => changePage(currentPage - 1)}>Previous</button>
      <span role="status">Page {currentPage + 1} of {pageCount}</span>
      <button type="button" className="secondary" aria-disabled={currentPage === pageCount - 1} onClick={() => changePage(currentPage + 1)}>Next</button>
    </nav>}
  </section>;
}
