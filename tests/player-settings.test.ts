import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPlayerSettings } from '../src/client/playerExperience';
const saved = (value: string | null) => vi.stubGlobal('localStorage', { getItem: () => value });
describe('player settings storage', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('uses usable defaults when storage is broken or absent', () => {
    saved(null); expect(readPlayerSettings()).toEqual({ volume: .7, quality: 'high' });
    saved('{broken'); expect(readPlayerSettings()).toEqual({ volume: .7, quality: 'high' });
  });
  it('restores choices and clamps unsafe volume values', () => {
    saved('{"volume":0.25,"quality":"low"}'); expect(readPlayerSettings()).toEqual({ volume: .25, quality: 'low' });
    saved('{"volume":9,"quality":"invalid"}'); expect(readPlayerSettings()).toEqual({ volume: 1, quality: 'high' });
  });
  it('moves existing choices to the new name without losing them', () => {
    const values = new Map([['mtrsim.player.settings', '{"volume":0.25,"quality":"low"}']]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    expect(readPlayerSettings()).toEqual({ volume: .25, quality: 'low' });
    expect(JSON.parse(values.get('mindthecab.player.settings')!)).toEqual({ volume: .25, quality: 'low' });
    expect(values.has('mtrsim.player.settings')).toBe(false);
  });
  it('prefers current choices over the previous name', () => {
    const getItem = vi.fn((key: string) => key === 'mindthecab.player.settings'
      ? '{"volume":0.5,"quality":"high"}' : '{"volume":0.25,"quality":"low"}');
    vi.stubGlobal('localStorage', { getItem });
    expect(readPlayerSettings()).toEqual({ volume: .5, quality: 'high' });
    expect(getItem).toHaveBeenCalledTimes(1);
  });
  it('keeps restored choices and the old copy if migration cannot be saved', () => {
    const removeItem = vi.fn();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === 'mindthecab.player.settings' ? null : '{"volume":0.25,"quality":"low"}',
      setItem: () => { throw new Error('Storage full'); },
      removeItem,
    });
    expect(readPlayerSettings()).toEqual({ volume: .25, quality: 'low' });
    expect(removeItem).not.toHaveBeenCalled();
  });
});
