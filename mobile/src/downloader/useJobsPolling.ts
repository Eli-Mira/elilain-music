import { useCallback, useEffect, useRef, useState } from 'react';

import { listJobs, type DownloadJob } from './api';

export const JOBS_POLL_INTERVAL_MS = 3000;

export interface JobsPollingResult {
  readonly jobs: readonly DownloadJob[];
  readonly hasLoaded: boolean;
  readonly error: string;
  readonly isRefreshing: boolean;
  readonly refresh: () => Promise<void>;
}

/**
 * Polls `GET /api/jobs` while mounted.
 *
 * - one request at a time; a tick is skipped while the previous one is pending
 * - a response is dropped when it arrives after unmount, after a newer request,
 *   or after the server URL changed, so stale data can never overwrite fresh
 * - the interval is cleared on unmount or when the URL changes
 */
export function useJobsPolling(
  baseUrl: string,
  intervalMs: number = JOBS_POLL_INTERVAL_MS,
): JobsPollingResult {
  const [jobs, setJobs] = useState<readonly DownloadJob[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const requestSeqRef = useRef(0);
  const baseUrlRef = useRef(baseUrl);
  baseUrlRef.current = baseUrl;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    if (inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    const seq = ++requestSeqRef.current;
    const requestedUrl = baseUrlRef.current;
    if (mountedRef.current) {
      setIsRefreshing(true);
    }

    const isCurrent = () =>
      mountedRef.current && seq === requestSeqRef.current && requestedUrl === baseUrlRef.current;

    try {
      const nextJobs = await listJobs(requestedUrl);
      if (!isCurrent()) {
        return;
      }
      setJobs(nextJobs);
      setError('');
      setHasLoaded(true);
    } catch (caught: unknown) {
      if (!isCurrent()) {
        return;
      }
      setError(caught instanceof Error ? caught.message : 'Could not load the job queue.');
      setHasLoaded(true);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current && seq === requestSeqRef.current) {
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = setInterval(() => {
      void refresh();
    }, intervalMs);
    return () => {
      clearInterval(interval);
    };
  }, [refresh, intervalMs, baseUrl]);

  return { jobs, hasLoaded, error, isRefreshing, refresh };
}
