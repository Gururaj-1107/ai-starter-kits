import React, {useId, useState} from 'react';
import {ThumbnailRating} from './quality-score';
import './catalog-gallery.css';

export default function CommunityCard({title, image, href, download, navigate, score, meta, children, heading: Heading = 'h3'}) {
  const ratingId = useId();
  const [failedImage, setFailedImage] = useState(null);
  const preview = <span className="catalog-gallery-media">
        {image && failedImage !== image
          ? <span className="catalog-gallery-frame"><img src={image} alt="" loading="lazy" decoding="async"
              referrerPolicy="no-referrer" onError={() => setFailedImage(image)} /></span>
          : <span className="catalog-gallery-symbol" aria-hidden="true"><i/><i/><i/></span>}
        {score !== undefined && <ThumbnailRating id={ratingId} score={score}/>}
      </span>;
  if (download) return <article className="community-download-card">
    {preview}
    <div className="community-download-body">
      <Heading>{title}</Heading>
      <p className="community-meta">{meta}</p>
      {children}
    </div>
  </article>;
  return <article className="catalog-entry community-template">
    <a className="standalone-card" href={href} onClick={navigate} aria-label={title}>
      {preview}
      <Heading className="catalog-gallery-title">{title}</Heading>
    </a>
    {meta && <p className="community-meta">{meta}</p>}
    {children}
  </article>;
}
