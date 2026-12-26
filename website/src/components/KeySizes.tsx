'use client';

import { useLayoutEffect, useRef, useState } from 'react';

import { APPS } from '@/lib/apps';
import { AppIcon } from './AppIcon';

const CHOICES = [3, 4, 5, 6];
const ON_DOCK = 4;
const WIDEST = 6;
const EASE_STRONG = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** Each row remembers six apps. The fifth and sixth only show in a wider row. */
const ROWS = [0, 1].map((row) => [
  ...APPS.slice(row * ON_DOCK, (row + 1) * ON_DOCK),
  ...APPS.slice(2 * ON_DOCK + row * (WIDEST - ON_DOCK), 2 * ON_DOCK + (row + 1) * (WIDEST - ON_DOCK)),
]);

export function KeySizes() {
  const [perRow, setPerRow] = useState(ON_DOCK);
  const deck = useRef<HTMLDivElement>(null);
  const before = useRef<Map<string, DOMRect> | null>(null);

  const choose = (count: number) => {
    const keys = deck.current?.querySelectorAll<HTMLElement>('[data-app]') ?? [];
    before.current = new Map([...keys].map((key) => [key.dataset.app!, key.getBoundingClientRect()]));
    setPerRow(count);
  };

  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old || !deck.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const key of deck.current.querySelectorAll<HTMLElement>('[data-app]')) {
      key.getAnimations().forEach((animation) => animation.cancel());
      const from = old.get(key.dataset.app!);
      const to = key.getBoundingClientRect();
      const start = from
        ? { transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scaleX(${from.width / to.width})` }
        : { opacity: 0, transform: 'scale(0.9)' };
      const end = from ? { transformOrigin: '0 0', transform: 'none' } : { opacity: 1, transform: 'none' };
      key.animate([start, end], { duration: 280, easing: EASE_STRONG });
    }
  }, [perRow]);

  return (
    <section aria-labelledby="sizes-title" className="page grid items-center gap-10 pt-32 md:pt-48 lg:grid-cols-[1fr_1.55fr] lg:gap-16">
      <div className="grid gap-6">
        <h2 id="sizes-title" className="title">
          Bigger keys, or more keys
        </h2>
        <p className="max-w-[23em] text-quiet">
          Choose three to six in a row. Apps that don’t fit wait for you and come back when you make room.
        </p>
        <div role="radiogroup" aria-labelledby="per-row" className="grid gap-2.5">
          <span id="per-row" className="font-semibold">
            Keys per row
          </span>
          <div className="flex w-fit rounded-[14px] bg-panel p-1">
            {CHOICES.map((count) => (
              <label key={count} className="relative cursor-pointer">
                <input
                  type="radio"
                  name="per-row"
                  className="peer absolute inset-0 cursor-pointer opacity-0"
                  checked={count === perRow}
                  onChange={() => choose(count)}
                />
                <span className="grid h-11 w-14 place-items-center rounded-[10px] font-semibold transition-[scale] duration-150 ease-strong peer-checked:bg-action peer-checked:text-on-action peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-signal active:scale-95">
                  {count}
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div aria-hidden="true" className="@container">
        {/* An iPhone 16 Pro on its side, where 1cqw is 9 of the app's points. */}
        <div className="relative aspect-[2.092] rounded-[8.3cqw] bg-black p-[1.6cqw] shadow-[inset_0_0_0_0.45cqw_#b3aca0,inset_0_0_0_0.6cqw_#6f6a62,0_24px_44px_rgb(21_23_26/0.24)]">
          <div className="relative size-full rounded-[6.8cqw] bg-glass px-[6.9cqw] py-[1.33cqw]">
            <i className="absolute top-1/2 left-[1.5cqw] h-[14cqw] w-[4.1cqw] -translate-y-1/2 rounded-full bg-black" />
            <div ref={deck} className="grid size-full grid-rows-2 gap-[1.33cqw]" style={{ gridTemplateColumns: `repeat(${perRow}, 1fr)` }}>
              {ROWS.flatMap((row) =>
                row.slice(0, perRow).map((app) => (
                  <div key={app.id} data-app={app.id} className="grid place-items-center rounded-[2.67cqw] bg-key shadow-[inset_0_1px_var(--color-key-edge)]">
                    <AppIcon app={app} className="size-[9.8cqw]" />
                  </div>
                )),
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
