import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPlayerSettings } from '../src/client/playerExperience';
const saved = (value: string | null) => vi.stubGlobal('localStorage', { getItem: () => value });
describe('player settings storage', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('uses usable defaults when storage is broken or absent', () => {
    saved(null); expect(readPlayerSettings()).toEqual({ volume: .7, quality: 'high', signalEnforcement: false, pauseWhenUnfocused: true });
    saved('{broken'); expect(readPlayerSettings()).toEqual({ volume: .7, quality: 'high', signalEnforcement: false, pauseWhenUnfocused: true });
  });
  it('restores choices and clamps unsafe volume values', () => {
    saved('{"volume":0.25,"quality":"low"}'); expect(readPlayerSettings()).toEqual({ volume: .25, quality: 'low', signalEnforcement: false, pauseWhenUnfocused: true });
    saved('{"volume":9,"quality":"invalid"}'); expect(readPlayerSettings()).toEqual({ volume: 1, quality: 'high', signalEnforcement: false, pauseWhenUnfocused: true });
  });
  it('only enables signal enforcement for an explicit saved boolean', () => {
    saved('{"signalEnforcement":true}');
    expect(readPlayerSettings().signalEnforcement).toBe(true);
    for (const value of [false, null, 1, 'true']) {
      saved(JSON.stringify({ signalEnforcement: value }));
      expect(readPlayerSettings().signalEnforcement).toBe(false);
    }
  });
  it('only disables focus pausing for an explicit saved false boolean', () => {
    saved('{"pauseWhenUnfocused":false}');
    expect(readPlayerSettings().pauseWhenUnfocused).toBe(false);
    for (const value of [true, null, 0, 'false']) {
      saved(JSON.stringify({ pauseWhenUnfocused: value }));
      expect(readPlayerSettings().pauseWhenUnfocused).toBe(true);
    }
  });
  it('moves existing choices to the new name without losing them', () => {
    const values = new Map([['mtrsim.player.settings', '{"volume":0.25,"quality":"low"}']]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    expect(readPlayerSettings()).toEqual({ volume: .25, quality: 'low', signalEnforcement: false, pauseWhenUnfocused: true });
    expect(JSON.parse(values.get('mindthecab.player.settings')!)).toEqual({ volume: .25, quality: 'low', signalEnforcement: false, pauseWhenUnfocused: true });
    expect(values.has('mtrsim.player.settings')).toBe(false);
  });
  it('prefers current choices over the previous name', () => {
    const getItem = vi.fn((key: string) => key === 'mindthecab.player.settings'
      ? '{"volume":0.5,"quality":"high"}' : '{"volume":0.25,"quality":"low"}');
    vi.stubGlobal('localStorage', { getItem });
    expect(readPlayerSettings()).toEqual({ volume: .5, quality: 'high', signalEnforcement: false, pauseWhenUnfocused: true });
    expect(getItem).toHaveBeenCalledTimes(1);
  });
  it('keeps restored choices and the old copy if migration cannot be saved', () => {
    const removeItem = vi.fn();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === 'mindthecab.player.settings' ? null : '{"volume":0.25,"quality":"low"}',
      setItem: () => { throw new Error('Storage full'); },
      removeItem,
    });
    expect(readPlayerSettings()).toEqual({ volume: .25, quality: 'low', signalEnforcement: false, pauseWhenUnfocused: true });
    expect(removeItem).not.toHaveBeenCalled();
  });
});
