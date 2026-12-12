import React, { useState } from 'react';
import { routeHref, siteHref } from './routes.mjs';

export const pageHeadings = {
  home: 'page-title', catalog: 'browse-heading', compare: 'compare-heading', build: 'configure-heading',
  open: 'open-project-heading', saved: 'saved-heading', docs: 'docs-title', community: 'community-title', demo: 'demo-heading',
};

const navigation = [['catalog', 'Catalog'], ['compare', 'Compare'], ['community', 'Community'], ['docs', 'Documentation']];
const tools = [['open', 'Open existing project'], ['saved', 'Saved projects']];

export function SiteHeader({ page, navigate }) {
  const [expanded, setExpanded] = useState(false);
  const follow = (event) => {
    navigate(event);
    if (event.defaultPrevented) setExpanded(false);
  };
  function links(items, className) {
    return items.map(([key, label]) => <a key={key} className={className} href={routeHref(key)}
      aria-current={page === key ? 'page' : undefined} onClick={follow}>{label}</a>);
  }
  return <header className="site-header" data-menu-open={expanded}>
    <a className="wordmark" href={routeHref('home')} onClick={follow}>
      <span className="brand-sign" aria-hidden="true" />Starter Kits
    </a>
    <button className="secondary site-menu-toggle" type="button" aria-expanded={expanded}
      aria-controls="site-navigation site-tools" onClick={() => setExpanded(!expanded)}>Menu</button>
    <nav id="site-navigation" aria-label="Main navigation">{links(navigation)}</nav>
    <div id="site-tools" className="site-actions">{links(tools, 'secondary')}</div>
  </header>;
}

export function DemoPage({ starter, navigate }) {
  return <section className="demo-page" aria-labelledby="demo-heading">
    <div className="section-heading">
      <h1 id="demo-heading" tabIndex={-1}>{starter ? `${starter.name} demo` : 'Demo unavailable'}</h1>
      <div className="action-row">
        <a href={routeHref('catalog')} onClick={navigate}>Browse starters</a>
        {starter && <a href={routeHref('build', { configuration: starter.defaultConfiguration })} onClick={navigate}>Use this starter</a>}
      </div>
    </div>
    {starter && <iframe title={`Interactive ${starter.name} demo`} src={siteHref(`${starter.id}-demo.html?embed=1`)} />}
  </section>;
}
