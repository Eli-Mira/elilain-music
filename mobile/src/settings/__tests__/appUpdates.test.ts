import {
  checkForUpdate,
  downloadUpdate,
  readAppUpdateInfo,
  reloadIntoUpdate,
} from '../appUpdates';

jest.mock('expo-updates', () => ({
  __esModule: true,
  isEnabled: true,
  updateId: 'update-1',
  channel: 'preview',
  runtimeVersion: '1.0.0',
  isEmbeddedLaunch: false,
  checkForUpdateAsync: jest.fn(async () => ({ isAvailable: true })),
  fetchUpdateAsync: jest.fn(async () => ({ isNew: true })),
  reloadAsync: jest.fn(async () => undefined),
}));

const updates = jest.requireMock('expo-updates') as {
  isEnabled: boolean;
  checkForUpdateAsync: jest.Mock;
  fetchUpdateAsync: jest.Mock;
  reloadAsync: jest.Mock;
};

describe('appUpdates', () => {
  beforeEach(() => {
    updates.isEnabled = true;
    updates.checkForUpdateAsync.mockReset().mockResolvedValue({ isAvailable: true });
    updates.fetchUpdateAsync.mockReset().mockResolvedValue({ isNew: true });
    updates.reloadAsync.mockReset().mockResolvedValue(undefined);
  });

  it('reads the current update identity', () => {
    expect(readAppUpdateInfo()).toEqual({
      isEnabled: true,
      updateId: 'update-1',
      channel: 'preview',
      runtimeVersion: '1.0.0',
      isEmbeddedLaunch: false,
    });
  });

  it('reports unavailable instead of pretending when updates are disabled', async () => {
    updates.isEnabled = false;

    expect(readAppUpdateInfo().isEnabled).toBe(false);
    await expect(checkForUpdate()).resolves.toBe(false);
    await expect(downloadUpdate()).rejects.toThrow('Updates are not available in this build.');
    expect(updates.checkForUpdateAsync).not.toHaveBeenCalled();
  });

  it('checks without downloading', async () => {
    await expect(checkForUpdate()).resolves.toBe(true);
    updates.checkForUpdateAsync.mockResolvedValueOnce({ isAvailable: false });
    await expect(checkForUpdate()).resolves.toBe(false);
    expect(updates.fetchUpdateAsync).not.toHaveBeenCalled();
  });

  it('rejects a download that produced no new update', async () => {
    updates.fetchUpdateAsync.mockResolvedValueOnce({ isNew: false });
    await expect(downloadUpdate()).rejects.toThrow('The update could not be downloaded.');
  });

  it('reloads into the downloaded update', async () => {
    await reloadIntoUpdate();
    expect(updates.reloadAsync).toHaveBeenCalledTimes(1);
  });
});
