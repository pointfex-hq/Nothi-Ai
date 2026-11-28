'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export type ToastType = 'error' | 'success' | 'info' | 'warning';

export interface ToastInput {
  type?: ToastType;
  message: string;
  key?: string;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  dedupeKey: string;
  type: ToastType;
  message: string;
  durationMs: number;
  createdAt: number;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => void;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_VISIBLE_TOASTS = 3;
const DEDUPE_WINDOW_MS = 4500;
const DEFAULT_DURATION_MS = 5000;

export function isExpectedSilentError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('aborterror') ||
    lower.includes('the user aborted') ||
    lower.includes('request was cancelled') ||
    lower.includes('stream cancelled')
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const recentKeysRef = useRef<Map<string, number>>(new Map());
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const hoveredIdRef = useRef<string | null>(null);

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    (id: string, durationMs: number) => {
      const existingTimer = timersRef.current.get(id);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }
      const timer = setTimeout(() => {
        if (hoveredIdRef.current !== id) {
          dismissToast(id);
        }
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const clearToasts = useCallback(() => {
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const showToast = useCallback(
    ({ type = 'info', message, key, durationMs = DEFAULT_DURATION_MS }: ToastInput) => {
      const trimmed = message.trim();
      if (!trimmed) return;

      const dedupeKey = key || `${type}:${trimmed.toLowerCase()}`;
      const now = Date.now();
      const lastShown = recentKeysRef.current.get(dedupeKey);

      if (lastShown && now - lastShown < DEDUPE_WINDOW_MS) {
        setToasts((prev) => {
          const existing = prev.find((t) => t.dedupeKey === dedupeKey);
          if (!existing) return prev;
          scheduleDismiss(existing.id, durationMs);
          return prev.map((t) =>
            t.id === existing.id ? { ...t, message: trimmed, createdAt: now } : t
          );
        });
        recentKeysRef.current.set(dedupeKey, now);
        return;
      }

      recentKeysRef.current.set(dedupeKey, now);

      const id = `toast_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const nextToast: ToastItem = {
        id,
        dedupeKey,
        type,
        message: trimmed,
        durationMs,
        createdAt: now,
      };

      setToasts((prev) => {
        const filtered = prev.filter((t) => t.dedupeKey !== dedupeKey);
        const updated = [...filtered, nextToast];
        if (updated.length > MAX_VISIBLE_TOASTS) {
          const evicted = updated.slice(0, updated.length - MAX_VISIBLE_TOASTS);
          evicted.forEach((ev) => {
            const timer = timersRef.current.get(ev.id);
            if (timer) {
              clearTimeout(timer);
              timersRef.current.delete(ev.id);
            }
          });
          return updated.slice(updated.length - MAX_VISIBLE_TOASTS);
        }
        return updated;
      });

      scheduleDismiss(id, durationMs);
    },
    [scheduleDismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast, clearToasts }}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-atomic="false"
          className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
        >
          {toasts.map((toast) => {
            const toneStyles =
              toast.type === 'error'
                ? 'bg-paper border-vermillion/50 text-vermillion shadow-lg'
                : toast.type === 'success'
                ? 'bg-paper border-green-deep/40 text-green-deep shadow-lg'
                : toast.type === 'warning'
                ? 'bg-paper border-brass/60 text-ink shadow-lg'
                : 'bg-paper border-border text-ink shadow-lg';

            const dotStyles =
              toast.type === 'error'
                ? 'bg-vermillion'
                : toast.type === 'success'
                ? 'bg-green-deep'
                : toast.type === 'warning'
                ? 'bg-brass'
                : 'bg-ink-muted';

            return (
              <div
                key={toast.id}
                role={toast.type === 'error' ? 'alert' : 'status'}
                onMouseEnter={() => {
                  hoveredIdRef.current = toast.id;
                  const timer = timersRef.current.get(toast.id);
                  if (timer) {
                    clearTimeout(timer);
                    timersRef.current.delete(toast.id);
                  }
                }}
                onMouseLeave={() => {
                  hoveredIdRef.current = null;
                  scheduleDismiss(toast.id, 2500);
                }}
                className={`pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-sans transition-all duration-150 animate-in fade-in slide-in-from-bottom-2 ${toneStyles}`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className={`w-2 h-2 rounded-full mt-1 shrink-0 ${dotStyles}`} />
                  <p className="leading-snug break-words font-medium">{toast.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="text-ink-muted hover:text-ink p-0.5 rounded-sm transition-colors cursor-pointer shrink-0 font-bold"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => {},
      dismissToast: () => {},
      clearToasts: () => {},
    };
  }
  return ctx;
}
