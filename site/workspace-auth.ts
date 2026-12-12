import { routeHref } from './routes.mjs';

export async function workspaceRequest<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method, credentials: 'same-origin',
    ...(data !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  });
  const result = await response.json().catch(() => { throw new Error('The workspace is unavailable.'); });
  if (!response.ok) throw new Error(result?.error ?? 'The workspace is unavailable.');
  return result;
}

export async function workspaceMode() {
  const status = await workspaceRequest<{ savedProjects?: boolean }>('v1/status');
  if (!status?.savedProjects) return 'unavailable';
  const session = await workspaceRequest<{ user?: unknown } | null>('auth/get-session');
  return session?.user ? 'ready' : 'anonymous';
}

export async function signInWithGitHub() {
  const result = await workspaceRequest<{ url?: string }>('auth/sign-in/social', 'POST', {
    provider: 'github', callbackURL: routeHref('saved'),
  });
  const destination = new URL(result?.url ?? '', location.origin);
  if (destination.origin !== 'https://github.com') throw new Error('The sign-in URL is invalid.');
  location.assign(destination.href);
}
