export const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const between = (progress: number, from: number, to: number) => clamp((progress - from) / (to - from));
export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Moves towards a goal at the same speed whatever the frame rate. */
export const approach = (value: number, goal: number, perSecond: number, seconds: number) =>
  Math.abs(goal - value) < 0.0004 ? goal : value + (goal - value) * (1 - Math.exp(-perSecond * seconds));

/** Where each part of the scene starts and ends, from 0 at the top to 1 at the end of the scroll. */
export const SCENE = {
  heroLeaves: [0.03, 0.17],
  turn: [0.05, 0.42],
  listLeaves: [0.19, 0.26],
  keysRise: [0.2, 0.29],
  keyDelay: 0.011,
  turnCaption: [0.38, 0.43, 0.5, 0.55],
  settle: [0.52, 0.8],
  lidOpens: [0.6, 0.84],
  playable: 0.8,
  press: 0.87,
  tapCaption: [0.84, 0.9],
} as const;
