import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Dynamic part of the app config (the static values live in app.json).
 *
 * The EAS Update URL is env-driven so a checkout without an EAS project can
 * still build and run: set `EAS_UPDATES_URL=https://u.expo.dev/<project-id>`,
 * or let `eas init` / `eas update:configure` write `updates.url` into
 * app.json. With no URL, expo-updates reports itself unavailable (no crash);
 * the Settings screen shows that honestly instead of pretending to update.
 *
 * `EXPO_WEB_BASE_URL` sets the web export's base path. Serve the PWA from the
 * downloader server's `/mobile` mount with `EXPO_WEB_BASE_URL=/mobile`; leave
 * it unset for a root deployment. It only affects exported web builds (and
 * relative URLs inside the app), never the native apps.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const updatesUrl = process.env.EAS_UPDATES_URL;
  const updates = config.updates ?? {};
  const webBaseUrl = process.env.EXPO_WEB_BASE_URL;

  return {
    ...config,
    updates: {
      ...updates,
      enabled: true,
      checkAutomatically: 'ON_LOAD',
      fallbackToCacheTimeout: 0,
      ...(updatesUrl === undefined || updatesUrl === '' ? {} : { url: updatesUrl }),
    },
    runtimeVersion: { policy: 'appVersion' },
    experiments: {
      ...config.experiments,
      ...(webBaseUrl === undefined || webBaseUrl === '' ? {} : { baseUrl: webBaseUrl }),
    },
  } as ExpoConfig;
};
