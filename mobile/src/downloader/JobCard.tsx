import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';

import { useLainTheme } from '@/theme/ThemeProvider';

import type { DownloadJob } from './api';
import { copyText } from './clipboard';
import { formatEta, formatPercent, formatSpeed } from './format';

interface JobCardProps {
  readonly job: DownloadJob;
}

/** How long the "copied" confirmation stays visible before it resets. */
const COPY_CONFIRMATION_MS = 2000;

export function JobCard({ job }: JobCardProps) {
  const { palette } = useLainTheme();
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const title = job.label !== '' ? job.label : job.url;
  const percent = Math.max(0, Math.min(100, job.percent));
  const stateColor =
    job.state === 'running'
      ? palette.accent
      : job.state === 'done'
        ? palette.ok
        : job.state === 'error'
          ? palette.err
          : job.state === 'cancelled'
            ? palette.warn
            : palette.textDim;
  const showProgress = job.state === 'running' || job.percent > 0;

  useEffect(
    () => () => {
      if (copyTimer.current !== null) {
        clearTimeout(copyTimer.current);
      }
    },
    [],
  );

  const copyFile = (file: string) => {
    copyText(file);
    setCopiedFile(file);
    // The visible note can be missed by a screen reader (and does not change
    // when the same path is copied twice), so announce every copy explicitly.
    AccessibilityInfo.announceForAccessibility('Copied path to clipboard.');
    if (copyTimer.current !== null) {
      clearTimeout(copyTimer.current);
    }
    copyTimer.current = setTimeout(() => setCopiedFile(null), COPY_CONFIRMATION_MS);
  };

  return (
    <View
      style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      <View style={styles.headerRow}>
        <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
          {title}
        </Text>
        <Text style={[styles.state, { color: stateColor, borderColor: stateColor }]}>
          {job.state.toUpperCase()}
        </Text>
      </View>
      <Text numberOfLines={1} style={[styles.url, { color: palette.textFaint }]}>
        {job.url}
      </Text>
      <Text style={[styles.status, { color: palette.textDim }]}>
        {job.statusText} · {job.quality}
      </Text>

      {showProgress && (
        <>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={`Download progress for ${title}`}
            accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
            style={[styles.track, { backgroundColor: palette.track }]}
          >
            <View
              style={[styles.fill, { width: `${percent}%`, backgroundColor: stateColor }]}
            />
          </View>
          <View style={styles.metaRow}>
            <Text style={[styles.meta, { color: palette.textDim }]}>
              {formatPercent(job.percent)}
            </Text>
            {job.state === 'running' && (
              <>
                <Text style={[styles.meta, { color: palette.textDim }]}>
                  {formatSpeed(job.speed)}
                </Text>
                <Text style={[styles.meta, { color: palette.textDim }]}>
                  ETA {formatEta(job.eta)}
                </Text>
              </>
            )}
          </View>
        </>
      )}

      {job.error !== '' && (
        <Text accessibilityRole="alert" style={[styles.error, { color: palette.err }]}>
          {job.error}
        </Text>
      )}

      {job.files.length > 0 && (
        <View style={styles.files}>
          {job.files.map((file) => (
            <View key={file} style={styles.fileRow}>
              <Text numberOfLines={2} style={[styles.file, { color: palette.textDim }]}>
                {file}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Copy path ${file}`}
                onPress={() => copyFile(file)}
                style={styles.copyButton}
              >
                <Ionicons name="copy-outline" size={18} color={palette.textDim} />
              </Pressable>
            </View>
          ))}
          {copiedFile !== null && (
            <Text accessibilityLiveRegion="polite" style={[styles.copyNote, { color: palette.ok }]}>
              Copied path to clipboard.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 16, fontWeight: '600' },
  state: {
    fontSize: 11,
    fontFamily: 'monospace',
    letterSpacing: 1,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  url: { fontSize: 12, fontFamily: 'monospace' },
  status: { fontSize: 14 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  meta: { fontSize: 12, fontFamily: 'monospace' },
  error: { fontSize: 13, lineHeight: 19 },
  files: { gap: 2 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  file: { flex: 1, fontSize: 12, fontFamily: 'monospace' },
  copyButton: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  copyNote: { fontSize: 12 },
});
