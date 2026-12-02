import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

/**
 * Accessible fullscreen image & gallery lightbox used across the Portfolio Builder,
 * published portfolios, and published blog posts.
 */
export function ImageLightbox({ images = [], initialIndex = 0, open = false, onClose }) {
  const normalized = (images || [])
    .map((item) =>
      typeof item === 'string'
        ? { url: item, alt: '', caption: '' }
        : { url: item?.url || '', alt: item?.alt || '', caption: item?.caption || '' }
    )
    .filter((item) => item.url);

  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    setIndex(Math.min(Math.max(0, initialIndex), Math.max(0, normalized.length - 1)));
  }, [initialIndex, open, normalized.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'ArrowRight' && normalized.length > 1) {
        setIndex((curr) => (curr + 1) % normalized.length);
      }
      if (e.key === 'ArrowLeft' && normalized.length > 1) {
        setIndex((curr) => (curr - 1 + normalized.length) % normalized.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, normalized.length, onClose]);

  if (!open || normalized.length === 0 || typeof document === 'undefined') return null;

  const current = normalized[index] || normalized[0];

  return createPortal(
    <div
      className="portiai-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Image gallery viewer"
      onClick={onClose}
    >
      <div className="portiai-lightbox-bar" onClick={(e) => e.stopPropagation()}>
        <span className="portiai-lightbox-count">
          {index + 1} / {normalized.length}
        </span>
        <button
          type="button"
          className="portiai-lightbox-close"
          onClick={onClose}
          aria-label="Close image viewer"
        >
          <X size={20} />
        </button>
      </div>

      <div className="portiai-lightbox-stage" onClick={(e) => e.stopPropagation()}>
        {normalized.length > 1 && (
          <button
            type="button"
            className="portiai-lightbox-nav prev"
            onClick={() => setIndex((curr) => (curr - 1 + normalized.length) % normalized.length)}
            aria-label="Previous image"
          >
            <ChevronLeft size={24} />
          </button>
        )}

        <figure className="portiai-lightbox-figure">
          <img
            src={current.url}
            alt={current.alt || current.caption || `Gallery image ${index + 1}`}
            className="portiai-lightbox-img"
          />
          {(current.caption || current.alt) && (
            <figcaption className="portiai-lightbox-caption">
              {current.caption || current.alt}
            </figcaption>
          )}
        </figure>

        {normalized.length > 1 && (
          <button
            type="button"
            className="portiai-lightbox-nav next"
            onClick={() => setIndex((curr) => (curr + 1) % normalized.length)}
            aria-label="Next image"
          >
            <ChevronRight size={24} />
          </button>
        )}
      </div>

      {normalized.length > 1 && (
        <div className="portiai-lightbox-thumbs" onClick={(e) => e.stopPropagation()}>
          {normalized.map((item, idx) => (
            <button
              key={`${item.url}-${idx}`}
              type="button"
              className={`portiai-lightbox-thumb ${idx === index ? 'active' : ''}`}
              onClick={() => setIndex(idx)}
              aria-label={`View image ${idx + 1}`}
            >
              <img src={item.url} alt={item.alt || `Thumbnail ${idx + 1}`} loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body
  );
}
