import type { ReactNode } from 'react';

import { APPS } from '@/lib/apps';
import { AppIcon } from './AppIcon';
import { PlayOnce } from './PlayOnce';

const app = (id: string) => APPS.find((other) => other.id === id)!;

export function HowItWorks() {
  return (
    <section id="how" className="page pt-28 md:pt-36">
      <h2 className="title">
        Set it up once.
        <br />
        Then just turn it.
      </h2>
      <ol className="mt-16 grid gap-10 md:grid-cols-3">
        <Step title="Scan the code" picture={<ScanPicture />}>
          DockHelper on your Mac shows a code. Scan it with your phone while both are on the same Wi-Fi.
        </Step>
        <Step title="Pick your apps" picture={<PickPicture />}>
          Every app on your Mac is in the list. Put the ones you reach for on a key of their own.
        </Step>
        <Step title="Turn the phone" picture={<TurnPicture />}>
          The dock appears. On Android it even shows over another app, and turning back returns you to it.
        </Step>
      </ol>
    </section>
  );
}

function Step({ title, picture, children }: { title: string; picture: ReactNode; children: ReactNode }) {
  return (
    <li>
      <PlayOnce className="relative grid h-[260px] place-items-center overflow-hidden rounded-3xl bg-panel">{picture}</PlayOnce>
      <h3 className="mt-6 mb-2">{title}</h3>
      <p className="max-w-[21em] text-quiet">{children}</p>
    </li>
  );
}

const CODE_SIZE = 17;

/** A picture of a QR code. It holds no data, so nobody can scan it by mistake. */
function isDark(index: number) {
  const [x, y] = [index % CODE_SIZE, Math.floor(index / CODE_SIZE)];
  const [cornerX, cornerY] = [Math.min(x, CODE_SIZE - 1 - x), Math.min(y, CODE_SIZE - 1 - y)];
  if (cornerX > 5 || cornerY > 5 || (x > 8 && y > 8)) return (x * 7 + y * 13 + x * y * 3) % 5 < 2;
  if (cornerX === 5 || cornerY === 5) return false;
  return cornerX % 4 === 0 || cornerY % 4 === 0 || (cornerX === 2 && cornerY === 2);
}

function ScanPicture() {
  return (
    <>
      <svg viewBox={`0 0 ${CODE_SIZE} ${CODE_SIZE}`} className="size-[164px] rounded-[14px] bg-white p-3.5" shapeRendering="crispEdges">
        {Array.from({ length: CODE_SIZE ** 2 }, (_, index) =>
          isDark(index) ? (
            <rect key={index} x={index % CODE_SIZE} y={Math.floor(index / CODE_SIZE)} width="1" height="1" className="fill-coal" />
          ) : null,
        )}
      </svg>
      <i className="absolute h-[3px] w-[200px] rounded-full bg-signal opacity-0 motion-safe:group-data-seen:animate-scan" />
    </>
  );
}

function PickPicture() {
  const slot = 'grid h-24 w-[84px] place-items-center rounded-[20px]';
  return (
    <div className="flex gap-3">
      <div className={`${slot} bg-key inset-ring inset-ring-key-edge`}>
        <AppIcon app={app('chrome')} className="size-[50px]" />
      </div>
      <div className={`${slot} inset-ring-2 inset-ring-[#8b9097]`}>
        <AppIcon
          app={app('music')}
          className="size-[50px] transition-[transform,opacity] delay-350 duration-600 ease-strong motion-safe:not-group-data-seen:translate-y-[-54px] motion-safe:not-group-data-seen:scale-115 motion-safe:not-group-data-seen:rotate-[-6deg] motion-safe:not-group-data-seen:opacity-0"
        />
      </div>
      <div className={`${slot} bg-key inset-ring inset-ring-key-edge`}>
        <AppIcon app={app('notes')} className="size-[50px]" />
      </div>
    </div>
  );
}

function TurnPicture() {
  return (
    <div className="grid h-24 w-[200px] grid-cols-4 grid-rows-2 gap-[5px] rounded-[18px] bg-glass p-2.5 inset-ring inset-ring-key-edge transition-transform delay-350 duration-900 ease-travel motion-safe:not-group-data-seen:rotate-90">
      {Array.from({ length: 8 }, (_, index) => (
        <i key={index} className="rounded-[7px] bg-[#343840] last:bg-signal" />
      ))}
    </div>
  );
}
