import { motion } from 'motion/react';
import { BookCover } from '../../design-system/primitives/BookCover';
import { useI18n } from '../../i18n/I18nContext';
import { formatCompactNumber, formatFormatLabel } from '../../lib/textUtils';
import type { Story } from '../../types/domain';

interface StoryCardProps {
  story: Story;
  onOpen: (storyId: string) => void;
  hoverZoom?: boolean;
  index?: number;
  reasonLabel?: string;
  genreDisplayName?: string;
}

export function StoryCard({
  story,
  onOpen,
  hoverZoom = true,
  index = 0,
  reasonLabel,
  genreDisplayName,
}: StoryCardProps) {
  const { dict: t } = useI18n();

  const statusLabel =
    story.status === 'completed'
      ? t.discover.completed
      : story.status === 'ongoing'
        ? t.discover.ongoing
        : story.status === 'hiatus'
          ? t.discover.hiatus
          : '';

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.035, 0.24), ease: [0.16, 1, 0.3, 1] }}
      className="vellum-interactive group flex flex-col"
    >
      <button
        type="button"
        onClick={() => onOpen(story.id)}
        className="flex flex-col text-left focus-visible:outline-none cursor-pointer"
      >
        <BookCover
          title={story.title}
          authorName={story.authorName}
          coverUrl={story.coverUrl}
          coverTone={story.coverTone}
          hoverZoom={hoverZoom}
        />
        <div className="mt-2.5 space-y-1">
          <h3 className="font-display-serif line-clamp-1 text-[15px] font-medium leading-snug group-hover:vellum-accent-text transition-colors">
            {story.title}
          </h3>
          <p className="vellum-muted truncate text-xs">{story.authorName}</p>
          <p className="vellum-soft flex items-center gap-1.5 truncate text-[11px] vellum-tabular">
            <span>{formatFormatLabel(story.format)}</span>
            <span aria-hidden="true">·</span>
            <span>{genreDisplayName || story.primaryGenre}</span>
            {story.chapterCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatCompactNumber(story.chapterCount)} ch</span>
              </>
            )}
            {story.language && (
              <>
                <span aria-hidden="true">·</span>
                <span className="uppercase">{story.language}</span>
              </>
            )}
            {statusLabel && story.status === 'completed' && (
              <>
                <span aria-hidden="true">·</span>
                <span>{statusLabel}</span>
              </>
            )}
          </p>
          {reasonLabel && (
            <p className="vellum-accent-text truncate pt-0.5 text-[11px] font-medium">
              {reasonLabel}
            </p>
          )}
        </div>
      </button>
    </motion.article>
  );
}
