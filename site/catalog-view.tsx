import React, { useState } from 'react';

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

  return <section aria-labelledby="browse-heading" className="browse">
    <div className="section-heading"><h2 id="browse-heading" tabIndex={-1}>Browse starters</h2>
      <span className="catalog-size">{entries.length} {entries.length === 1 ? 'starter' : 'starters'}</span></div>
    <div className="catalog-controls">
      <label className="search"><span className="sr-only">Search starters</span>
        <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search names and workflows" />
      </label>
      <div className="facets">{facets.map(({ key, label }) => <label key={key}>{label}
        <select aria-label={`Filter by ${label.toLowerCase()}`} value={filters[key]} onChange={(event) => { setFilters({ ...filters, [key]: event.target.value }); setPage(0); }}>
          <option value="">Any {label.toLowerCase()}</option>
          {[...new Set(annotated.flatMap(({ metadata }) => metadata[key]))].sort((a, b) => a.localeCompare(b))
            .map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>)}</div>
      {filtered && <div className="filter-status"><span role="status">{results.length} of {entries.length} starters</span>
        <button type="button" className="text-button" onClick={() => { setSearch(''); setFilters(empty); setPage(0); }}>Clear filters</button></div>}
    </div>
    {hasBrief && !recommended && <p className="catalog-feedback" role="status">No strong match. Select any starter to see what it includes.</p>}
    {results.length === 0 && <p className="catalog-feedback" role="status">No starters match this search.</p>}
    <div className="cards">
      {shown.map(({ template, matches, metadata }) => <button key={template.id} className="card" type="button"
        aria-pressed={template.id === selected} onClick={() => onSelect(catalogConfiguration(template, filters.deployment))} disabled={busy}>
        <span className="card-media" aria-hidden="true">{template.presentation
          ? <img className="card-preview" src={`./${template.presentation.screenshot}`} alt="" loading="lazy" />
          : <span className="card-source"><code>{template.defaultConfiguration}.zip</code></span>}</span>
        <span className="card-content">
          <span className="card-title">{template.name}</span>
          <span className="card-description">{template.description}</span>
          <span className="card-meta"><span>{metadata.workflow[0]}</span><span>{metadata.deployment.join(' / ')}</span></span>
          {matches.length > 0 && <span className="matches">{template.id === recommended ? 'Recommended · ' : ''}Matched on {matches.join(', ')}</span>}
        </span>
      </button>)}
    </div>
    {pageCount > 1 && <nav className="pagination" aria-label="Catalog pages">
      <button type="button" className="secondary" aria-disabled={page === 0} onClick={() => { if (page > 0) setPage(page - 1); }}>Previous</button>
      <span role="status">Page {page + 1} of {pageCount}</span>
      <button type="button" className="secondary" aria-disabled={page === pageCount - 1} onClick={() => { if (page < pageCount - 1) setPage(page + 1); }}>Next</button>
    </nav>}
  </section>;
}
