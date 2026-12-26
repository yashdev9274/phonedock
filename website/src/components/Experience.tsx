'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { DOCK_APPS } from '@/lib/apps';
import { approach, between, clamp, SCENE } from '@/lib/motion';
import { useDock, type DockAction } from '@/lib/useDock';
import { KeyMenu, type MenuTarget } from './KeyMenu';

const Scene = dynamic(() => import('./scene/Scene').then((module) => module.Scene), { ssr: false });

const REDUCED = '(prefers-reduced-motion: reduce)';
const FOLLOW_PER_SECOND = 14;

function useReducedMotion() {
  return useSyncExternalStore(
    (changed) => {
      const query = matchMedia(REDUCED);
      query.addEventListener('change', changed);
      return () => query.removeEventListener('change', changed);
    },
    () => matchMedia(REDUCED).matches,
    () => false,
  );
}

export function Experience() {
  const reduced = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const turnCaption = useRef<HTMLParagraphElement>(null);
  const tapCaption = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const redrawRef = useRef<() => void>(() => {});
  const touched = useRef(false);
  const { dock, act, reset } = useDock();
  const [demoPress, setDemoPress] = useState(false);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [textEnds, setTextEnds] = useState(0.5);

  useEffect(() => {
    const text = hero.current;
    if (!text) return;
    const measure = () => setTextEnds((text.offsetTop + text.offsetHeight) / innerHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let frame = 0;
    let before = 0;
    let pressed = false;

    const place = (shown: number) => {
      progress.current = shown;
      const leaving = between(shown, ...SCENE.heroLeaves);
      if (hero.current && !reduced) {
        hero.current.style.opacity = String(1 - leaving);
        hero.current.style.transform = `translateY(${leaving * -36}px)`;
        hero.current.style.visibility = leaving === 1 ? 'hidden' : '';
      }
      const [inFrom, inTo, outFrom, outTo] = SCENE.turnCaption;
      if (turnCaption.current) {
        const opacity = Math.min(between(shown, inFrom, inTo), 1 - between(shown, outFrom, outTo));
        turnCaption.current.style.opacity = String(opacity);
      }
      if (tapCaption.current) tapCaption.current.style.opacity = String(between(shown, ...SCENE.tapCaption));

      if (shown >= SCENE.press && !pressed) {
        pressed = true;
        if (!touched.current) {
          setDemoPress(true);
          setTimeout(() => {
            setDemoPress(false);
            if (!touched.current) act('open', 'ghostty');
          }, 180);
        }
      } else if (shown < SCENE.press - 0.06 && pressed) {
        pressed = false;
        if (!touched.current) reset();
      }
      redrawRef.current();
    };

    if (reduced) {
      place(1);
      return;
    }

    const goal = () => {
      const box = section.current;
      return box ? clamp(-box.getBoundingClientRect().top / (box.offsetHeight - innerHeight)) : 0;
    };
    const follow = (now: number) => {
      const seconds = Math.min((now - before) / 1000, 0.05);
      before = now;
      const target = goal();
      place(approach(progress.current, target, FOLLOW_PER_SECOND, seconds));
      frame = progress.current === target ? 0 : requestAnimationFrame(follow);
    };
    const wake = () => {
      if (frame) return;
      before = performance.now();
      frame = requestAnimationFrame(follow);
    };

    place(goal());
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', wake);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', wake);
      removeEventListener('resize', wake);
    };
  }, [reduced, act, reset]);

  const use = useCallback(
    (action: DockAction, id: string) => {
      touched.current = true;
      act(action, id);
    },
    [act],
  );
  const hold = useCallback((target: MenuTarget) => {
    touched.current = true;
    setMenu(target);
  }, []);

  return (
    <section ref={section} aria-label="Phone Dock in action" className={reduced ? '' : 'h-[460svh]'}>
      <div className={reduced ? 'pt-32' : 'sticky top-0 h-svh overflow-hidden'}>
        <div
          ref={hero}
          className={`page z-1 flex flex-col items-start gap-6 ${
            reduced
              ? ''
              : 'absolute inset-x-0 top-[92px] landscape:top-1/2 landscape:-mt-10 landscape:[translate:0_-50%]'
          }`}
        >
          <h1 className="animate-arrive text-[clamp(40px,11.4vw,84px)] landscape:text-[clamp(40px,5.9vw,88px)]">
            Turn your phone.
            <br />
            Get a dock.
          </h1>
          <p className="max-w-[25em] animate-arrive text-quiet [animation-delay:70ms] md:text-[clamp(18px,1.5vw,22px)]">
            Phone Dock puts your Mac’s apps on eight big keys, on the phone beside it. Tap one and it opens.
          </p>
          <div className="flex animate-arrive items-center gap-6 [animation-delay:140ms]">
            <a href="#download" className="pressable flex h-[52px] items-center rounded-[14px] bg-action px-[26px] font-semibold text-on-action hover:bg-action-hover">
              Download
            </a>
            <a href="#how" className="underline decoration-line decoration-2 underline-offset-[5px] transition-colors hover:decoration-signal">
              See how it works
            </a>
          </div>
          <p className="animate-arrive text-base text-quiet [animation-delay:210ms]">Available for Android now. iPhone is coming.</p>
        </div>

        {!reduced && (
          <p ref={turnCaption} className="absolute inset-x-6 top-[14svh] text-center font-display text-[clamp(26px,3vw,44px)] leading-tight font-semibold tracking-[-0.03em] opacity-0">
            Held sideways, it’s a dock.
          </p>
        )}

        <div className={reduced ? 'relative mt-10 h-[78svh]' : 'absolute inset-0'}>
          <Scene
            progress={progress}
            redrawRef={redrawRef}
            dock={dock}
            textEnds={textEnds}
            pressed={demoPress ? 'ghostty' : null}
            onOpen={(id) => use('open', id)}
            onHold={hold}
          />
        </div>

        <div
          ref={tapCaption}
          className={`pointer-events-none text-center ${
            reduced ? 'pt-6' : 'absolute inset-x-6 bottom-[3.5svh] opacity-0 portrait:bottom-[13svh]'
          }`}
        >
          <p className="font-display text-[clamp(21px,2.6vw,38px)] leading-tight font-semibold tracking-[-0.03em]">
            Tap a key. It opens on your Mac.
          </p>
          <p className="mt-1 text-base text-quiet">Try it. Hold a key to hide or quit.</p>
        </div>

        <ul aria-label="Dock keys" className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
          {DOCK_APPS.map(({ id, name }) => (
            <li key={id}>
              <button
                type="button"
                className="sr-only rounded-lg bg-action px-3 py-2 text-base text-on-action focus-visible:not-sr-only focus-visible:px-3 focus-visible:py-2"
                onClick={() => use('open', id)}
              >
                Open {name}
                {dock.running.includes(id) && ', running'}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {menu && (
        <KeyMenu
          target={menu}
          onChoose={(action) => use(action, menu.id)}
          onClose={() => setMenu(null)}
        />
      )}
    </section>
  );
}
