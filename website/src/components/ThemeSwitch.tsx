'use client';

import { useRef, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';

import { setTheme, useTheme } from '@/lib/theme';

const SPREAD_MS = 620;
const EASE_TRAVEL = 'cubic-bezier(0.77, 0, 0.175, 1)';

export function ThemeSwitch() {
  const theme = useTheme();
  const running = useRef<ViewTransition | null>(null);
  const next = theme === 'dark' ? 'light' : 'dark';

  const change = ({ currentTarget, detail }: MouseEvent<HTMLButtonElement>) => {
    const fromKeyboard = detail === 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (fromKeyboard || reduced || !document.startViewTransition) {
      setTheme(next);
      return;
    }

    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    const [x, y] = [left + width / 2, top + height / 2];
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    running.current?.skipTransition();
    const transition = document.startViewTransition(() => flushSync(() => setTheme(next)));
    running.current = transition;
    transition.ready
      .then(() =>
        document.documentElement.animate(
          { clipPath: [`circle(20px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
          { duration: SPREAD_MS, easing: EASE_TRAVEL, pseudoElement: '::view-transition-new(root)' },
        ),
      )
      .catch(() => {});
  };

  return (
    <button
      type="button"
      aria-label={`Switch to ${next} mode`}
      onClick={change}
      suppressHydrationWarning
      className="pressable relative grid size-[42px] place-items-center rounded-xl text-ink hover:bg-panel"
    >
      <Moon className="in-data-[theme=light]:scale-75 in-data-[theme=light]:rotate-45 in-data-[theme=light]:opacity-0" />
      <Sun className="not-in-data-[theme=light]:scale-75 not-in-data-[theme=light]:-rotate-45 not-in-data-[theme=light]:opacity-0" />
    </button>
  );
}

const ICON = 'absolute size-5 transition-[scale,rotate,opacity] duration-200 ease-strong motion-reduce:transition-none';

function Moon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`${ICON} ${className}`}>
      <path fill="currentColor" d="M20.6 14.6A9 9 0 0 1 9.4 3.4a.6.6 0 0 0-.8-.7 10 10 0 1 0 12.7 12.7.6.6 0 0 0-.7-.8z" />
    </svg>
  );
}

function Sun({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`${ICON} ${className}`}>
      <circle cx="12" cy="12" r="4.6" fill="currentColor" />
      <path
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        d="M12 2.300v1.800M12 19.900v1.800M2.3 12h1.800M19.9 12h1.800M5.14 5.140l1.27 1.270M17.59 17.590l1.27 1.270M5.14 18.860l1.27-1.270M17.59 6.410l1.27-1.27"
      />
    </svg>
  );
}
