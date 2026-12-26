import { useSyncExternalStore } from 'react';

import { STORED_THEME } from './themeScript';

export type Theme = 'dark' | 'light';

const CHANGED = 'themechange';
/** Colours the browser's own bar on phones, to match the page. */
const BROWSER_BAR = { dark: '#111316', light: '#e6e8e9' };

const current = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BROWSER_BAR[theme]);
  try {
    localStorage.setItem(STORED_THEME, theme);
  } catch {
    // Storage can be blocked. The choice then lasts until the page is closed.
  }
  dispatchEvent(new Event(CHANGED));
}

export function useTheme() {
  return useSyncExternalStore(
    (changed) => {
      addEventListener(CHANGED, changed);
      return () => removeEventListener(CHANGED, changed);
    },
    current,
    () => 'dark' as const,
  );
}
