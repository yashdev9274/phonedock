'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Marks its content as seen the first time most of it is on screen. */
export function PlayOnce({ children, className }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold: 0.6 },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} aria-hidden="true" data-seen={seen || undefined} className={`group ${className ?? ''}`}>
      {children}
    </div>
  );
}
