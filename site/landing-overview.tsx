import React, { useEffect, useRef, useState } from 'react';
import { siteHref } from './routes.mjs';

const slides = [
  {
    label: 'Browse',
    image: 'browse-grocery.webp',
    alt: 'Starter Kits catalog filtered to Grocery Management System',
    detail: 'Find Grocery Management System in the catalog.',
  },
  {
    label: 'Try live',
    image: 'try-grocery.webp',
    alt: 'Cedar & Stem grocery storefront with cashier and manager demo controls',
    detail: 'Shop the live storefront and switch between cashier and manager.',
  },
  {
    label: 'Download',
    image: 'download-grocery.webp',
    alt: 'Grocery project setup commands and ZIP file preview',
    detail: 'Download the source, database setup, and run instructions in one ZIP.',
  },
];
const slideDurationMs = 4300;
const reducedMotion = '(prefers-reduced-motion: reduce)';

export function LandingOverview() {
  const screenRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => window.matchMedia(reducedMotion).matches);
  const rotating = inView && !prefersReducedMotion;

  useEffect(() => {
    const screen = screenRef.current;
    if (!screen) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= 0.5), { threshold: 0.5 });
    observer.observe(screen);
    const motion = window.matchMedia(reducedMotion);
    const respectReducedMotion = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    motion.addEventListener('change', respectReducedMotion);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', respectReducedMotion);
    };
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => setActive((active + 1) % slides.length), slideDurationMs);
    return () => window.clearTimeout(timer);
  }, [rotating, active]);

  return <section className="landing-overview" aria-labelledby="overview-heading">
    <div className="walkthrough" role="group" aria-label="Starter Kits walkthrough" aria-roledescription="slideshow">
      <div className="landing-overview-copy">
        <h2 id="overview-heading" tabIndex={-1}>From demo to download</h2>
        <p>Follow the Grocery starter from the catalog to a project you can run.</p>
        <div className="walkthrough-steps" role="group" aria-label="Walkthrough steps">
          {slides.map(({ label }, index) => <button key={label} type="button" aria-pressed={index === active}
            aria-controls="walkthrough-screen" onClick={() => setActive(index)}>{label}</button>)}
        </div>
      </div>
      <div className="walkthrough-preview">
        <div className="walkthrough-screen" ref={screenRef} id="walkthrough-screen">
          {slides.map(({ label, image, alt }, index) => <img key={label} src={siteHref(`showcase/${image}`)}
            alt={alt} loading="lazy" decoding="async" aria-hidden={index !== active} data-active={index === active} />)}
        </div>
        <div className="walkthrough-caption" aria-live={rotating ? 'off' : 'polite'}>
          {slides.map(({ label, detail }, index) => <p key={label} aria-hidden={index !== active}
            data-active={index === active}>{detail}</p>)}
        </div>
      </div>
    </div>
  </section>;
}
