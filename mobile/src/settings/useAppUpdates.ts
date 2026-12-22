import { useCallback, useEffect, useRef, useState } from 'react';

import {
  checkForUpdate,
  downloadUpdate,
  readAppUpdateInfo,
  reloadIntoUpdate,
  type AppUpdateInfo,
} from './appUpdates';

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'up-to-date'
  | 'available'
  | 'ready'
  | 'error'
  | 'unavailable';

export interface AppUpdatesState {
  readonly info: AppUpdateInfo;
  readonly status: UpdateStatus;
  readonly error: string;
  readonly check: () => Promise<void>;
  readonly download: () => Promise<void>;
  readonly reload: () => Promise<void>;
}

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof Error && caught.message !== '' ? caught.message : fallback;
}

/**
 * Drives the in-app updater. The launch check configured in app.json
 * (`checkAutomatically: ON_LOAD`) is native; a silent JS-side check on mount
 * only surfaces an available update and never reports its own failures,
 * because the native check already retries on the next launch.
 */
export function useAppUpdates(): AppUpdatesState {
  const [info] = useState<AppUpdateInfo>(readAppUpdateInfo);
  const [status, setStatus] = useState<UpdateStatus>(
    info.isEnabled ? 'idle' : 'unavailable',
  );
  const [error, setError] = useState('');
  const mounted = useRef(true);
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!info.isEnabled) {
      return;
    }
    let active = true;
    // The launch check shares the in-flight guard with the manual actions so a
    // tap during startup cannot run a second check or download concurrently.
    inFlight.current = true;
    void checkForUpdate()
      .then((available) => {
        if (active && available) {
          setStatus((current) => (current === 'idle' ? 'available' : current));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) {
          inFlight.current = false;
        }
      });
    return () => {
      active = false;
      inFlight.current = false;
    };
  }, [info.isEnabled]);

  const check = useCallback(async () => {
    if (!info.isEnabled || inFlight.current) {
      return;
    }
    inFlight.current = true;
    setError('');
    setStatus('checking');
    try {
      const available = await checkForUpdate();
      if (mounted.current) {
        setStatus(available ? 'available' : 'up-to-date');
      }
    } catch (caught: unknown) {
      if (mounted.current) {
        setStatus('error');
        setError(messageOf(caught, 'Could not check for updates.'));
      }
    } finally {
      inFlight.current = false;
    }
  }, [info.isEnabled]);

  const download = useCallback(async () => {
    if (!info.isEnabled || inFlight.current) {
      return;
    }
    inFlight.current = true;
    setError('');
    setStatus('downloading');
    try {
      await downloadUpdate();
      if (mounted.current) {
        setStatus('ready');
      }
    } catch (caught: unknown) {
      if (mounted.current) {
        setStatus('error');
        setError(messageOf(caught, 'Could not download the update.'));
      }
    } finally {
      inFlight.current = false;
    }
  }, [info.isEnabled]);

  const reload = useCallback(async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    try {
      await reloadIntoUpdate();
    } catch (caught: unknown) {
      if (mounted.current) {
        setStatus('error');
        setError(messageOf(caught, 'Could not restart into the update.'));
      }
    } finally {
      inFlight.current = false;
    }
  }, []);

  return { info, status, error, check, download, reload };
}
