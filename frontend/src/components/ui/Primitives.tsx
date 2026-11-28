'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export function DemoBanner({ message }: { message?: string }) {
  return (
    <div
      role="status"
      className="px-3.5 py-2 rounded-lg border border-brass/50 bg-brass/10 text-xs font-sans text-ink flex items-center justify-between gap-3"
    >
      <span>
        <strong className="font-semibold">Demo data</strong> —{' '}
        {message || 'Using local mock adapter for endpoints not yet implemented on the backend.'}
      </span>
      <span className="font-mono text-[11px] text-ink-muted shrink-0">MOCK</span>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  action,
  accent = 'default',
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  action?: React.ReactNode;
  accent?: 'default' | 'admin';
}) {
  return (
    <div
      className={`p-5 rounded-xl border shadow-2xs space-y-1.5 ${
        accent === 'admin'
          ? 'bg-paper-light border-border'
          : 'bg-paper-light border-border'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-sans font-medium text-ink-muted">{label}</span>
        {action}
      </div>
      <div className="font-heading text-2xl font-bold text-ink">{value}</div>
      {hint && <div className="text-xs font-sans text-ink-muted">{hint}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-10 px-6 text-center rounded-xl border border-dashed border-border bg-paper/50 space-y-2">
      <p className="text-sm font-sans font-semibold text-ink">{title}</p>
      <p className="text-xs font-sans text-ink-muted max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string | null;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-sans font-semibold text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-sans text-vermillion">{error}</p>
      ) : hint ? (
        <p className="text-xs font-sans text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  confirmInputTarget,
  confirmInputValue = '',
  onConfirmInputChange,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  confirmInputTarget?: string;
  confirmInputValue?: string;
  onConfirmInputChange?: (val: string) => void;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    cancelRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onCancel]);

  if (!open || typeof document === 'undefined') return null;

  const inputMatches = !confirmInputTarget || confirmInputValue.trim() === confirmInputTarget;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-paper p-6 rounded-2xl border border-border shadow-2xl space-y-4"
      >
        <h3 id="confirm-dialog-title" className="font-heading text-lg font-bold text-ink">
          {title}
        </h3>
        <div className="text-xs sm:text-sm font-sans text-ink-muted leading-relaxed">{description}</div>

        {confirmInputTarget && onConfirmInputChange && (
          <div className="space-y-1.5">
            <label className="block text-xs font-sans font-medium text-ink">
              Type <span className="font-mono font-bold text-ink">{confirmInputTarget}</span> to confirm:
            </label>
            <input
              type="text"
              value={confirmInputValue}
              onChange={(e) => onConfirmInputChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-light text-sm font-mono text-ink min-h-[44px]"
              placeholder={confirmInputTarget}
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-lg border border-border text-xs font-sans font-semibold text-ink hover:bg-paper-dark cursor-pointer min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || !inputMatches}
            onClick={onConfirm}
            className={`px-5 py-2.5 rounded-lg text-paper text-xs font-sans font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed min-h-[44px] ${
              destructive ? 'bg-vermillion hover:bg-rose-700' : 'bg-green-deep hover:bg-green-mid'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function Drawer({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg h-full bg-paper border-l border-border shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-border flex items-center justify-between shrink-0">
          <h3 className="font-heading text-lg font-bold text-ink truncate pr-4">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-paper-dark cursor-pointer min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
