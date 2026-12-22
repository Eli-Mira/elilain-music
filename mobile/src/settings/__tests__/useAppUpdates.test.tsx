import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { AppUpdateInfo } from '../appUpdates';
import { checkForUpdate, downloadUpdate, readAppUpdateInfo, reloadIntoUpdate } from '../appUpdates';
import { useAppUpdates } from '../useAppUpdates';

jest.mock('../appUpdates', () => ({
  readAppUpdateInfo: jest.fn(),
  checkForUpdate: jest.fn(),
  downloadUpdate: jest.fn(),
  reloadIntoUpdate: jest.fn(),
}));

const readInfoMock = readAppUpdateInfo as jest.Mock;
const checkMock = checkForUpdate as jest.Mock;
const downloadMock = downloadUpdate as jest.Mock;
const reloadMock = reloadIntoUpdate as jest.Mock;

const ENABLED: AppUpdateInfo = {
  isEnabled: true,
  updateId: 'update-1',
  channel: 'preview',
  runtimeVersion: '1.0.0',
  isEmbeddedLaunch: false,
};

const DISABLED: AppUpdateInfo = {
  isEnabled: false,
  updateId: null,
  channel: null,
  runtimeVersion: null,
  isEmbeddedLaunch: true,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('useAppUpdates', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    readInfoMock.mockReturnValue(ENABLED);
    checkMock.mockResolvedValue(false);
    downloadMock.mockResolvedValue(undefined);
    reloadMock.mockResolvedValue(undefined);
  });

  it('reports an honest unavailable state when the native module is absent', async () => {
    readInfoMock.mockReturnValue(DISABLED);
    const { result } = await renderHook(() => useAppUpdates());

    expect(result.current.status).toBe('unavailable');
    await act(async () => {
      await result.current.check();
    });
    expect(checkMock).not.toHaveBeenCalled();
  });

  it('survives a failed on-launch check without surfacing an error', async () => {
    checkMock.mockRejectedValue(new Error('no network'));
    const { result } = await renderHook(() => useAppUpdates());

    await waitFor(() => expect(checkMock).toHaveBeenCalled());
    expect(result.current.status).toBe('idle');
  });

  it('reports up-to-date and available outcomes', async () => {
    const { result } = await renderHook(() => useAppUpdates());

    await act(async () => {
      await result.current.check();
    });
    expect(result.current.status).toBe('up-to-date');

    checkMock.mockResolvedValue(true);
    await act(async () => {
      await result.current.check();
    });
    expect(result.current.status).toBe('available');
  });

  it('downloads an available update and reloads on request', async () => {
    checkMock.mockResolvedValue(true);
    const { result } = await renderHook(() => useAppUpdates());

    await act(async () => {
      await result.current.check();
    });
    expect(result.current.status).toBe('available');

    await act(async () => {
      await result.current.download();
    });
    expect(result.current.status).toBe('ready');

    await act(async () => {
      await result.current.reload();
    });
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it('surfaces a check or download failure', async () => {
    const { result } = await renderHook(() => useAppUpdates());
    await waitFor(() => expect(checkMock).toHaveBeenCalledTimes(1)); // launch check settled

    checkMock.mockRejectedValueOnce(new Error('Cannot reach update server.'));
    await act(async () => {
      await result.current.check();
    });
    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('Cannot reach update server.');

    checkMock.mockResolvedValueOnce(true);
    await act(async () => {
      await result.current.check();
    });
    downloadMock.mockRejectedValueOnce(new Error('Download interrupted.'));
    await act(async () => {
      await result.current.download();
    });
    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('Download interrupted.');
  });

  it('does not start a manual check while the launch check is still running', async () => {
    const launch = deferred<boolean>();
    checkMock.mockReturnValueOnce(launch.promise);
    const { result } = await renderHook(() => useAppUpdates());

    await act(async () => {
      await result.current.check();
    });
    expect(checkMock).toHaveBeenCalledTimes(1); // the launch check only

    await act(async () => {
      launch.resolve(false);
      await launch.promise;
    });
    await act(async () => {
      await result.current.check();
    });
    expect(checkMock).toHaveBeenCalledTimes(2);
  });

  it('ignores reload while a download is running', async () => {
    const { result } = await renderHook(() => useAppUpdates());
    await act(async () => {}); // let the launch check settle

    const download = deferred<void>();
    downloadMock.mockReturnValueOnce(download.promise);
    act(() => {
      void result.current.download();
    });
    await act(async () => {
      await result.current.reload();
    });
    expect(reloadMock).not.toHaveBeenCalled();

    await act(async () => {
      download.resolve();
      await download.promise;
    });
  });
});
