import React, { useRef, useState } from 'react';
import './catalog-gallery.css';

type Starter = {
  id: string;
  name: string;
  description: string;
  stack: string;
  capabilities: string[];
  keywords: string[];
  defaultConfiguration: string;
  configurations: { id: string; modules: { deployment: string } }[];
  presentation?: { screenshot: string };
};
type Recommendation = { template: Starter; matches: string[]; score: number };

const taxonomy: Record<string, [domain: string, workflow: string]> = {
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
  { key: 'domain', label: 'Domain' },
  { key: 'workflow', label: 'Workflow' },
  { key: 'stack', label: 'Stack' },
  { key: 'deployment', label: 'Deployment' },
] as const;
type Facet = typeof facets[number]['key'];
const empty: Record<Facet, string> = { domain: '', workflow: '', stack: '', deployment: '' };
const normalize = (value: string) => value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const pageSize = 8;

function catalogConfiguration(starter: Starter, deployment: string) {
  const fallback = starter.defaultConfiguration;
  if (!deployment) return fallback;
  const options = starter.configurations.filter(({ modules }) => deploymentLabel(modules.deployment) === deployment);
  return options.find(({ id }) => id === fallback)?.id ?? options[0]?.id ?? fallback;
}

export function CatalogView({ entries, recommended, selected, hasBrief, busy, onSelect }: {
  entries: Recommendation[];
  recommended: string | null;
  selected: string;
  hasBrief: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(empty);
  const [page, setPage] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const query = normalize(search);
  const annotated = entries.map((entry) => {
    const { template } = entry;
    const [domain, workflow] = taxonomy[template.id] ?? ['Other', readable(template.capabilities[0] ?? template.id)];
    return { ...entry, metadata: { domain: [domain], workflow: [workflow], stack: [stackLabel(template.stack)],
      deployment: [...new Set(template.configurations.map(({ modules }) => deploymentLabel(modules.deployment)))] } };
  });
  const results = annotated.filter(({ template, metadata }) => {
    const words = normalize([template.name, template.description, ...template.keywords, ...Object.values(metadata).flat()].join(' ')).join(' ');
    return query.every((term) => words.includes(term))
      && facets.every(({ key }) => !filters[key] || metadata[key].includes(filters[key]));
  });
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const shown = results.slice(page * pageSize, (page + 1) * pageSize);
  const filtered = Boolean(search.trim()) || Object.values(filters).some(Boolean);

  function changePage(nextPage: number) {
    if (nextPage < 0 || nextPage >= pageCount) return;
    setPage(nextPage);
    heading.current?.focus();
  }

  return <section aria-labelledby="browse-heading" className="browse catalog-gallery">
    <div className="catalog-gallery-heading"><h2 id="browse-heading" ref={heading} tabIndex={-1}>Browse starters</h2>
      <span className="catalog-size">{entries.length} {entries.length === 1 ? 'starter' : 'starters'}</span></div>
    <div className="catalog-gallery-tools">
      <label className="catalog-gallery-search"><span className="sr-only">Search starters</span><span className="catalog-search-icon" aria-hidden="true" />
        <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search names and workflows" />
      </label>
      <div className="catalog-gallery-facets">{facets.map(({ key, label }) => <div className="catalog-facet" key={key}>
        <select aria-label={`Filter by ${label.toLowerCase()}`} data-active={Boolean(filters[key])} value={filters[key]}
          onChange={(event) => { setFilters({ ...filters, [key]: event.target.value }); setPage(0); }}>
          <option value="">Any {label.toLowerCase()}</option>
          {[...new Set(annotated.flatMap(({ metadata }) => metadata[key]))].sort((a, b) => a.localeCompare(b))
            .map((value) => <option key={value}>{value}</option>)}
        </select>
      </div>)}</div>
      {filtered && <div className="catalog-gallery-status"><span role="status">{results.length} of {entries.length} starters</span>
        <button type="button" className="text-button" onClick={() => { setSearch(''); setFilters(empty); setPage(0); }}>Clear filters</button></div>}
    </div>
    {hasBrief && !recommended && <p className="catalog-gallery-feedback" role="status">No strong match. Select any starter to see what it includes.</p>}
    {results.length === 0 && <p className="catalog-gallery-feedback" role="status">No starters match this search.</p>}
    <div className="catalog-gallery-grid">
      {shown.map(({ template, matches, metadata }) => <button key={template.id} className="catalog-gallery-card" type="button"
        aria-pressed={template.id === selected} aria-labelledby={`title-${template.id}`}
        aria-describedby={`summary-${template.id} details-${template.id}${matches.length ? ` match-${template.id}` : ''}`}
        onClick={() => onSelect(catalogConfiguration(template, filters.deployment))} disabled={busy}>
        <span className="catalog-gallery-media" data-starter={template.id} aria-hidden="true">{template.presentation
          ? <span className="catalog-gallery-frame"><img src={`./${template.presentation.screenshot}`} alt="" loading="lazy" decoding="async" /></span>
          : <span className="catalog-gallery-symbol"><i /><i /><i /></span>}</span>
        <span className="catalog-gallery-content">
          <span className="catalog-gallery-title" id={`title-${template.id}`}>{template.name}</span>
          <span className="catalog-gallery-arrow" aria-hidden="true">→</span>
          <span className="catalog-gallery-description" id={`summary-${template.id}`}>{template.description}</span>
          <span className="catalog-gallery-meta" id={`details-${template.id}`}><span>{metadata.workflow[0]}</span><span>{metadata.deployment.join(' / ')}</span></span>
          {matches.length > 0 && <span className="catalog-gallery-matches" id={`match-${template.id}`}>{template.id === recommended ? 'Recommended · ' : ''}Matched on {matches.join(', ')}</span>}
        </span>
      </button>)}
    </div>
    {pageCount > 1 && <nav className="catalog-gallery-pages" aria-label="Catalog pages">
      <button type="button" className="secondary" aria-disabled={page === 0} onClick={() => changePage(page - 1)}>Previous</button>
      <span role="status">Page {page + 1} of {pageCount}</span>
      <button type="button" className="secondary" aria-disabled={page === pageCount - 1} onClick={() => changePage(page + 1)}>Next</button>
    </nav>}
  </section>;
}
