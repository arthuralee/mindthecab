/** Optional production analytics must never delay or prevent the player from starting. */
export async function initializeAnalytics(): Promise<void> {
  const token = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN;
  const host = import.meta.env.VITE_POSTHOG_HOST;
  if (!import.meta.env.PROD || !token || !host) return;

  try {
    const {default: posthog} = await import('posthog-js');
    posthog.init(token, {
      api_host: host,
      defaults: '2026-08-30',
      capture_pageview: 'history_change',
      autocapture: true,
      disable_session_recording: true,
      disable_surveys: true,
    });
  } catch (error) {
    console.warn('Analytics could not start', error);
  }
}
