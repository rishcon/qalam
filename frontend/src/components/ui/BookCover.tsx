import React, { useState } from 'react';
import type { CoverStyle } from '../../types/qalam';

export const TYPOGRAPHIC_PALETTES: Record<
  'obsidian' | 'ivory' | 'slate' | 'forest' | 'terracotta',
  { bg: string; text: string; accent: string; label: string }
> = {
  obsidian: { bg: '#18181B', text: '#F4F4F5', accent: '#A1A1AA', label: 'Графит' },
  ivory: { bg: '#F4F1EA', text: '#1F1E1B', accent: '#7C7466', label: 'Слоновая кость' },
  slate: { bg: '#2B3A4A', text: '#F1F5F9', accent: '#94A3B8', label: 'Северный сланец' },
  forest: { bg: '#1F332B', text: '#ECFDF5', accent: '#86EFAC', label: 'Тёмный кедр' },
  terracotta: { bg: '#4A2C2A', text: '#FAF5F2', accent: '#D6B4A8', label: 'Глубокий терракотовый' },
};

interface BookCoverProps {
  title: string;
  author?: string;
  cover: CoverStyle;
  className?: string;
  compact?: boolean;
}

export const BookCover: React.FC<BookCoverProps> = ({
  title,
  author,
  cover,
  className = '',
  compact = false,
}) => {
  const [imgError, setImgError] = useState(false);

  if (cover.kind === 'image' && cover.url && !imgError) {
    return (
      <div
        className={`relative aspect-[3/4] w-full overflow-hidden rounded-[10px] bg-[var(--q-surface-secondary)] shadow-[var(--q-shadow-book)] select-none ${className}`}
      >
        <img
          src={cover.url}
          alt={`Обложка книги «${title}»`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover scale-[1.05]"
        />
        {/* Subtle book spine groove and bottom literary title scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-[10px] bg-gradient-to-r from-black/28 via-white/10 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
        />
        {!compact && (
          <div className="absolute inset-x-0 bottom-0 p-4 text-white">
            <p className="font-manuscript text-[16px] leading-[1.2] font-semibold tracking-tight line-clamp-2 drop-shadow-sm">
              {title}
            </p>
            {author && (
              <p className="mt-1 text-[11.5px] text-white/75 truncate">{author}</p>
            )}
          </div>
        )}
      </div>
    );
  }

  const palette =
    cover.kind === 'typographic'
      ? TYPOGRAPHIC_PALETTES[cover.palette]
      : TYPOGRAPHIC_PALETTES.slate;

  return (
    <div
      style={{ backgroundColor: palette.bg, color: palette.text }}
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-[10px] shadow-[var(--q-shadow-book)] select-none flex flex-col justify-between ${
        compact ? 'p-2.5' : 'p-5'
      } ${className}`}
    >
      {/* Book spine crease */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[10px] bg-gradient-to-r from-black/20 via-white/10 to-transparent"
      />
      <div
        aria-hidden="true"
        style={{ borderColor: palette.accent }}
        className="pointer-events-none absolute inset-2.5 rounded-[5px] border opacity-20"
      />

      <div className="relative z-10">
        {!compact && (
          <div
            style={{ backgroundColor: palette.accent }}
            className="w-6 h-[1.5px] opacity-60 mb-3"
          />
        )}
      </div>

      <div className="relative z-10 my-auto">
        <p
          className={`font-manuscript font-medium tracking-tight leading-[1.22] text-balance ${
            compact ? 'text-[10px] line-clamp-3' : 'text-[18px] line-clamp-4'
          }`}
        >
          {title}
        </p>
      </div>

      <div className="relative z-10">
        {!compact && author && (
          <p style={{ color: palette.accent }} className="text-[11.5px] truncate">
            {author}
          </p>
        )}
      </div>
    </div>
  );
};
