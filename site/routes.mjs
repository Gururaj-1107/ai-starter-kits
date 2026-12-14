export const pages = ['dashboard','trials','starter','plan', 'catalog', 'compare', 'build', 'open', 'saved', 'login', 'docs', 'community', 'demo'];

const legacySections = {
  '#browse-heading': 'catalog', '#compare-heading': 'compare', '#configure-heading': 'build',
  '#configure-panel': 'build', '#customize-heading': 'build', '#checklist-heading': 'build', '#export-heading': 'build',
  '#open-project-heading': 'open', '#saved-heading': 'saved',
};

function siteBase(url) {
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.at(-1) === 'index.html') segments.pop();
  if (pages.includes(segments.at(-1)) || /-demo(?:\.html)?$/.test(segments.at(-1) ?? '')) segments.pop();
  return new URL(segments.length ? `/${segments.join('/')}/` : '/', url.origin);
}

export function siteHref(path) {
  return new URL(path, siteBase(new URL(location.href))).href;
}

export function routeHref(page, params, hash = '') {
  const url = new URL(siteHref(page === 'home' ? '' : `${page}/`));
  if (params) url.search = new URLSearchParams(params).toString();
  url.hash = hash;
  return url.href;
}

export function readRoute(href) {
  const url = new URL(href);
  const base = siteBase(url);
  const segment = url.pathname.slice(base.pathname.length).replace(/\/index\.html$|\/$/g, '');
  const view = url.searchParams.get('view');
  const page = pages.includes(segment) ? segment
    : pages.includes(view) ? view
    : legacySections[url.hash] ?? (url.searchParams.has('configuration') ? 'build'
      : url.searchParams.has('genre') || url.searchParams.has('audience') ? 'catalog' : 'home');
  url.pathname = page === 'home' ? base.pathname : `${base.pathname}${page}/`;
  url.searchParams.delete('view');
  if (page === 'build' && url.hash === '#checklist-heading') url.hash = '#export-heading';
  return { page, url };
}
