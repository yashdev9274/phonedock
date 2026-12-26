import { mix } from '@/lib/motion';

export type Pose = { x: number; y: number; z: number; turn: number; tip: number; swing: number; scale: number };
export type LaptopPose = Pick<Pose, 'x' | 'y' | 'z' | 'tip' | 'swing' | 'scale'>;
export type Layout = {
  upright: Pose;
  sideways: Pose;
  settled: Pose;
  laptop: LaptopPose;
  ground: { floating: number; settled: number };
};

/** Real proportions: a 149.6 by 71.5 by 8.25 mm iPhone 16 Pro and a 304 by 215 mm MacBook Air. */
export const PHONE = { length: 7.6, width: 3.632, depth: 0.42 };
export const LAPTOP = { width: 8.6, depth: 6.05, lid: 5.78 };

/**
 * Sizes are in scene units. The view is always about 10 units tall. The laptop's origin is its hinge.
 * `textEnds` is how far down the first screen the text reaches, from 0 to 1.
 */
export function layoutFor(width: number, height: number, textEnds: number): Layout {
  if (width < height) {
    const across = (width * 0.92) / PHONE.length;
    const stacked = Math.min(width, height * 0.47);
    const top = textEnds + 0.025;
    const length = Math.min(Math.max(0.975 - top, 0.4) * height, (width * 0.62 * PHONE.length) / PHONE.width);
    const y = height * (0.5 - top) - length / 2;
    return {
      upright: { x: 0, y, z: 0, turn: -Math.PI / 2, tip: -0.08, swing: -0.22, scale: length / PHONE.length },
      sideways: { x: 0, y: 0, z: 0, turn: 0, tip: -0.16, swing: 0, scale: across },
      settled: { x: 0, y: -height * 0.165, z: 1, turn: 0, tip: -0.3, swing: 0, scale: (stacked * 0.83) / PHONE.length },
      laptop: { x: 0, y: height * 0.045, z: -1, tip: 0.3, swing: 0, scale: (stacked * 0.86) / LAPTOP.width },
      ground: { floating: -height * 0.6, settled: -height * 0.27 },
    };
  }
  const fit = Math.min(1, (width * 0.44) / PHONE.length);
  const laptop = Math.min(0.75, (width * 0.4) / LAPTOP.width);
  return {
    upright: { x: width * 0.275, y: -height * 0.03, z: 0, turn: -Math.PI / 2 + 0.1, tip: -0.12, swing: -0.42, scale: fit },
    sideways: { x: 0, y: -height * 0.03, z: 1, turn: 0, tip: -0.2, swing: 0, scale: Math.min(1.08, fit * 1.1) },
    settled: { x: width * 0.24, y: -height * 0.165, z: 2.2, turn: 0, tip: -0.62, swing: -0.14, scale: fit * 0.68 },
    laptop: { x: -width * 0.165, y: -height * 0.06, z: -0.6, tip: 0.34, swing: 0.17, scale: laptop },
    ground: { floating: -height * 0.46, settled: -height * 0.27 },
  };
}

export function mixPose(from: Pose, to: Pose, amount: number): Pose {
  return {
    x: mix(from.x, to.x, amount),
    y: mix(from.y, to.y, amount),
    z: mix(from.z, to.z, amount),
    turn: mix(from.turn, to.turn, amount),
    tip: mix(from.tip, to.tip, amount),
    swing: mix(from.swing, to.swing, amount),
    scale: mix(from.scale, to.scale, amount),
  };
}
