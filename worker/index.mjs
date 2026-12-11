import { betterAuth } from 'better-auth';
import catalog from '../catalog/catalog.json';
import { handleProjects, json } from './projects.mjs';
import { cleanCommunity, communityPublic, handleCommunity } from './community.mjs';

const supported = new Set(catalog.templates.flatMap((starter) => starter.configurations.map(({ id }) => id)));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const community = url.pathname.startsWith('/api/v1/community/');
    const communityPath = url.pathname.slice('/api/v1/community'.length);
    const configured = Boolean(env.DB && env.BETTER_AUTH_SECRET?.length >= 32 && env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
      && env.BETTER_AUTH_URL === url.origin);
    if (url.pathname === '/api/v1/status') return json({ savedProjects: configured });
    try {
      if (community && (communityPublic(request, communityPath) || !configured)) {
        return await handleCommunity(request, env, null);
      }
      if (!configured) return json({ error: 'Saved projects are unavailable.' }, 503);
      const auth = betterAuth({
        database: env.DB, baseURL: env.BETTER_AUTH_URL, secret: env.BETTER_AUTH_SECRET,
        trustedOrigins: [env.BETTER_AUTH_URL],
        socialProviders: { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } },
      });
      if (url.pathname.startsWith('/api/auth/')) {
        const response = await auth.handler(request);
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'private, no-store');
        return new Response(response.body, { status: response.status, headers });
      }
      const session = await auth.api.getSession({ headers: request.headers });
      if (community) return await handleCommunity(request, env, session?.user);
      return await handleProjects(request, env.DB, session?.user.id, supported);
    } catch {
      console.error(JSON.stringify({ event: community ? 'community_request_failed' : 'saved_projects_request_failed', method: request.method }));
      return json({ error: community ? 'Community templates are temporarily unavailable.' : 'Saved projects are temporarily unavailable.' }, 503);
    }
  },
  async scheduled(_event, env) { await cleanCommunity(env); },
};
