import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

/** Current update identity, read defensively: Expo Go has no updates module. */
export interface AppUpdateInfo {
  readonly isEnabled: boolean;
  readonly updateId: string | null;
  readonly channel: string | null;
  readonly runtimeVersion: string | null;
  readonly isEmbeddedLaunch: boolean;
}

const UNAVAILABLE: AppUpdateInfo = {
  isEnabled: false,
  updateId: null,
  channel: null,
  runtimeVersion: null,
  isEmbeddedLaunch: true,
};

/**
 * Reads expo-updates state. Every field is optional at runtime: in Expo Go and
 * in development builds the native updates module is absent or disabled, and
 * accessing its constants can throw instead of returning false.
 *
 * On web, expo-updates only provides a stub module whose "enabled" flag means
 * nothing - a PWA updates by reloading the page - so web always reports
 * unavailable instead of offering a fake update flow.
 */
export function readAppUpdateInfo(): AppUpdateInfo {
  if (Platform.OS === 'web') {
    return UNAVAILABLE;
  }
  try {
    return {
      isEnabled: Updates.isEnabled === true,
      updateId: typeof Updates.updateId === 'string' ? Updates.updateId : null,
      channel: typeof Updates.channel === 'string' ? Updates.channel : null,
      runtimeVersion:
        typeof Updates.runtimeVersion === 'string' ? Updates.runtimeVersion : null,
      isEmbeddedLaunch: Updates.isEmbeddedLaunch === true,
    };
  } catch {
    return UNAVAILABLE;
  }
}

/** True when a newer update exists on the configured update server. */
export async function checkForUpdate(): Promise<boolean> {
  if (!readAppUpdateInfo().isEnabled) {
    return false;
  }
  const result = await Updates.checkForUpdateAsync();
  return result.isAvailable === true;
}

/** Downloads the pending update; rejects when nothing new was downloaded. */
export async function downloadUpdate(): Promise<void> {
  if (!readAppUpdateInfo().isEnabled) {
    throw new Error('Updates are not available in this build.');
  }
  const result = await Updates.fetchUpdateAsync();
  if (result.isNew !== true) {
    throw new Error('The update could not be downloaded. Try again later.');
  }
}

/** Restarts the app into the downloaded update. */
export async function reloadIntoUpdate(): Promise<void> {
  await Updates.reloadAsync();
}
