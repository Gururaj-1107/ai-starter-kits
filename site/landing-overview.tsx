import React, { useEffect, useRef, useState } from 'react';
import { siteHref } from './routes.mjs';

const slides = [
  {
    label: 'Browse',
    image: 'browse-grocery.webp',
    alt: 'Commerce starters with Grocery Management System selected',
    detail: 'Choose Grocery Management System from the catalog.',
    icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  },
  {
    label: 'Try live',
    image: 'try-grocery.webp',
    alt: 'Cedar & Stem grocery storefront with cashier and manager demo controls',
    detail: 'Try a checkout as a cashier, then switch to the manager view.',
    icon: 'M4 3l6.5 17 2.6-6.8L20 10zM14 14l6 6',
  },
  {
    label: 'Download',
    image: 'download-grocery.webp',
    alt: 'Grocery project setup commands and ZIP file preview',
    detail: 'Get the source code, database setup and run instructions in one ZIP.',
    icon: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  },
];
const slideDurationMs = 4300;
const gestureGapMs = 160;
const wheelRepeatMs = 700;
const reducedMotion = '(prefers-reduced-motion: reduce)';

export function LandingOverview() {
  const sectionRef = useRef<HTMLElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const gesture = useRef({ time: -Infinity, distance: 0, lockedUntil: 0 });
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
    const section = sectionRef.current;
    if (!section || !inView) return;

    // One wheel gesture can send many small events, including momentum after release.
    function onWheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented ||
          !event.cancelable || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

      const input = gesture.current;
      const direction = Math.sign(event.deltaY);
      if (event.timeStamp - input.time > gestureGapMs || Math.sign(input.distance) !== direction) {
        input.distance = 0;
        input.lockedUntil = 0;
      }
      input.time = event.timeStamp;
      if (input.time < input.lockedUntil) {
        event.preventDefault();
        return;
      }
      const next = active + direction;
      // Let a new gesture scroll the page past either end of the walkthrough.
      if (next < 0 || next >= slides.length) return;
      event.preventDefault();
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight : 1;
      input.distance += event.deltaY * unit;
      if (Math.abs(input.distance) < 16) return;
      input.distance = direction;
      input.lockedUntil = input.time + wheelRepeatMs;
      setActive(next);
    }

    section.addEventListener('wheel', onWheel, { passive: false });
    return () => section.removeEventListener('wheel', onWheel);
  }, [active, inView]);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => setActive((active + 1) % slides.length), slideDurationMs);
    return () => window.clearTimeout(timer);
  }, [rotating, active]);

  return <section className="landing-overview" ref={sectionRef} aria-labelledby="overview-heading">
    <div className="walkthrough" role="group" aria-label="Starter Kits walkthrough" aria-roledescription="slideshow">
      <div className="landing-overview-copy">
        <h2 id="overview-heading" tabIndex={-1}>From demo <br />to download</h2>
        <p>Take the Grocery app for a spin, then run it on your own machine.</p>
        <div className="walkthrough-steps" role="group" aria-label="Walkthrough steps">
          {slides.map(({ label, icon }, index) => <button key={label} type="button" aria-pressed={index === active}
            aria-controls="walkthrough-screen" onClick={() => setActive(index)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={icon} /></svg>
            {label}
            <svg className="walkthrough-arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M4 12h16m-6-6 6 6-6 6" />
            </svg>
          </button>)}
        </div>
        <span className="walkthrough-hint" aria-hidden="true">
          <svg viewBox="0 0 18 24" width="15" height="20">
            <rect x="2" y="1" width="14" height="22" rx="7" /><path d="M9 6v4" />
          </svg>
          Scroll to change steps
        </span>
      </div>
      <div className="walkthrough-preview">
        <div className="walkthrough-screen" ref={screenRef} id="walkthrough-screen">
          {slides.map(({ label, image, alt }, index) => <img key={label} src={siteHref(`showcase/${image}`)}
            alt={alt} loading="lazy" decoding="async" aria-hidden={index !== active}
            data-position={index === active ? 'current' : index < active ? 'above' : 'below'} />)}
        </div>
        {rotating && <div className="walkthrough-progress" aria-hidden="true" key={active}
          style={{ animationDuration: `${slideDurationMs}ms` }} />}
        <div className="walkthrough-caption" aria-live={rotating ? 'off' : 'polite'}>
          {slides.map(({ label, detail }, index) => <p key={label} aria-hidden={index !== active}
            data-active={index === active}>{detail}</p>)}
          <span aria-hidden="true">0{active + 1} / 0{slides.length}</span>
        </div>
      </div>
    </div>
  </section>;
}
