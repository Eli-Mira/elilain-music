/**
 * Cleartext HTTP policy for release builds.
 *
 * The downloader server is user-supplied and usually a plain `http://` LAN
 * address (the default is `http://127.0.0.1:8081`), so the release manifest
 * explicitly allows cleartext traffic. app.json configures that with
 * expo-build-properties (`android.usesCleartextTraffic: true`); keep this
 * constant in sync with it. Without the manifest flag a release APK silently
 * fails to reach an `http://` server while Expo Go and debug builds work.
 *
 * The allowance is for trusted local networks only: `http://` has no
 * encryption and no server authentication.
 */
export const RELEASE_ALLOWS_CLEARTEXT_HTTP = true;

export const CLEARTEXT_ALLOWED_WARNING =
  'http:// is unencrypted. Use it only with a server on a trusted local network.';

export const CLEARTEXT_BLOCKED_WARNING =
  'Release builds block http:// connections. Use https:// or a secure tunnel.';

/**
 * The warning to show under the server URL field, or null when the URL is
 * https (or not yet a URL). `allowsCleartext` is injectable so the
 * release-blocked branch stays testable even while the manifest allows
 * cleartext.
 */
export function serverUrlWarning(
  url: string,
  allowsCleartext: boolean = RELEASE_ALLOWS_CLEARTEXT_HTTP,
): string | null {
  if (!/^http:\/\//i.test(url.trim())) {
    return null;
  }
  return allowsCleartext ? CLEARTEXT_ALLOWED_WARNING : CLEARTEXT_BLOCKED_WARNING;
}
