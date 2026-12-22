import {
  CLEARTEXT_ALLOWED_WARNING,
  CLEARTEXT_BLOCKED_WARNING,
  RELEASE_ALLOWS_CLEARTEXT_HTTP,
  serverUrlWarning,
} from '../networkPolicy';

describe('serverUrlWarning', () => {
  it('warns that an http server is unencrypted when release allows cleartext', () => {
    expect(serverUrlWarning('http://10.0.0.5:8081', true)).toBe(CLEARTEXT_ALLOWED_WARNING);
    expect(serverUrlWarning('  HTTP://127.0.0.1:8081  ', true)).toBe(CLEARTEXT_ALLOWED_WARNING);
  });

  it('warns that an http server would be blocked when release does not allow cleartext', () => {
    expect(serverUrlWarning('http://10.0.0.5:8081', false)).toBe(CLEARTEXT_BLOCKED_WARNING);
  });

  it('stays quiet for https and for text that is not a URL yet', () => {
    expect(serverUrlWarning('https://music.example.com', true)).toBeNull();
    expect(serverUrlWarning('https://music.example.com', false)).toBeNull();
    expect(serverUrlWarning('', false)).toBeNull();
    expect(serverUrlWarning('not-a-url', false)).toBeNull();
  });

  it('uses the documented release posture by default', () => {
    expect(RELEASE_ALLOWS_CLEARTEXT_HTTP).toBe(true);
    expect(serverUrlWarning('http://127.0.0.1:8081')).toBe(CLEARTEXT_ALLOWED_WARNING);
  });
});
