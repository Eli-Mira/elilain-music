import {
  cancelJob,
  checkHealth,
  clearAllJobs,
  clearFinishedJobs,
  getJob,
  getPalettes,
  listJobs,
  setTheme,
  startDownload,
  type DownloadJob,
  type Palette,
} from '../api';

const BASE = 'http://127.0.0.1:8081';

const palettePayload = {
  name: 'dark',
  bg_top: '#080d1b',
  bg_bottom: '#060a14',
  surface: '#0f192c',
  surface_alt: '#142139',
  border: '#263b59',
  border_strong: '#49688c',
  text: '#e5efff',
  text_dim: '#adbed8',
  text_faint: '#8fa4c2',
  accent: '#77dfee',
  accent_hover: '#a1f0f6',
  accent_press: '#4abacc',
  accent_text: '#081420',
  signal: '#b5a3ff',
  ok: '#83d9b6',
  warn: '#f4ce89',
  err: '#ff9fae',
  track: '#223552',
  glow: 'rgba(119,223,238,0.12)',
};

const parsedPalette: Palette = {
  name: 'dark',
  bgTop: '#080d1b',
  bgBottom: '#060a14',
  surface: '#0f192c',
  surfaceAlt: '#142139',
  border: '#263b59',
  borderStrong: '#49688c',
  text: '#e5efff',
  textDim: '#adbed8',
  textFaint: '#8fa4c2',
  accent: '#77dfee',
  accentHover: '#a1f0f6',
  accentPress: '#4abacc',
  accentText: '#081420',
  signal: '#b5a3ff',
  ok: '#83d9b6',
  warn: '#f4ce89',
  err: '#ff9fae',
  track: '#223552',
  glow: 'rgba(119,223,238,0.12)',
};

const jobPayload = {
  id: 'abc123def456',
  url: 'https://youtu.be/x',
  label: 'x',
  quality: 'high',
  state: 'running',
  percent: 12.5,
  speed: 1048576,
  eta: 42,
  status_text: 'Downloading',
  path: '',
  files: [],
  error: '',
  elapsed: 3.2,
};

const parsedJob: DownloadJob = {
  id: 'abc123def456',
  url: 'https://youtu.be/x',
  label: 'x',
  quality: 'high',
  state: 'running',
  percent: 12.5,
  speed: 1048576,
  eta: 42,
  statusText: 'Downloading',
  path: '',
  files: [],
  error: '',
  elapsed: 3.2,
};

function mockFetchOnce(payload: unknown): jest.SpyInstance {
  return jest.spyOn(global, 'fetch').mockResolvedValueOnce({
    ok: true,
    status: 200,
    json: async () => payload,
  } as Response);
}

function mockHttpError(status: number): jest.SpyInstance {
  return jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status } as Response);
}

describe('FastAPI health client', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('requests health from the configured server and validates the response', async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      yt_dlp: '2026.01.01',
      ffmpeg: true,
      active: 0,
      jobs: 2,
      theme: 'dark',
    });

    await expect(checkHealth('http://127.0.0.1:8081')).resolves.toEqual({
      ok: true,
      ytDlp: '2026.01.01',
      ffmpeg: true,
      active: 0,
      jobs: 2,
      theme: 'dark',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:8081/api/health',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('reports an HTTP error without exposing response internals', async () => {
    mockHttpError(503);

    await expect(checkHealth(BASE)).rejects.toThrow('Downloader server returned HTTP 503.');
  });

  it('rejects malformed health payloads', async () => {
    mockFetchOnce({ ok: 'yes' });

    await expect(checkHealth(BASE)).rejects.toThrow(
      'Downloader server returned an invalid health response.',
    );
  });

  it('rejects a non-JSON health body', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    } as unknown as Response);

    await expect(checkHealth(BASE)).rejects.toThrow(
      'Downloader server returned an invalid health response.',
    );
  });

  it('propagates an invalid base URL instead of calling it unreachable', async () => {
    await expect(checkHealth('not-a-url')).rejects.toThrow(
      'Enter a valid http:// or https:// server URL without a path or credentials.',
    );
  });

  it('stops a health request when its timeout expires', async () => {
    jest.useFakeTimers();
    jest.spyOn(global, 'fetch').mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );

    const request = checkHealth(BASE);
    const rejection = expect(request).rejects.toThrow(
      'Downloader server did not respond within 5 seconds.',
    );
    await jest.advanceTimersByTimeAsync(5000);

    await rejection;
    jest.useRealTimers();
  });
});

describe('FastAPI palettes client', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('maps every palette field from the server payload', async () => {
    const fetchMock = mockFetchOnce({
      dark: palettePayload,
      light: { ...palettePayload, name: 'light' },
    });

    await expect(getPalettes(BASE)).resolves.toEqual({
      dark: parsedPalette,
      light: { ...parsedPalette, name: 'light' },
    });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/palettes`, expect.anything());
  });

  it('rejects a palette with a missing colour', async () => {
    const { accent: _accent, ...incomplete } = palettePayload;
    mockFetchOnce({ dark: incomplete, light: palettePayload });

    await expect(getPalettes(BASE)).rejects.toThrow(
      'Downloader server returned an invalid palettes response.',
    );
  });

  it('reports HTTP errors from the palettes endpoint', async () => {
    mockHttpError(500);

    await expect(getPalettes(BASE)).rejects.toThrow('Downloader server returned HTTP 500.');
  });
});

describe('FastAPI theme client', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('posts the requested mode and returns the applied theme', async () => {
    const fetchMock = mockFetchOnce({ theme: 'light' });

    await expect(setTheme(BASE, 'light')).resolves.toBe('light');
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/api/theme`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ mode: 'light' }),
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
      }),
    );
  });

  it('rejects a theme response with an unknown mode', async () => {
    mockFetchOnce({ theme: 'sepia' });

    await expect(setTheme(BASE, 'dark')).rejects.toThrow(
      'Downloader server returned an invalid theme response.',
    );
  });

  it('reports HTTP errors from the theme endpoint', async () => {
    mockHttpError(422);

    await expect(setTheme(BASE, 'dark')).rejects.toThrow(
      'Downloader server returned HTTP 422.',
    );
  });
});

describe('FastAPI jobs client', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('lists jobs newest first as returned by the server', async () => {
    const fetchMock = mockFetchOnce({ jobs: [jobPayload, { ...jobPayload, id: 'second' }] });

    const jobs = await listJobs(BASE);

    expect(jobs.map((job) => job.id)).toEqual(['abc123def456', 'second']);
    expect(jobs[0]).toEqual(parsedJob);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/jobs`, expect.anything());
  });

  it('rejects a jobs payload with an invalid job state', async () => {
    mockFetchOnce({ jobs: [{ ...jobPayload, state: 'exploded' }] });

    await expect(listJobs(BASE)).rejects.toThrow(
      'Downloader server returned an invalid jobs response.',
    );
  });

  it('rejects a jobs payload that is not an array', async () => {
    mockFetchOnce({ jobs: 'none' });

    await expect(listJobs(BASE)).rejects.toThrow(
      'Downloader server returned an invalid jobs response.',
    );
  });

  it('reports HTTP errors from the jobs endpoint', async () => {
    mockHttpError(502);

    await expect(listJobs(BASE)).rejects.toThrow('Downloader server returned HTTP 502.');
  });

  it('fetches one job by its URL-encoded id', async () => {
    const fetchMock = mockFetchOnce(jobPayload);

    await expect(getJob(BASE, 'a/b')).resolves.toEqual(parsedJob);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/jobs/a%2Fb`, expect.anything());
  });

  it('rejects a job payload with negative progress values', async () => {
    mockFetchOnce({ ...jobPayload, percent: -1 });

    await expect(getJob(BASE, 'abc123def456')).rejects.toThrow(
      'Downloader server returned an invalid job response.',
    );
  });

  it('rejects a job payload whose files are not strings', async () => {
    mockFetchOnce({ ...jobPayload, files: ['ok', 7] });

    await expect(getJob(BASE, 'abc123def456')).rejects.toThrow(
      'Downloader server returned an invalid job response.',
    );
  });

  it('reports a 404 for an unknown job id', async () => {
    mockHttpError(404);

    await expect(getJob(BASE, 'missing')).rejects.toThrow(
      'Downloader server returned HTTP 404.',
    );
  });

  it('cancels a job with POST and no request body', async () => {
    const fetchMock = mockFetchOnce({ ...jobPayload, state: 'cancelled' });

    await expect(cancelJob(BASE, 'abc123def456')).resolves.toEqual({
      ...parsedJob,
      state: 'cancelled',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/api/jobs/abc123def456/cancel`,
      expect.objectContaining({ method: 'POST', body: undefined }),
    );
  });

  it('rejects a cancel response for an unknown job', async () => {
    mockHttpError(404);

    await expect(cancelJob(BASE, 'missing')).rejects.toThrow(
      'Downloader server returned HTTP 404.',
    );
  });

  it('clears finished jobs and returns the removed count', async () => {
    const fetchMock = mockFetchOnce({ removed: 3 });

    await expect(clearFinishedJobs(BASE)).resolves.toBe(3);
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/api/jobs/finished`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('rejects a clear response with a non-numeric count', async () => {
    mockFetchOnce({ removed: 'three' });

    await expect(clearFinishedJobs(BASE)).rejects.toThrow(
      'Downloader server returned an invalid clear response.',
    );
  });

  it('clears every job and returns the removed count', async () => {
    const fetchMock = mockFetchOnce({ removed: 5 });

    await expect(clearAllJobs(BASE)).resolves.toBe(5);
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/api/jobs`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('reports HTTP errors when clearing all jobs', async () => {
    mockHttpError(500);

    await expect(clearAllJobs(BASE)).rejects.toThrow('Downloader server returned HTTP 500.');
  });
});

describe('FastAPI download client', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('posts the snake_case download request and returns the queued job', async () => {
    const fetchMock = mockFetchOnce({ ...jobPayload, state: 'queued', percent: 0 });

    await expect(
      startDownload(BASE, {
        url: 'https://youtu.be/x',
        quality: 'lossless',
        outputDir: '/music',
        embedMetadata: false,
        embedThumbnail: true,
      }),
    ).resolves.toEqual({ ...parsedJob, state: 'queued', percent: 0 });

    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/api/download`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          url: 'https://youtu.be/x',
          quality: 'lossless',
          output_dir: '/music',
          embed_metadata: false,
          embed_thumbnail: true,
        }),
      }),
    );
  });

  it('sends the server defaults when optional fields are omitted', async () => {
    const fetchMock = mockFetchOnce(jobPayload);

    await startDownload(BASE, { url: 'https://youtu.be/x' });

    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/api/download`,
      expect.objectContaining({
        body: JSON.stringify({
          url: 'https://youtu.be/x',
          quality: 'high',
          output_dir: '',
          embed_metadata: true,
          embed_thumbnail: true,
        }),
      }),
    );
  });

  it('rejects a download response that is not a job', async () => {
    mockFetchOnce({ id: 'only-an-id' });

    await expect(startDownload(BASE, { url: 'https://youtu.be/x' })).rejects.toThrow(
      'Downloader server returned an invalid job response.',
    );
  });

  it('reports the 422 validation error from the server', async () => {
    mockHttpError(422);

    await expect(startDownload(BASE, { url: '' })).rejects.toThrow(
      'Downloader server returned HTTP 422.',
    );
  });
});
