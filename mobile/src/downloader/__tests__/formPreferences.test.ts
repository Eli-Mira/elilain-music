import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DEFAULT_FORM_PREFERENCES,
  FORM_PREFERENCES_STORAGE_KEY,
  loadFormPreferences,
  parseStoredFormPreferences,
  saveFormPreferences,
} from '../formPreferences';

describe('download form preferences', () => {
  it('parses a fully valid stored object', () => {
    expect(
      parseStoredFormPreferences(
        JSON.stringify({
          quality: 'lossless',
          outputDir: '/music',
          embedMetadata: false,
          embedThumbnail: false,
        }),
      ),
    ).toEqual({
      quality: 'lossless',
      outputDir: '/music',
      embedMetadata: false,
      embedThumbnail: false,
    });
  });

  it('falls back per field on malformed values', () => {
    expect(
      parseStoredFormPreferences(
        JSON.stringify({ quality: 'ultra', outputDir: 3, embedMetadata: 'yes' }),
      ),
    ).toEqual({ ...DEFAULT_FORM_PREFERENCES, embedThumbnail: true });
    expect(parseStoredFormPreferences('not json')).toEqual(DEFAULT_FORM_PREFERENCES);
    expect(parseStoredFormPreferences(null)).toEqual(DEFAULT_FORM_PREFERENCES);
  });

  it('round-trips through AsyncStorage', async () => {
    const preferences = {
      quality: 'best' as const,
      outputDir: '/music',
      embedMetadata: false,
      embedThumbnail: true,
    };
    await saveFormPreferences(preferences);
    expect(await AsyncStorage.getItem(FORM_PREFERENCES_STORAGE_KEY)).toBe(
      JSON.stringify(preferences),
    );
    expect(await loadFormPreferences()).toEqual(preferences);
  });
});
