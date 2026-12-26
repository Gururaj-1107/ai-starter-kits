import { betterAuth } from 'better-auth';
import catalog from '../catalog/catalog.json';
import { handleProjects, json } from './projects.mjs';
import { cleanCommunity, communityPublic, handleCommunity } from './community.mjs';

import {discussion} from './discussion.mjs';
import {showcase} from './showcase.mjs';
import {repositories} from './repositories.mjs';
import {library} from './library.mjs';
const ids=new Set(catalog.templates.map(t=>t.id));
const supported = new Set(catalog.templates.flatMap((starter) => starter.configurations.map(({ id }) => id)));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const community = url.pathname.startsWith('/api/v1/community/');
    const communityPath = url.pathname.slice('/api/v1/community'.length);
    const sessionConfigured = Boolean(env.DB && env.BETTER_AUTH_SECRET?.length >= 32 && env.BETTER_AUTH_URL === url.origin);
    const demoSignIn = sessionConfigured && env.COMMUNITY_LOCAL_PREVIEW === 'true'
      && url.protocol === 'http:' && url.hostname === '127.0.0.1';
    const githubSignIn = Boolean(sessionConfigured && !demoSignIn && env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
    const googleSignIn = Boolean(sessionConfigured && !demoSignIn && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
    const providers = {
      ...(googleSignIn && {google:{clientId:env.GOOGLE_CLIENT_ID,clientSecret:env.GOOGLE_CLIENT_SECRET}}),
      ...(githubSignIn && {github:{clientId:env.GITHUB_CLIENT_ID,clientSecret:env.GITHUB_CLIENT_SECRET}})
    };
    const available = Object.keys(providers).length > 0 || demoSignIn;
    const signIn = { githubSignIn, demoSignIn, ...(googleSignIn && {googleSignIn}) };
    if (url.pathname === '/api/v1/status') return json({ savedProjects: available, providers:Object.keys(providers), demo:demoSignIn });
    try {
      const talk=url.pathname==='/api/v1/discussions';
      if(talk&&(env.DISCUSSIONS_ENABLED!=='true'||!env.DB))return json({error:'Discussions unavailable'},404);
      if(talk&&!available)return await discussion(request,env,null,false,ids);
      const posts=community && communityPath==='/posts';
      if(posts && (env.SHOWCASE_ENABLED!=='true'||!env.DB))return json({error:'Project feed unavailable.'},404);
      if(posts && !available)return await showcase(request,env,null,false);
      const review=env.REPOSITORIES_ENABLED==='true'&&communityPath==='/repositories'&&community;
      if(env.REPOSITORIES_ENABLED==='true'&&community&&!posts&&!review&&env.COMMUNITY_ENABLED!=='true')return json({enabled:false},communityPath==='/status'?200:404);
      if (!review && community && (communityPublic(request, communityPath) || !available)) {
        return await handleCommunity(request, env, null, signIn);
      }
      const authRoute = url.pathname.startsWith('/api/auth/');
      if (!available || (demoSignIn && authRoute && !['get-session','sign-out','list-sessions','list-accounts','revoke-other-sessions'].includes(url.pathname.slice('/api/auth/'.length)))) {
        return json({ error: authRoute ? 'Sign-in is unavailable here.' : 'Saved projects are unavailable.' }, 503);
      }
      const auth = betterAuth({
        database: env.DB, baseURL: env.BETTER_AUTH_URL, secret: env.BETTER_AUTH_SECRET,
        trustedOrigins: [env.BETTER_AUTH_URL],
        socialProviders:providers,
        account:{accountLinking:{enabled:true,disableImplicitLinking:true,allowDifferentEmails:false,allowUnlinkingAll:false}},
        user:{deleteUser:{enabled:!demoSignIn}},
      });
      if (authRoute) {
        if(url.pathname==='/api/auth/link-social'){
          const current=await auth.api.getSession({headers:request.headers});
          if(!current?.user.emailVerified)return json({error:'Sign in with a verified email before connecting another account.'},403);
        }
        const response = await auth.handler(request);
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'private, no-store');
        return new Response(response.body, { status: response.status, headers });
      }
      const session = await auth.api.getSession({ headers: request.headers });
      if(talk)return await discussion(request,env,session?.user,demoSignIn,ids);
      if(posts)return await showcase(request,env,session?.user,demoSignIn);
      const publishing = community && (
        (review && url.searchParams.get('view') === 'submit') ||
        /^\/submissions(?:\/[^/]+\/(?:submit|revise|archive|[123]))?$/.test(communityPath)
      ) && request.method !== 'GET';
      if (session && !demoSignIn && (publishing || (community && communityPath === '/session'))) {
        const linked = await env.DB.prepare("SELECT 1 FROM account WHERE userId=? AND providerId='github' LIMIT 1")
          .bind(session.user.id).first();
        const canPublish = Boolean(linked && session.user.emailVerified);
        if (publishing && !canPublish) {
          return json({error:'Connect GitHub with a verified matching email in Account settings before submitting.'},403);
        }
        signIn.canPublish = canPublish;
      }
      if (review) return await repositories(request,env,session?.user);
      const kind=/^\/api\/v1\/(favorites|collections|me)$/.exec(url.pathname)?.[1];
      if(kind)return await library(request,env.DB,session?.user,kind,ids);
      if (community) return await handleCommunity(request, env, session?.user, signIn);
      return await handleProjects(request, env.DB, session?.user.id, supported);
    } catch {
      console.error(JSON.stringify({ event: community ? 'community_request_failed' : 'saved_projects_request_failed', method: request.method }));
      return json({ error: community ? 'Community templates are temporarily unavailable.' : 'Saved projects are temporarily unavailable.' }, 503);
    }
  },
  async scheduled(_event, env) { await cleanCommunity(env); },
};
