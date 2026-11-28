'use client';

import { useEffect } from 'react';
import { applyThemeToDocument, getStoredTheme } from '@/lib/workspacePrefs';

export function ThemeSync() {
  useEffect(() => {
    applyThemeToDocument(getStoredTheme());
  }, []);
  return null;
}
