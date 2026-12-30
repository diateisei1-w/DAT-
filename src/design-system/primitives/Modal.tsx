import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: 'dialog' | 'drawer';
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  variant = 'dialog',
  maxWidthClass = 'max-w-lg',
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const isDrawer = variant === 'drawer';

  return (
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 z-[70] flex ${
            isDrawer ? 'justify-end' : 'items-center justify-center p-4'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/38 backdrop-blur-[4px]"
          />
          <motion.div
            initial={isDrawer ? { x: '100%', opacity: 0.92 } : { opacity: 0, scale: 0.97, y: 12 }}
            animate={isDrawer ? { x: 0, opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isDrawer ? { x: '100%', opacity: 0.92 } : { opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className={`vellum-glass-panel relative z-10 flex flex-col overflow-hidden ${
              isDrawer
                ? 'h-full w-full max-w-md border-y-0 border-r-0'
                : `vellum-radius-lg max-h-[88vh] w-full ${maxWidthClass}`
            }`}
          >
            <div className="flex items-start justify-between gap-4 border-b vellum-divider px-5 py-4">
              <div className="min-w-0">
                <h2 className="font-display-serif truncate text-lg font-medium">{title}</h2>
                {subtitle && <p className="vellum-muted mt-0.5 text-xs">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="vellum-radius-sm vellum-muted hover:text-[var(--vellum-ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex h-8 w-8 shrink-0 items-center justify-center transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
