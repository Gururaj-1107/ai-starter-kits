import React, { useRef, useState } from 'react';
import { siteHref } from './routes.mjs';
import './catalog-gallery.css';

export function ScreenshotPreview({ template: { id, name, presentation } }) {
  const dialog = useRef(null);
  const [zoomed, setZoomed] = useState(false);
  const image = siteHref(presentation.screenshot);
  return <>
    <button type="button" className="catalog-gallery-media" data-starter={id} aria-haspopup="dialog" aria-label={`Open full screenshot of ${name}`}
      onClick={() => dialog.current.showModal()}>
      <img src={image} alt={presentation.alt} onLoad={({ currentTarget: img }) => {
        dialog.current.style.setProperty('--image-ratio', String(img.naturalWidth / img.naturalHeight));
      }} />
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />
      </svg>
    </button>
    <dialog ref={dialog} className="screenshot-dialog" aria-label={`Screenshot of ${name}`}
      onClose={() => setZoomed(false)}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="screenshot-toolbar">
        <strong>{name}</strong>
        <button type="button" aria-label={zoomed ? 'Fit screenshot' : 'Zoom in'} title={zoomed ? 'Fit screenshot' : 'Zoom in'}
          onClick={() => setZoomed(!zoomed)}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6M7 10h6" />{!zoomed && <path d="M10 7v6" />}
          </svg>
        </button>
        <button type="button" autoFocus aria-label="Close screenshot" title="Close screenshot"
          onClick={() => dialog.current.close()}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <div className="screenshot-canvas" data-zoomed={zoomed} tabIndex={zoomed ? 0 : -1}>
        <img src={image} alt={presentation.alt} />
      </div>
      {presentation.demo && <p>{presentation.demo}</p>}
    </dialog>
  </>;
}
