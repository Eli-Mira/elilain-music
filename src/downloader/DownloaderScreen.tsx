import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSettings } from '@/settings/SettingsProvider';
import { useLainTheme } from '@/theme/ThemeProvider';

import {
  cancelJob,
  checkHealth,
  clearAllJobs,
  clearFinishedJobs,
  startDownload,
  type DownloadJob,
  type DownloadRequest,
  type HealthStatus,
} from './api';
import { DownloadForm } from './DownloadForm';
import { JobCard } from './JobCard';
import { useJobsPolling } from './useJobsPolling';

type HealthState =
  | { readonly status: 'checking' }
  | { readonly status: 'online'; readonly health: HealthStatus }
  | { readonly status: 'offline'; readonly message: string };

function isActive(job: DownloadJob): boolean {
  return job.state === 'running' || job.state === 'queued';
}

export function DownloaderScreen() {
  const { palette } = useLainTheme();
  const { settings } = useSettings();
  const serverUrl = settings.serverUrl;
  const { jobs, hasLoaded, error: jobsError, isRefreshing, refresh } = useJobsPolling(serverUrl);

  const [health, setHealth] = useState<HealthState>({ status: 'checking' });
  const [actionPending, setActionPending] = useState(false);
  const [actionError, setActionError] = useState('');

  const mountedRef = useRef(true);
  const healthSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const runHealthCheck = useCallback(async () => {
    const seq = ++healthSeqRef.current;
    setHealth({ status: 'checking' });
    try {
      const result = await checkHealth(serverUrl);
      if (!mountedRef.current || seq !== healthSeqRef.current) {
        return;
      }
      setHealth({ status: 'online', health: result });
    } catch (caught: unknown) {
      if (!mountedRef.current || seq !== healthSeqRef.current) {
        return;
      }
      setHealth({
        status: 'offline',
        message: caught instanceof Error ? caught.message : 'Health check failed.',
      });
    }
  }, [serverUrl]);

  useEffect(() => {
    void runHealthCheck();
  }, [runHealthCheck]);

  const runAction = useCallback(
    async (action: () => Promise<void>) => {
      setActionPending(true);
      setActionError('');
      try {
        await action();
        await refresh();
      } catch (caught: unknown) {
        if (mountedRef.current) {
          setActionError(caught instanceof Error ? caught.message : 'The action failed.');
        }
      } finally {
        if (mountedRef.current) {
          setActionPending(false);
        }
      }
    },
    [refresh],
  );

  const activeJob = jobs.find(isActive);

  const handleCancel = useCallback(() => {
    if (activeJob === undefined) {
      return;
    }
    void runAction(async () => {
      await cancelJob(serverUrl, activeJob.id);
    });
  }, [activeJob, runAction, serverUrl]);

  const handleClearFinished = useCallback(() => {
    void runAction(async () => {
      await clearFinishedJobs(serverUrl);
    });
  }, [runAction, serverUrl]);

  const handleClearAll = useCallback(() => {
    Alert.alert(
      'Clear the whole queue?',
      'This cancels every active download and removes all job history from the server.',
      [
        { text: 'Keep jobs', style: 'cancel' },
        {
          text: 'Clear all',
          style: 'destructive',
          onPress: () => {
            void runAction(async () => {
              await clearAllJobs(serverUrl);
            });
          },
        },
      ],
    );
  }, [runAction, serverUrl]);

  const handleRefresh = useCallback(() => {
    void runHealthCheck();
    void refresh();
  }, [runHealthCheck, refresh]);

  const handleSubmit = useCallback(
    async (request: DownloadRequest) => {
      await startDownload(serverUrl, request);
      await refresh();
    },
    [refresh, serverUrl],
  );

  const renderJob = useCallback(
    ({ item }: { item: DownloadJob }) => <JobCard job={item} />,
    [],
  );

  const healthColor =
    health.status === 'online' ? palette.ok : health.status === 'offline' ? palette.err : palette.warn;
  const healthLabel =
    health.status === 'online' ? 'Online' : health.status === 'offline' ? 'Offline' : 'Checking…';

  const header = (
    <View style={styles.header}>
      <View style={styles.titleBlock}>
        <Text style={[styles.eyebrow, { color: palette.signal }]}>REMOTE / QUEUE</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
          Downloader
        </Text>
      </View>

      {health.status === 'offline' && (
        <View style={[styles.banner, { backgroundColor: palette.surfaceAlt, borderColor: palette.err }]}>
          <Text accessibilityRole="alert" style={[styles.bannerTitle, { color: palette.err }]}>
            Downloader server unreachable
          </Text>
          <Text style={[styles.bannerText, { color: palette.textDim }]}>
            Queue updates and new downloads stay unavailable until {serverUrl} responds. This is
            the app's connection to your server, not the phone's network.
          </Text>
          <QueueAction label="Try again" onPress={() => void runHealthCheck()} />
        </View>
      )}

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.healthRow}>
          <Text style={[styles.healthChip, { color: healthColor, borderColor: healthColor }]}>
            {healthLabel}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Check server again"
            onPress={() => void runHealthCheck()}
            style={({ pressed }) => [
              styles.smallButton,
              {
                backgroundColor: palette.surfaceAlt,
                borderColor: palette.borderStrong,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={[styles.smallButtonLabel, { color: palette.text }]}>Check again</Text>
          </Pressable>
        </View>

        <Text selectable style={[styles.baseUrl, { color: palette.textDim }]}>
          {serverUrl}
        </Text>

        {health.status === 'online' && (
          <View style={styles.healthDetails}>
            <Text style={[styles.healthDetail, { color: palette.textDim }]}>
              yt-dlp {health.health.ytDlp}
            </Text>
            <Text
              style={[
                styles.healthDetail,
                { color: health.health.ffmpeg ? palette.ok : palette.warn },
              ]}
            >
              ffmpeg {health.health.ffmpeg ? 'ready' : 'missing'}
            </Text>
          </View>
        )}
        {health.status === 'offline' && (
          <Text accessibilityRole="alert" style={[styles.message, { color: palette.err }]}>
            {health.message}
          </Text>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>New download</Text>
        <DownloadForm submitDownload={handleSubmit} />
      </View>

      <View style={styles.queueHeader}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Queue</Text>
        <Text style={[styles.queueCount, { color: palette.textFaint }]}>{jobs.length}</Text>
      </View>

      <View style={styles.actions}>
        {activeJob !== undefined && (
          <QueueAction
            label="Cancel all active downloads"
            disabled={actionPending}
            onPress={handleCancel}
          />
        )}
        <QueueAction
          label="Clear finished"
          disabled={actionPending}
          onPress={handleClearFinished}
        />
        <QueueAction
          label="Clear all jobs"
          destructive
          disabled={actionPending}
          onPress={handleClearAll}
        />
      </View>

      {activeJob !== undefined && (
        <Text style={[styles.help, { color: palette.warn }]}>
          Cancel stops every active download on the server.
        </Text>
      )}

      {actionError !== '' && (
        <Text accessibilityRole="alert" style={[styles.message, { color: palette.err }]}>
          {actionError}
        </Text>
      )}

      {jobsError !== '' && (
        <View style={styles.errorRow}>
          <Text accessibilityRole="alert" style={[styles.message, styles.errorText, { color: palette.err }]}>
            {jobsError}
          </Text>
          <QueueAction label="Retry queue" disabled={actionPending} onPress={() => void refresh()} />
        </View>
      )}
    </View>
  );

  let emptyElement: ReactElement | undefined;
  if (!hasLoaded) {
    emptyElement = (
      <View style={styles.emptyRow}>
        <ActivityIndicator color={palette.accent} />
        <Text style={{ color: palette.textDim }}>Reading the queue…</Text>
      </View>
    );
  } else if (jobs.length === 0 && jobsError === '') {
    emptyElement = <Text style={[styles.empty, { color: palette.textDim }]}>The queue is empty.</Text>;
  }

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: palette.backgroundTop }]}
      edges={['top', 'left', 'right']}
    >
      <FlatList
        testID="jobs-list"
        data={jobs}
        keyExtractor={(job) => job.id}
        renderItem={renderJob}
        ListHeaderComponent={header}
        ListEmptyComponent={emptyElement}
        onRefresh={handleRefresh}
        refreshing={isRefreshing}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      />
    </SafeAreaView>
  );
}

interface QueueActionProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly destructive?: boolean;
}

function QueueAction({ label, onPress, disabled = false, destructive = false }: QueueActionProps) {
  const { palette } = useLainTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        {
          backgroundColor: palette.surfaceAlt,
          borderColor: destructive ? palette.err : palette.borderStrong,
          opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text style={[styles.actionLabel, { color: destructive ? palette.err : palette.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { padding: 24, gap: 16, maxWidth: 760, width: '100%', alignSelf: 'center' },
  header: { gap: 16 },
  titleBlock: { gap: 4 },
  eyebrow: { fontSize: 12, fontFamily: 'monospace', letterSpacing: 1.5 },
  title: { fontSize: 32, lineHeight: 40, fontWeight: '600' },
  card: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 12 },
  banner: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 8 },
  bannerTitle: { fontSize: 15, fontWeight: '600' },
  bannerText: { fontSize: 14, lineHeight: 21 },
  healthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  healthChip: {
    fontSize: 13,
    fontFamily: 'monospace',
    letterSpacing: 1,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  healthDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  healthDetail: { fontSize: 13, fontFamily: 'monospace' },
  baseUrl: { fontSize: 13, fontFamily: 'monospace' },
  smallButton: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  smallButtonLabel: { fontSize: 13, fontWeight: '600' },
  sectionTitle: { fontSize: 18, fontWeight: '600' },
  queueHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  queueCount: { fontSize: 14, fontFamily: 'monospace' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
  },
  actionLabel: { fontSize: 14, fontWeight: '600' },
  help: { fontSize: 13, lineHeight: 19 },
  message: { fontSize: 14, lineHeight: 21 },
  errorRow: { gap: 8 },
  errorText: { flexShrink: 1 },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 16 },
  empty: { paddingVertical: 16, fontSize: 14 },
});
