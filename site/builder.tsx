import React, { useEffect, useRef, useState } from 'react';
import { routeHref, siteHref } from './routes.mjs';
import './landing.css';

export type DraftTask = { text: string; area?: string; checks: string[]; review?: boolean };
export type ProjectDraft = { schemaVersion: 1; configuration: string; brief: string; tasks: DraftTask[] };

type FeaturedStarter = { id: string; name: string; defaultConfiguration: string; presentation: { screenshot: string; alt?: string } };
const previewNames: Record<string, string> = { grocery: 'Grocery', retail: 'Retail', employees: 'People', chat: 'Team chat' };

export function Landing({ featured, onSelectFeatured, navigate }: {
  featured: FeaturedStarter[]; onSelectFeatured: (configurationId: string) => void; navigate: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  const [previewId, setPreviewId] = useState<string>();
  const active = featured?.find(({ id }) => id === previewId) ?? featured?.[0];
  return <div className="landing-hero">
    <div className="landing-copy">
      <h1 id="page-title" tabIndex={-1}>Big ideas.<br /><span>Working code.</span></h1>
      <p>Starter Kits gives you complete, runnable projects. Try a live demo, then download the frontend, backend, database setup, and instructions to run it yourself.</p>
      <div className="landing-actions">
        <a href={routeHref('login')} className="primary landing-cta" onClick={navigate}>Get started <span aria-hidden="true">→</span></a>
        <a href={routeHref('catalog')} className="landing-catalog-link" onClick={navigate}>Browse starters</a>
      </div>
      <a className="landing-overview-link" href={routeHref('home', null, '#overview-heading')} onClick={navigate}>
        Watch the walkthrough <span aria-hidden="true">↓</span>
      </a>
    </div>
    {featured && active && <figure className="landing-showcase">
      <div className="landing-stage" data-starter={active.id}>
        <div className="landing-options" role="group" aria-label="Featured starter previews">
          {featured.map((starter) => <button key={starter.id} type="button" aria-pressed={active.id === starter.id}
            aria-controls="featured-preview" onClick={() => setPreviewId(starter.id)}>{previewNames[starter.id] ?? starter.name}</button>)}
        </div>
        <div className="landing-window" id="featured-preview">
          <img key={active.id} src={siteHref(active.presentation.screenshot)} alt={active.presentation.alt ?? `${active.name} interface`}
            fetchPriority={active.id === featured[0]?.id ? 'high' : 'auto'} />
        </div>
      </div>
      <figcaption>
        <strong aria-live="polite">{active.name}</strong>
        <div className="landing-preview-actions">
          <button className="text-button" type="button" onClick={() => onSelectFeatured(active.defaultConfiguration)}>Configure starter</button>
          <a href={routeHref('demo', { starter: active.id })} onClick={navigate}>Try live demo <span aria-hidden="true">→</span></a>
        </div>
      </figcaption>
    </figure>}
  </div>;
}

export function LandingOverview() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const visibleFraction = 0.5;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < visibleFraction) return;
      observer.disconnect();
      if (!motion.matches) void video.play().catch(() => {});
    }, { threshold: visibleFraction });
    const stopObserving = () => observer.disconnect();
    video.addEventListener('play', stopObserving, { once: true });
    observer.observe(video);
    return () => {
      stopObserving();
      video.removeEventListener('play', stopObserving);
      video.pause();
    };
  }, []);

  return <section className="landing-overview" aria-labelledby="overview-heading">
    <div className="landing-overview-copy">
      <h2 id="overview-heading" tabIndex={-1}>From demo<br />to download.</h2>
      <p id="overview-description">Follow the Grocery starter. Find it in the catalog, try the live storefront, and see the setup commands and files you get in the ZIP.</p>
    </div>
    <video ref={videoRef} controls muted playsInline preload="none" width="1280" height="720"
      aria-label="Starter Kits walkthrough" aria-describedby="overview-description"
      poster={siteHref('showcase/starter-kits-walkthrough.webp')}>
      <source src={siteHref('showcase/starter-kits-walkthrough.mp4')} type="video/mp4" />
    </video>
  </section>;
}

export function SetupPanel({ startup, environment }: { startup: string[]; environment: string[] }) {
  const [copied, setCopied] = React.useState(false);
  const commands = startup.join('\n');
  return <div className="run-commands">
    <p>Extract the ZIP. {environment.length ? 'Set the required environment variables using the README, then run' : 'Run'} these commands.</p>
    <pre>{commands}</pre>
    <button type="button" className="secondary" onClick={() => {
      void navigator.clipboard?.writeText(commands).then(() => setCopied(true)).catch(() => setCopied(false));
    }}>{copied ? 'Commands copied' : 'Copy setup commands'}</button>
    <p>Open <code>http://127.0.0.1:3000</code>.</p>
  </div>;
}
