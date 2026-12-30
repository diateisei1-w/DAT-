import React, { useState } from 'react';
import { COVER_TEMPLATES } from '../../config/validationConstants';

interface BookCoverProps {
  title: string;
  authorName?: string;
  coverUrl?: string;
  coverTone: string;
  aspect?: 'portrait' | 'compact';
  hoverZoom?: boolean;
  className?: string;
}

export function BookCover({
  title,
  authorName,
  coverUrl,
  coverTone,
  aspect = 'portrait',
  hoverZoom = true,
  className = '',
}: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const templateMatch = COVER_TEMPLATES.find((t) => t.url === coverUrl);
  const cropScale = templateMatch?.cropScale ?? 1;
  const showImage = Boolean(coverUrl && !imgFailed);

  return (
    <div
      className={`vellum-cover-sheen relative overflow-hidden vellum-radius-sm select-none ${
        aspect === 'portrait' ? 'aspect-[2/3]' : 'aspect-[3/4]'
      } ${className}`}
      style={{
        background: `linear-gradient(155deg, ${coverTone} 0%, #15171c 100%)`,
      }}
    >
      {showImage ? (
        <div
          className={`h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            hoverZoom ? 'group-hover:scale-[1.05]' : ''
          }`}
        >
          <img
            src={coverUrl}
            alt={`${title} book cover`}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
            style={cropScale > 1 ? { transform: `scale(${cropScale})` } : undefined}
          />
        </div>
      ) : (
        <div className="flex h-full w-full flex-col justify-between p-4 text-white/95">
          <div className="h-px w-8 bg-white/35" />
          <div className="space-y-1.5">
            <h4 className="font-display-serif line-clamp-4 text-base font-medium leading-tight tracking-tight text-white">
              {title}
            </h4>
            {authorName && (
              <p className="truncate text-[11px] tracking-wide text-white/70">{authorName}</p>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-white/15 pt-2">
            <span className="text-[10px] tracking-[0.2em] text-white/55">VELLUM</span>
          </div>
        </div>
      )}
      {showImage && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent"
        />
      )}
      {showImage && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3">
          <p className="font-display-serif line-clamp-2 text-xs font-medium leading-snug text-white drop-shadow-sm">
            {title}
          </p>
        </div>
      )}
    </div>
  );
}
