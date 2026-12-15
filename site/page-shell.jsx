import React, { useState } from 'react';
import Appearance from './appearance.jsx';
import { routeHref } from './routes.mjs';

export const pageHeadings = {
  dashboard:'dashboard-title',trials:'trials-heading',starter:'starter-heading',home: 'page-title', plan: 'plan-heading', catalog: 'browse-heading', compare: 'compare-heading', build: 'configure-heading',
  open: 'open-project-heading', saved: 'saved-heading', login: 'login-heading', docs: 'docs-title', community: 'community-title', demo: 'demo-heading',
};

const navigation = [['catalog', 'Catalog'], ['plan', 'Start a project'], ['community', 'Community'], ['docs', 'Documentation']];
const tools = [['open', 'Continue project'], ['saved', 'My workspace']];

import {useIdentity,logout} from './session';
export function SiteHeader({ page, navigate }) {
  const {user}=useIdentity();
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
    <nav id="site-navigation" aria-label="Main navigation">{links(navigation)}</nav>
    <div className="site-account-actions">
      <div id="site-tools" className="site-actions"><Appearance/>{links(user?[tools[0],['dashboard','Dashboard']]:tools, 'secondary')}</div>
      {user?<details className="account-menu" onKeyDown={e=>{
        if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary').focus()}
      }} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}>
        <summary aria-label="Profile">{user.name?.slice(0,1)||'Me'}</summary>
        <div onClick={e=>e.currentTarget.parentElement.open=false}><strong>{user.name}</strong>
        {links([['dashboard','Dashboard'],['saved','Saved projects']])}<a href={routeHref('dashboard',null,'#favorites')} onClick={follow}>Favorites</a>{links([['login','Account settings']])}
        <a href={routeHref('community',{mine:'1'})} onClick={follow}>My contributions</a>
        <button className="secondary" onClick={()=>logout().catch(()=>alert('Sign out failed. Please retry.'))}>Sign out</button></div>
      </details>:<a className="primary site-login"  href={routeHref('login')} aria-current={page === 'login' ? 'page' : undefined} onClick={follow}>Log in</a>}
      <button className="secondary site-menu-toggle" type="button" aria-expanded={expanded}
        aria-controls="site-navigation site-tools" onClick={() => setExpanded(!expanded)}>Menu</button>
    </div>
  </header>;
}
