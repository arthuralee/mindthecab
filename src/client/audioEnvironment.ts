import type { AudioEnvironment } from '../content/audio';
/** Interpolate saved route mix values. An absent profile preserves the source mix. */
export function audioEnvironmentAt(distanceM: number, environment?: AudioEnvironment) {
  const frames = environment?.keyframes ?? [];
  const right = frames.findIndex(frame => frame.positionMeters >= distanceM);
  const first = frames[0], last = frames.at(-1);
  const a = right < 0 ? last : frames[Math.max(0, right - 1)];
  const b = right < 0 ? last : frames[right];
  if (!a || !b || !first || distanceM < first.positionMeters || distanceM > last!.positionMeters) return { distanceM, reflectionGain: 0, motorGain: 1, runningGain: 1 };
  const t = a === b ? 0 : (distanceM - a.positionMeters) / (b.positionMeters - a.positionMeters);
  const weight = t * t * (3 - 2 * t);
  const mix = (key: 'reflectionGain' | 'motorGain' | 'runningGain') => a[key] + (b[key] - a[key]) * weight;
  return { distanceM, reflectionGain: mix('reflectionGain'), motorGain: mix('motorGain'), runningGain: mix('runningGain') };
}
