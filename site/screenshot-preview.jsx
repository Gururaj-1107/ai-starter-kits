import React, { useRef } from 'react';
import { siteHref } from './routes.mjs';
import './catalog-gallery.css';

export function ScreenshotPreview({ template: { id, name, presentation } }) {
  const dialog = useRef(null);
  const image = siteHref(presentation.screenshot);
  return <>
    <button type="button" className="catalog-gallery-media" data-starter={id} aria-haspopup="dialog" aria-label={`Open full screenshot of ${name}`}
      onClick={() => dialog.current.showModal()}>
      <img src={image} alt={presentation.alt} />
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />
      </svg>
    </button>
    <dialog ref={dialog} className="screenshot-dialog" aria-label={`Screenshot of ${name}`}>
      <form method="dialog"><button type="submit" className="secondary">Close screenshot</button></form>
      <img src={image} alt={presentation.alt} loading="lazy" />
      <p>{presentation.demo}</p>
    </dialog>
  </>;
}
