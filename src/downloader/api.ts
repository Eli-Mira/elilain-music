import { normalizeServerUrl } from '@/settings/store';
import type { ThemeMode } from '@/theme/palette';

const DEFAULT_TIMEOUT_MS = 5000;

// --------------------------------------------------------------------------- //
// Response models (validated at the network boundary)
// --------------------------------------------------------------------------- //

export interface HealthStatus {
  readonly ok: boolean;
  readonly ytDlp: string;
  readonly ffmpeg: boolean;
  readonly active: number;
  readonly jobs: number;
  readonly theme: string;
}

export const QUALITIES = ['low', 'medium', 'high', 'best', 'lossless'] as const;
export type Quality = (typeof QUALITIES)[number];

export const JOB_STATES = ['queued', 'running', 'done', 'error', 'cancelled'] as const;
export type JobState = (typeof JOB_STATES)[number];

export interface DownloadJob {
  readonly id: string;
  readonly url: string;
  readonly label: string;
  readonly quality: Quality;
  readonly state: JobState;
  readonly percent: number;
  readonly speed: number;
  readonly eta: number;
  readonly statusText: string;
  readonly path: string;
  readonly files: readonly string[];
  readonly error: string;
  readonly elapsed: number;
}

/** One theme palette exactly as `GET /api/palettes` returns it. */
export interface Palette {
  readonly name: string;
  readonly bgTop: string;
  readonly bgBottom: string;
  readonly surface: string;
  readonly surfaceAlt: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly text: string;
  readonly textDim: string;
  readonly textFaint: string;
  readonly accent: string;
  readonly accentHover: string;
  readonly accentPress: string;
  readonly accentText: string;
  readonly signal: string;
  readonly ok: string;
  readonly warn: string;
  readonly err: string;
  readonly track: string;
  readonly glow: string;
}

export interface Palettes {
  readonly dark: Palette;
  readonly light: Palette;
}

export interface DownloadRequest {
  readonly url: string;
  readonly quality?: Quality;
  readonly outputDir?: string;
  readonly embedMetadata?: boolean;
  readonly embedThumbnail?: boolean;
}

// --------------------------------------------------------------------------- //
// Runtime validation
// --------------------------------------------------------------------------- //

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isQuality(value: unknown): value is Quality {
  return typeof value === 'string' && (QUALITIES as readonly string[]).includes(value);
}

function isJobState(value: unknown): value is JobState {
  return typeof value === 'string' && (JOB_STATES as readonly string[]).includes(value);
}

function invalidResponse(kind: string): Error {
  return new Error(`Downloader server returned an invalid ${kind} response.`);
}

function parseHealth(value: unknown): HealthStatus {
  if (
    !isRecord(value) ||
    value.ok !== true ||
    typeof value.yt_dlp !== 'string' ||
    typeof value.ffmpeg !== 'boolean' ||
    !isNonNegativeNumber(value.active) ||
    !isNonNegativeNumber(value.jobs) ||
    typeof value.theme !== 'string'
  ) {
    throw invalidResponse('health');
  }

  return {
    ok: true,
    ytDlp: value.yt_dlp,
    ffmpeg: value.ffmpeg,
    active: value.active,
    jobs: value.jobs,
    theme: value.theme,
  };
}

function parsePalette(value: unknown): Palette {
  if (!isRecord(value)) {
    throw invalidResponse('palettes');
  }

  const stringField = (key: string): string => {
    const field = value[key];
    if (typeof field !== 'string') {
      throw invalidResponse('palettes');
    }
    return field;
  };

  // Mirrors the Python Palette dataclass field for field.
  return {
    name: stringField('name'),
    bgTop: stringField('bg_top'),
    bgBottom: stringField('bg_bottom'),
    surface: stringField('surface'),
    surfaceAlt: stringField('surface_alt'),
    border: stringField('border'),
    borderStrong: stringField('border_strong'),
    text: stringField('text'),
    textDim: stringField('text_dim'),
    textFaint: stringField('text_faint'),
    accent: stringField('accent'),
    accentHover: stringField('accent_hover'),
    accentPress: stringField('accent_press'),
    accentText: stringField('accent_text'),
    signal: stringField('signal'),
    ok: stringField('ok'),
    warn: stringField('warn'),
    err: stringField('err'),
    track: stringField('track'),
    glow: stringField('glow'),
  };
}

function parsePalettes(value: unknown): Palettes {
  if (!isRecord(value)) {
    throw invalidResponse('palettes');
  }
  return { dark: parsePalette(value.dark), light: parsePalette(value.light) };
}

function parseTheme(value: unknown): ThemeMode {
  if (!isRecord(value) || (value.theme !== 'dark' && value.theme !== 'light')) {
    throw invalidResponse('theme');
  }
  return value.theme;
}

function parseJob(value: unknown, kind: string = 'job'): DownloadJob {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.url !== 'string' ||
    typeof value.label !== 'string' ||
    !isQuality(value.quality) ||
    !isJobState(value.state) ||
    !isNonNegativeNumber(value.percent) ||
    !isNonNegativeNumber(value.speed) ||
    !isNonNegativeNumber(value.eta) ||
    typeof value.status_text !== 'string' ||
    typeof value.path !== 'string' ||
    !isStringArray(value.files) ||
    typeof value.error !== 'string' ||
    !isNonNegativeNumber(value.elapsed)
  ) {
    throw invalidResponse(kind);
  }

  return {
    id: value.id,
    url: value.url,
    label: value.label,
    quality: value.quality,
    state: value.state,
    percent: value.percent,
    speed: value.speed,
    eta: value.eta,
    statusText: value.status_text,
    path: value.path,
    files: value.files,
    error: value.error,
    elapsed: value.elapsed,
  };
}

function parseJobs(value: unknown): DownloadJob[] {
  if (!isRecord(value) || !Array.isArray(value.jobs)) {
    throw invalidResponse('jobs');
  }
  return value.jobs.map((item) => parseJob(item, 'jobs'));
}

function parseRemoved(value: unknown): number {
  if (!isRecord(value) || !Number.isInteger(value.removed) || (value.removed as number) < 0) {
    throw invalidResponse('clear');
  }
  return value.removed as number;
}

// --------------------------------------------------------------------------- //
// Transport
// --------------------------------------------------------------------------- //

interface RequestOptions {
  readonly method?: 'GET' | 'POST' | 'DELETE';
  readonly body?: unknown;
  readonly timeoutMs?: number;
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  parse: (payload: unknown) => T,
  options: RequestOptions = {},
): Promise<T> {
  // Normalized before the try block so an invalid base URL keeps its own
  // validation message instead of being reported as unreachable.
  const origin = normalizeServerUrl(baseUrl);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${origin}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Downloader server returned HTTP ${response.status}.`);
    }

    // A malformed JSON body becomes `undefined`, so the endpoint-specific
    // "invalid response" message is reported instead of a network error.
    const payload: unknown = await response.json().catch(() => undefined);
    return parse(payload);
  } catch (error: unknown) {
    if (controller.signal.aborted) {
      throw new Error(`Downloader server did not respond within ${timeoutMs / 1000} seconds.`);
    }
    if (error instanceof Error && error.message.startsWith('Downloader server')) {
      throw error;
    }
    throw new Error('Cannot reach the downloader server. Check the URL and that FastAPI is running.');
  } finally {
    clearTimeout(timeout);
  }
}

// --------------------------------------------------------------------------- //
// Endpoints
// --------------------------------------------------------------------------- //

export function checkHealth(
  baseUrl: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<HealthStatus> {
  return requestJson(baseUrl, '/api/health', parseHealth, { timeoutMs });
}

export function getPalettes(baseUrl: string, timeoutMs?: number): Promise<Palettes> {
  return requestJson(baseUrl, '/api/palettes', parsePalettes, { timeoutMs });
}

export function setTheme(
  baseUrl: string,
  mode: ThemeMode,
  timeoutMs?: number,
): Promise<ThemeMode> {
  return requestJson(baseUrl, '/api/theme', parseTheme, {
    method: 'POST',
    body: { mode },
    timeoutMs,
  });
}

export function listJobs(baseUrl: string, timeoutMs?: number): Promise<DownloadJob[]> {
  return requestJson(baseUrl, '/api/jobs', parseJobs, { timeoutMs });
}

export function getJob(
  baseUrl: string,
  jobId: string,
  timeoutMs?: number,
): Promise<DownloadJob> {
  return requestJson(baseUrl, `/api/jobs/${encodeURIComponent(jobId)}`, parseJob, {
    timeoutMs,
  });
}

/**
 * Cancels a job. The server's implementation calls the engine's global
 * `cancel_all()`, so this stops every active download, not just `jobId`.
 */
export function cancelJob(
  baseUrl: string,
  jobId: string,
  timeoutMs?: number,
): Promise<DownloadJob> {
  return requestJson(
    baseUrl,
    `/api/jobs/${encodeURIComponent(jobId)}/cancel`,
    parseJob,
    { method: 'POST', timeoutMs },
  );
}

export function clearFinishedJobs(baseUrl: string, timeoutMs?: number): Promise<number> {
  return requestJson(baseUrl, '/api/jobs/finished', parseRemoved, {
    method: 'DELETE',
    timeoutMs,
  });
}

/** Cancels active downloads and clears every job on the server. */
export function clearAllJobs(baseUrl: string, timeoutMs?: number): Promise<number> {
  return requestJson(baseUrl, '/api/jobs', parseRemoved, { method: 'DELETE', timeoutMs });
}

export function startDownload(
  baseUrl: string,
  request: DownloadRequest,
  timeoutMs?: number,
): Promise<DownloadJob> {
  return requestJson(baseUrl, '/api/download', parseJob, {
    method: 'POST',
    body: {
      url: request.url,
      quality: request.quality ?? 'high',
      output_dir: request.outputDir ?? '',
      embed_metadata: request.embedMetadata ?? true,
      embed_thumbnail: request.embedThumbnail ?? true,
    },
    timeoutMs,
  });
}
