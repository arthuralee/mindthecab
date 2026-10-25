import { describe, expect, it, vi } from 'vitest';
import { readPlayerSettings } from '../src/client/playerExperience';
const saved = (value: string | null) => vi.stubGlobal('localStorage', { getItem: () => value });
describe('player settings storage', () => {
  it('uses usable defaults when storage is broken or absent', () => {
    saved(null); expect(readPlayerSettings()).toEqual({ volume: .7, quality: 'high' });
    saved('{broken'); expect(readPlayerSettings()).toEqual({ volume: .7, quality: 'high' });
  });
  it('restores choices and clamps unsafe volume values', () => {
    saved('{"volume":0.25,"quality":"low"}'); expect(readPlayerSettings()).toEqual({ volume: .25, quality: 'low' });
    saved('{"volume":9,"quality":"invalid"}'); expect(readPlayerSettings()).toEqual({ volume: 1, quality: 'high' });
  });
});
