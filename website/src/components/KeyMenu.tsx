import { useEffect, useRef } from 'react';

export type MenuTarget = { id: string; name: string; x: number; y: number };

const WIDTH = 148;

type Props = { target: MenuTarget; onChoose: (action: 'hide' | 'quit') => void; onClose: () => void };

/** Grows from the key that was held. */
export function KeyMenu({ target, onChoose, onClose }: Props) {
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    menu.current?.querySelector('button')?.focus({ preventScroll: true });
    const outside = ({ target: clicked }: PointerEvent) => {
      if (!menu.current?.contains(clicked as Node)) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    addEventListener('pointerdown', outside);
    addEventListener('keydown', key);
    addEventListener('scroll', onClose, { passive: true });
    return () => {
      removeEventListener('pointerdown', outside);
      removeEventListener('keydown', key);
      removeEventListener('scroll', onClose);
    };
  }, [onClose]);

  return (
    <div
      ref={menu}
      role="group"
      aria-label={target.name}
      style={{ left: Math.min(Math.max(target.x - WIDTH / 2, 12), innerWidth - WIDTH - 12), top: Math.max(target.y - 124, 12), width: WIDTH }}
      className="fixed z-20 grid origin-bottom rounded-[14px] bg-raised p-1.5 shadow-[0_0_0_1px_rgb(21_23_26/0.1),0_12px_32px_rgb(21_23_26/0.28)] transition-[scale,opacity] duration-150 ease-strong starting:scale-95 starting:opacity-0"
    >
      {(['hide', 'quit'] as const).map((action) => (
        <button
          key={action}
          type="button"
          className="min-h-11 rounded-[9px] px-3.5 text-left font-medium capitalize outline-none hover:bg-raised-hover focus-visible:bg-raised-hover"
          onClick={() => {
            onChoose(action);
            onClose();
          }}
        >
          {action}
        </button>
      ))}
    </div>
  );
}
