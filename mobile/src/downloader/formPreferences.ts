import AsyncStorage from '@react-native-async-storage/async-storage';

import { QUALITIES, type Quality } from './api';

export const FORM_PREFERENCES_STORAGE_KEY = '@elilain/download-form';

/** Last-used download form values, so a repeat download needs no re-entry. */
export interface DownloadFormPreferences {
  readonly quality: Quality;
  readonly outputDir: string;
  readonly embedMetadata: boolean;
  readonly embedThumbnail: boolean;
}

export const DEFAULT_FORM_PREFERENCES: DownloadFormPreferences = {
  quality: 'high',
  outputDir: '',
  embedMetadata: true,
  embedThumbnail: true,
};

function isQuality(value: unknown): value is Quality {
  return typeof value === 'string' && (QUALITIES as readonly string[]).includes(value);
}

/** Runtime-validates the stored blob field by field; bad fields use defaults. */
export function parseStoredFormPreferences(raw: string | null): DownloadFormPreferences {
  if (raw === null) {
    return DEFAULT_FORM_PREFERENCES;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) {
      return DEFAULT_FORM_PREFERENCES;
    }
    const candidate = value as Record<string, unknown>;
    return {
      quality: isQuality(candidate.quality) ? candidate.quality : DEFAULT_FORM_PREFERENCES.quality,
      outputDir:
        typeof candidate.outputDir === 'string'
          ? candidate.outputDir
          : DEFAULT_FORM_PREFERENCES.outputDir,
      embedMetadata:
        typeof candidate.embedMetadata === 'boolean'
          ? candidate.embedMetadata
          : DEFAULT_FORM_PREFERENCES.embedMetadata,
      embedThumbnail:
        typeof candidate.embedThumbnail === 'boolean'
          ? candidate.embedThumbnail
          : DEFAULT_FORM_PREFERENCES.embedThumbnail,
    };
  } catch {
    return DEFAULT_FORM_PREFERENCES;
  }
}

export async function loadFormPreferences(): Promise<DownloadFormPreferences> {
  return parseStoredFormPreferences(await AsyncStorage.getItem(FORM_PREFERENCES_STORAGE_KEY));
}

export async function saveFormPreferences(
  preferences: DownloadFormPreferences,
): Promise<void> {
  await AsyncStorage.setItem(FORM_PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
}
