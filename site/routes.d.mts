export type Page = 'home' | 'dashboard' | 'starter' | 'trials' | 'plan' | 'catalog' | 'compare' | 'build' | 'open' | 'saved' | 'login' | 'docs' | 'community' | 'demo';
export const pages: Exclude<Page, 'home'>[];
export function siteHref(path: string): string;
export function routeHref(page: Page, params?: Record<string, string> | URLSearchParams | null, hash?: string): string;
export function readRoute(href: string): { page: Page; url: URL };
