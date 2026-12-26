import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ImageResponse } from 'next/og';

export const alt = 'Phone Dock. Turn your phone, get a dock. An iPhone on its side shows eight big app keys.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const PHONE = { width: 905, height: 427 };
const asset = (name: string) => readFile(join(process.cwd(), 'src/og', name));

/** The picture shown when someone shares the site. The phone is a render of the page's 3D scene. */
export default async function OpenGraphImage() {
  const [display, sans, phone] = await Promise.all([
    asset('funnel-display-600.woff'),
    asset('funnel-sans-400.woff'),
    asset('phone.png'),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          position: 'relative',
          overflow: 'hidden',
          background: '#111316',
          color: '#f2f3f5',
          fontFamily: 'Funnel Display',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 64, top: 52 }}>
          <div style={{ display: 'flex', alignItems: 'center', fontSize: 30, letterSpacing: -0.6 }}>
            <Mark />
            Phone Dock
          </div>
          <div
            style={{ display: 'flex', flexDirection: 'column', marginTop: 34, fontSize: 98, lineHeight: 0.98, letterSpacing: -3.6 }}
          >
            <span>Turn your phone.</span>
            <span>Get a dock.</span>
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            left: 64,
            bottom: 52,
            width: 270,
            color: '#9fa4ac',
            fontFamily: 'Funnel Sans',
            fontSize: 28,
            lineHeight: 1.35,
          }}
        >
          Eight big keys for the apps on your Mac.
        </div>
        <img
          alt=""
          src={`data:image/png;base64,${phone.toString('base64')}`}
          {...PHONE}
          style={{ position: 'absolute', left: 372, top: 296, transform: 'rotate(-7deg)' }}
        />
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Funnel Display', data: display, weight: 600 },
        { name: 'Funnel Sans', data: sans, weight: 400 },
      ],
    },
  );
}

/** The logo: two rows of four keys, with the last one lit. */
function Mark() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', width: 60, marginRight: 14, gap: 4 }}>
      {Array.from({ length: 8 }, (_, index) => (
        <div
          key={index}
          style={{ width: 11, height: 13, borderRadius: 3, background: index === 7 ? '#ff5a1f' : '#f2f3f5' }}
        />
      ))}
    </div>
  );
}
