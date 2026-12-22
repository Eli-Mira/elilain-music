import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useLainTheme } from '@/theme/ThemeProvider';

import { type DownloadRequest, type Quality } from './api';
import {
  loadFormPreferences,
  saveFormPreferences,
  type DownloadFormPreferences,
} from './formPreferences';

export const MAX_URL_LENGTH = 2000;

/** How long a changed preference waits before it is written (keystrokes coalesce). */
const PREFERENCES_WRITE_DELAY_MS = 300;

type PreferencesStatus = 'loading' | 'loaded' | 'failed';
type PreferenceField = 'quality' | 'outputDir' | 'embedMetadata' | 'embedThumbnail';

function serializePreferences(preferences: DownloadFormPreferences): string {
  return JSON.stringify({
    quality: preferences.quality,
    outputDir: preferences.outputDir,
    embedMetadata: preferences.embedMetadata,
    embedThumbnail: preferences.embedThumbnail,
  });
}

interface QualityOption {
  readonly value: Quality;
  readonly label: string;
  readonly detail: string;
}

// Matches the Quality descriptions in the desktop engine's model.
const QUALITY_OPTIONS: readonly QualityOption[] = [
  { value: 'low', label: 'Low', detail: 'Opus · ~96 kbps' },
  { value: 'medium', label: 'Medium', detail: 'Opus · ~192 kbps' },
  { value: 'high', label: 'High', detail: 'MP3 · ~320 kbps' },
  { value: 'best', label: 'Best', detail: 'Source codec, highest bitrate' },
  { value: 'lossless', label: 'Lossless', detail: 'FLAC when the source has it' },
];

/** Returns the inline error for the URL field, or undefined when it is valid. */
export function validateDownloadUrl(raw: string): string | undefined {
  const url = raw.trim();
  if (url === '') {
    return 'Paste a URL to download.';
  }
  if (url.length > MAX_URL_LENGTH) {
    return 'URLs are limited to 2000 characters.';
  }
  if (!/^https?:\/\//i.test(url)) {
    return 'Enter an http:// or https:// URL.';
  }
  return undefined;
}

interface DownloadFormProps {
  readonly submitDownload: (request: DownloadRequest) => Promise<void>;
}

export function DownloadForm({ submitDownload }: DownloadFormProps) {
  const { palette } = useLainTheme();
  const [url, setUrl] = useState('');
  const [quality, setQuality] = useState<Quality>('high');
  const [outputDir, setOutputDir] = useState('');
  const [embedMetadata, setEmbedMetadata] = useState(true);
  const [embedThumbnail, setEmbedThumbnail] = useState(true);
  const [urlError, setUrlError] = useState('');
  const [serverError, setServerError] = useState('');
  const [success, setSuccess] = useState('');
  const [pending, setPending] = useState(false);
  const [preferencesStatus, setPreferencesStatus] = useState<PreferencesStatus>('loading');
  const mountedRef = useRef(true);
  const editedFields = useRef(new Set<PreferenceField>());
  const lastPersisted = useRef<string | null>(null);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    mountedRef.current = true;
    void loadFormPreferences()
      .then((preferences) => {
        if (!mountedRef.current) {
          return;
        }
        // Merge instead of overwrite: a field the user already changed while
        // the read was pending keeps the user's value, untouched fields take
        // the stored one.
        if (!editedFields.current.has('quality')) {
          setQuality(preferences.quality);
        }
        if (!editedFields.current.has('outputDir')) {
          setOutputDir(preferences.outputDir);
        }
        if (!editedFields.current.has('embedMetadata')) {
          setEmbedMetadata(preferences.embedMetadata);
        }
        if (!editedFields.current.has('embedThumbnail')) {
          setEmbedThumbnail(preferences.embedThumbnail);
        }
        // Baseline for the write effect: the values that are already stored
        // must not be written back just because hydration re-rendered.
        lastPersisted.current = serializePreferences(preferences);
        setPreferencesStatus('loaded');
      })
      .catch(() => {
        // Unreadable storage: never write defaults over values we could not
        // read, so the stored preferences survive for the next launch.
        if (mountedRef.current) {
          setPreferencesStatus('failed');
        }
      });
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Debounce and serialize preference writes: typing in the output directory
  // must not fire one AsyncStorage write per keystroke. A failed write only
  // loses a convenience default, so it must not surface as a form error.
  useEffect(() => {
    if (preferencesStatus !== 'loaded') {
      return;
    }
    const preferences: DownloadFormPreferences = {
      quality,
      outputDir,
      embedMetadata,
      embedThumbnail,
    };
    const serialized = serializePreferences(preferences);
    if (serialized === lastPersisted.current) {
      return;
    }
    const timer = setTimeout(() => {
      lastPersisted.current = serialized;
      writeQueue.current = writeQueue.current
        .catch(() => undefined)
        .then(() => saveFormPreferences(preferences))
        .catch(() => undefined);
    }, PREFERENCES_WRITE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [preferencesStatus, quality, outputDir, embedMetadata, embedThumbnail]);

  const markEdited = (field: PreferenceField) => {
    editedFields.current.add(field);
  };

  const selectedQuality = QUALITY_OPTIONS.find((option) => option.value === quality) ?? {
    value: 'high',
    label: 'High',
    detail: '',
  };

  const handleSubmit = async () => {
    const validation = validateDownloadUrl(url);
    if (validation !== undefined) {
      setUrlError(validation);
      setSuccess('');
      return;
    }

    setPending(true);
    setUrlError('');
    setServerError('');
    setSuccess('');
    try {
      await submitDownload({
        url: url.trim(),
        quality,
        outputDir: outputDir.trim(),
        embedMetadata,
        embedThumbnail,
      });
      setUrl('');
      setSuccess('Download queued.');
    } catch (caught: unknown) {
      setServerError(
        `Could not start the download: ${caught instanceof Error ? caught.message : 'Unknown error.'}`,
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <View style={styles.form}>
      <Text style={[styles.fieldLabel, { color: palette.text }]}>Download URL</Text>
      <TextInput
        accessibilityLabel="Download URL"
        value={url}
        onChangeText={(value) => {
          setUrl(value);
          setUrlError('');
          setSuccess('');
        }}
        maxLength={MAX_URL_LENGTH}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        placeholder="https://www.youtube.com/watch?v=…"
        placeholderTextColor={palette.textFaint}
        style={[
          styles.input,
          {
            color: palette.text,
            backgroundColor: palette.surfaceAlt,
            borderColor: urlError === '' ? palette.border : palette.err,
          },
        ]}
      />
      {urlError !== '' && (
        <Text accessibilityRole="alert" style={[styles.message, { color: palette.err }]}>
          {urlError}
        </Text>
      )}

      <Text style={[styles.fieldLabel, { color: palette.text }]}>Quality</Text>
      <View accessibilityRole="radiogroup" style={styles.qualityRow}>
        {QUALITY_OPTIONS.map((option) => {
          const selected = option.value === quality;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={`${option.label} quality`}
              accessibilityState={{ checked: selected }}
              onPress={() => {
                markEdited('quality');
                setQuality(option.value);
              }}
              style={[
                styles.qualityChip,
                {
                  backgroundColor: selected ? palette.accent : palette.surfaceAlt,
                  borderColor: selected ? palette.accent : palette.border,
                },
              ]}
            >
              <Text
                style={{
                  color: selected ? palette.accentText : palette.textDim,
                  fontSize: 13,
                  fontWeight: '600',
                }}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.help, { color: palette.textFaint }]}>{selectedQuality.detail}</Text>

      <Text style={[styles.fieldLabel, { color: palette.text }]}>Output directory</Text>
      <TextInput
        accessibilityLabel="Output directory"
        value={outputDir}
        onChangeText={(value) => {
          markEdited('outputDir');
          setOutputDir(value);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Server default"
        placeholderTextColor={palette.textFaint}
        style={[
          styles.input,
          { color: palette.text, backgroundColor: palette.surfaceAlt, borderColor: palette.border },
        ]}
      />
      <Text style={[styles.help, { color: palette.textFaint }]}>
        Optional folder on the server machine.
      </Text>

      <ToggleRow
        label="Embed metadata"
        value={embedMetadata}
        onToggle={() => {
          markEdited('embedMetadata');
          setEmbedMetadata((current) => !current);
        }}
      />
      <ToggleRow
        label="Embed thumbnail"
        value={embedThumbnail}
        onToggle={() => {
          markEdited('embedThumbnail');
          setEmbedThumbnail((current) => !current);
        }}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={pending ? 'Starting download…' : 'Start download'}
        accessibilityState={{ disabled: pending }}
        disabled={pending}
        onPress={() => void handleSubmit()}
        style={({ pressed }) => [
          styles.submit,
          {
            backgroundColor: pressed ? palette.accentPress : palette.accent,
            borderColor: palette.accent,
            opacity: pending ? 0.5 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <Text style={[styles.submitLabel, { color: palette.accentText }]}>
          {pending ? 'Starting download…' : 'Start download'}
        </Text>
      </Pressable>

      {success !== '' && (
        <Text accessibilityLiveRegion="polite" style={[styles.message, { color: palette.ok }]}>
          {success}
        </Text>
      )}
      {serverError !== '' && (
        <Text accessibilityRole="alert" style={[styles.message, { color: palette.err }]}>
          {serverError}
        </Text>
      )}
    </View>
  );
}

interface ToggleRowProps {
  readonly label: string;
  readonly value: boolean;
  readonly onToggle: () => void;
}

function ToggleRow({ label, value, onToggle }: ToggleRowProps) {
  const { palette } = useLainTheme();

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={onToggle}
      style={styles.toggleRow}
    >
      <Text style={{ color: palette.text, fontSize: 15 }}>{label}</Text>
      <View
        style={[
          styles.pill,
          {
            backgroundColor: value ? palette.accent : palette.surfaceAlt,
            borderColor: value ? palette.accent : palette.borderStrong,
          },
        ]}
      >
        <View
          style={[
            styles.knob,
            {
              backgroundColor: value ? palette.accentText : palette.textFaint,
              alignSelf: value ? 'flex-end' : 'flex-start',
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  fieldLabel: { fontSize: 15, fontWeight: '600' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  qualityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  qualityChip: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
  },
  toggleRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pill: {
    width: 48,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    padding: 3,
    justifyContent: 'center',
  },
  knob: { width: 20, height: 20, borderRadius: 10 },
  submit: {
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 4,
  },
  submitLabel: { fontSize: 16, fontWeight: '600' },
  help: { fontSize: 13, lineHeight: 19 },
  message: { fontSize: 14, lineHeight: 21 },
});
