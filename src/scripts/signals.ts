// Synthetic physiological signals used for decoration (header monitor and
// organ hover). Each function takes time in seconds and returns a value
// roughly in [-1, 1]. They are generated, not recorded: swap them for short
// real excerpts (e.g. PTB-XL, Sleep-EDF) later if desired.

const gauss = (x: number, mu: number, sigma: number) =>
  Math.exp(-((x - mu) * (x - mu)) / (2 * sigma * sigma));

// cheap deterministic "noise": sum of incommensurate sines
const noise = (t: number, seed = 0) =>
  (Math.sin(t * 12.9898 + seed) * 0.5 +
    Math.sin(t * 7.233 + seed * 1.7) * 0.3 +
    Math.sin(t * 23.71 + seed * 0.3) * 0.2);

export const HEART_PERIOD = 0.92; // ~65 bpm

export function ecg(t: number): number {
  const p = ((t % HEART_PERIOD) + HEART_PERIOD) % HEART_PERIOD;
  return (
    0.12 * gauss(p, 0.12, 0.025) - // P
    0.14 * gauss(p, 0.215, 0.008) + // Q
    1.0 * gauss(p, 0.235, 0.01) - // R
    0.28 * gauss(p, 0.258, 0.01) + // S
    0.3 * gauss(p, 0.48, 0.045) // T
  ) * 0.9;
}

export function eeg(t: number): number {
  const env = 0.6 + 0.4 * Math.sin(t * 0.7) * Math.sin(t * 0.31);
  return (
    env * 0.45 * Math.sin(2 * Math.PI * 10 * t + Math.sin(t * 2)) + // alpha
    0.3 * Math.sin(2 * Math.PI * 5.5 * t + 1.3) + // theta
    0.12 * Math.sin(2 * Math.PI * 21 * t) + // beta
    0.18 * noise(t * 3.1, 2)
  ) * 0.75;
}

export function eog(t: number): number {
  // slow drifts with occasional saccade-like steps
  const step = Math.tanh(Math.sin(t * 1.9) * 6) * 0.45;
  return step + 0.25 * Math.sin(t * 0.6) + 0.05 * noise(t * 2, 5);
}

export function emg(t: number): number {
  const burst = Math.max(0, Math.sin(t * 1.4)) ** 4;
  return (0.12 + 0.8 * burst) * noise(t * 9, 1) * (0.7 + 0.3 * Math.sin(t * 61));
}

export function resp(t: number): number {
  const ph = 2 * Math.PI * 0.25 * t;
  return 0.8 * Math.sin(ph) + 0.15 * Math.sin(2 * ph + 0.6);
}

export const signalFor = {
  brain: eeg,
  eyes: eog,
  muscles: emg,
  heart: ecg,
  lungs: resp,
} as const;
