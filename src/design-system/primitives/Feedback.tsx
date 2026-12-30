import React from 'react';
import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export function EmptyState({ title, description, actionLabel, onAction, icon }: EmptyStateProps) {
  return (
    <div className="vellum-surface vellum-radius-md flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="vellum-muted mb-3 opacity-70">{icon}</div>}
      <h3 className="font-display-serif text-lg font-medium">{title}</h3>
      <p className="vellum-muted mt-1.5 max-w-sm text-sm leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <Button variant="primary" size="md" onClick={onAction} className="mt-5">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function StoryCardSkeleton() {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="vellum-skeleton vellum-radius-sm aspect-[2/3] w-full" />
      <div className="vellum-skeleton h-3.5 w-3/4 rounded" />
      <div className="vellum-skeleton h-3 w-1/2 rounded" />
    </div>
  );
}
