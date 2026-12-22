import { act, renderHook } from '@testing-library/react-native';

import { listJobs, type DownloadJob } from '../api';
import { useJobsPolling } from '../useJobsPolling';

jest.mock('../api', () => ({
  listJobs: jest.fn(),
}));

const listJobsMock = listJobs as jest.MockedFunction<typeof listJobs>;

function job(id: string): DownloadJob {
  return {
    id,
    url: `https://example.com/${id}`,
    label: id,
    quality: 'high',
    state: 'queued',
    percent: 0,
    speed: 0,
    eta: 0,
    statusText: 'Queued',
    path: '',
    files: [],
    error: '',
    elapsed: 0,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useJobsPolling', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    listJobsMock.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('loads immediately and polls again on the interval', async () => {
    listJobsMock.mockResolvedValue([job('a')]);
    const hook = await renderHook(() => useJobsPolling('http://server:8081', 3000));

    await act(async () => {});
    expect(listJobsMock).toHaveBeenCalledTimes(1);
    expect(hook.result.current.jobs.map((item) => item.id)).toEqual(['a']);

    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(listJobsMock).toHaveBeenCalledTimes(2);

    await hook.unmount();
  });

  it('stops polling after unmount', async () => {
    listJobsMock.mockResolvedValue([]);
    const hook = await renderHook(() => useJobsPolling('http://server:8081', 3000));

    await act(async () => {});
    await hook.unmount();
    await act(async () => {
      jest.advanceTimersByTime(15000);
    });

    expect(listJobsMock).toHaveBeenCalledTimes(1);
  });

  it('never overlaps requests while one is still pending', async () => {
    const first = deferred<DownloadJob[]>();
    listJobsMock.mockResolvedValueOnce(first.promise).mockResolvedValue([]);
    const hook = await renderHook(() => useJobsPolling('http://server:8081', 3000));

    await act(async () => {});
    await act(async () => {
      jest.advanceTimersByTime(9000);
    });
    expect(listJobsMock).toHaveBeenCalledTimes(1);

    first.resolve([job('a')]);
    await act(async () => {});
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(listJobsMock).toHaveBeenCalledTimes(2);

    await hook.unmount();
  });

  it('ignores a stale response from a previous server URL', async () => {
    const first = deferred<DownloadJob[]>();
    listJobsMock.mockReturnValueOnce(first.promise).mockResolvedValue([job('b')]);
    const hook = await renderHook(
      ({ url }: { url: string }) => useJobsPolling(url, 3000),
      { initialProps: { url: 'http://a:8081' } },
    );

    await act(async () => {});
    await hook.rerender({ url: 'http://b:8081' });
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(listJobsMock).toHaveBeenCalledTimes(1);

    first.resolve([job('a')]);
    await act(async () => {});
    expect(hook.result.current.jobs).toEqual([]);

    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(listJobsMock).toHaveBeenLastCalledWith('http://b:8081');
    expect(hook.result.current.jobs.map((item) => item.id)).toEqual(['b']);

    await hook.unmount();
  });

  it('surfaces a polling error and recovers on the next successful poll', async () => {
    listJobsMock
      .mockRejectedValueOnce(new Error('Downloader server returned HTTP 503.'))
      .mockResolvedValue([job('a')]);
    const hook = await renderHook(() => useJobsPolling('http://server:8081', 3000));

    await act(async () => {});
    expect(hook.result.current.error).toBe('Downloader server returned HTTP 503.');
    expect(hook.result.current.hasLoaded).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(hook.result.current.error).toBe('');
    expect(hook.result.current.jobs.map((item) => item.id)).toEqual(['a']);

    await hook.unmount();
  });

  it('refreshes on demand', async () => {
    listJobsMock.mockResolvedValueOnce([job('a')]).mockResolvedValue([job('b')]);
    const hook = await renderHook(() => useJobsPolling('http://server:8081', 3000));

    await act(async () => {});
    await act(async () => {
      await hook.result.current.refresh();
    });

    expect(hook.result.current.jobs.map((item) => item.id)).toEqual(['b']);

    await hook.unmount();
  });
});
