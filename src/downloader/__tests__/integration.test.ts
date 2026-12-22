/**
 * Opt-in smoke test against a real, running FastAPI server.
 *
 * The server binds loopback only, and it exposes a downloader with filesystem
 * write access, so this suite never starts or exposes a server by itself.
 * Run it only against your own local server:
 *
 *   ELILAIN_INTEGRATION_URL=http://127.0.0.1:8081 npx jest -c jest.integration.config.js
 *
 * Every call is non-destructive: it reads state and provokes the 404 and 422
 * validation paths, never a successful download or a queue mutation.
 *
 * @jest-environment node
 */
import { checkHealth, getJob, getPalettes, listJobs, startDownload } from '../api';

const baseUrl = process.env.ELILAIN_INTEGRATION_URL;
const describeIntegration = baseUrl === undefined ? describe.skip : describe;

describeIntegration('real FastAPI server at ELILAIN_INTEGRATION_URL', () => {
  const serverUrl = baseUrl ?? 'http://127.0.0.1:8081';

  it('reads health from the live server', async () => {
    const health = await checkHealth(serverUrl);
    expect(health.ok).toBe(true);
    expect(typeof health.ytDlp).toBe('string');
    expect(typeof health.ffmpeg).toBe('boolean');
    expect(health.active).toBeGreaterThanOrEqual(0);
  });

  it('reads both palettes with all colour fields', async () => {
    const palettes = await getPalettes(serverUrl);
    expect(palettes.dark.name).toBe('dark');
    expect(palettes.light.name).toBe('light');
    expect(palettes.dark.accent).toMatch(/^(#|rgba?)/);
    expect(typeof palettes.light.glow).toBe('string');
  });

  it('lists jobs as an array', async () => {
    await expect(listJobs(serverUrl)).resolves.toEqual(expect.any(Array));
  });

  it('maps an unknown job id to an HTTP 404 error', async () => {
    await expect(getJob(serverUrl, 'missing-job')).rejects.toThrow(
      'Downloader server returned HTTP 404.',
    );
  });

  it('surfaces the server 422 for an empty download URL', async () => {
    await expect(startDownload(serverUrl, { url: '' })).rejects.toThrow(
      'Downloader server returned HTTP 422.',
    );
  });
});
