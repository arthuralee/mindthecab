import {afterEach, describe, expect, it, vi} from 'vitest';
import {initializeAnalytics} from '../src/client/analytics';

const {init} = vi.hoisted(() => ({init: vi.fn()}));
vi.mock('posthog-js', () => ({default: {init}}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  init.mockReset();
});

function configure(production: boolean, token = 'test-project', host = 'https://analytics.example.test') {
  vi.stubEnv('PROD', production);
  vi.stubEnv('VITE_POSTHOG_PROJECT_TOKEN', token);
  vi.stubEnv('VITE_POSTHOG_HOST', host);
}

describe('production analytics', () => {
  it('keeps development and fixture traffic out even when credentials are configured', async () => {
    configure(false);
    await initializeAnalytics();
    expect(init).not.toHaveBeenCalled();
  });

  it.each([['', ''], ['test-project', ''], ['', 'https://analytics.example.test']])(
    'does not initialize with incomplete configuration (%s, %s)', async (token, host) => {
      configure(true, token, host);
      await initializeAnalytics();
      expect(init).not.toHaveBeenCalled();
    },
  );

  it('uses the configured project for pageviews and clicks while keeping replay off', async () => {
    configure(true);
    await initializeAnalytics();
    expect(init).toHaveBeenCalledOnce();
    expect(init).toHaveBeenCalledWith('test-project', expect.objectContaining({
      api_host: 'https://analytics.example.test',
      capture_pageview: 'history_change',
      autocapture: true,
      disable_session_recording: true,
    }));
  });

  it('allows startup to continue if the SDK fails', async () => {
    configure(true);
    init.mockImplementation(() => {throw new Error('SDK unavailable');});
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(initializeAnalytics()).resolves.toBeUndefined();
    expect(warning).toHaveBeenCalledOnce();
  });
});
