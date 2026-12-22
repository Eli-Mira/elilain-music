import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { ActionButton } from '@/components/ActionButton';
import { Screen } from '@/components/Screen';
import { checkHealth, type HealthStatus } from '@/downloader/api';
import { useSettings } from '@/settings/SettingsProvider';
import { useLainTheme } from '@/theme/ThemeProvider';

import { serverUrlWarning } from './networkPolicy';
import { normalizeServerUrl } from './store';
import { useAppUpdates } from './useAppUpdates';

type HealthState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'online'; health: HealthStatus }
  | { status: 'error'; message: string };

export function SettingsScreen() {
  const { palette, setThemeMode } = useLainTheme();
  const { settings, setServerUrl } = useSettings();
  const updates = useAppUpdates();
  const [serverUrl, setServerUrlField] = useState(settings.serverUrl);
  const [fieldError, setFieldError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [health, setHealth] = useState<HealthState>({ status: 'idle' });
  const urlWarning = serverUrlWarning(serverUrl);

  useEffect(() => {
    setServerUrlField(settings.serverUrl);
  }, [settings.serverUrl]);

  const validateUrl = () => {
    try {
      return normalizeServerUrl(serverUrl);
    } catch (error: unknown) {
      const validationMessage =
        error instanceof Error
          ? error.message
          : 'Enter a valid http:// or https:// server URL.';
      setFieldError(validationMessage);
      return undefined;
    }
  };

  const handleSave = async () => {
    const validUrl = validateUrl();
    if (validUrl === undefined) {
      return;
    }

    setSaving(true);
    setMessage('');
    try {
      await setServerUrl(validUrl);
      setServerUrlField(validUrl);
      setFieldError('');
      setMessage('Settings saved.');
    } catch {
      setMessage('Settings could not be saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleHealthCheck = async () => {
    const validUrl = validateUrl();
    if (validUrl === undefined) {
      return;
    }

    setHealth({ status: 'checking' });
    try {
      const result = await checkHealth(validUrl);
      setHealth({ status: 'online', health: result });
    } catch (error: unknown) {
      setHealth({
        status: 'error',
        message: error instanceof Error ? error.message : 'Health check failed.',
      });
    }
  };

  const toggleTheme = async () => {
    const nextMode = palette.mode === 'dark' ? 'light' : 'dark';
    await setThemeMode(nextMode);
  };

  return (
    <Screen eyebrow="LOCAL / CONNECTION" title="Settings">
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.label, { color: palette.text }]}>Downloader server URL</Text>
        <TextInput
          accessibilityLabel="Downloader server URL"
          value={serverUrl}
          onChangeText={(value) => {
            setServerUrlField(value);
            setFieldError('');
            setHealth({ status: 'idle' });
          }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="http://127.0.0.1:8081"
          placeholderTextColor={palette.textFaint}
          style={[
            styles.input,
            {
              color: palette.text,
              backgroundColor: palette.surfaceAlt,
              borderColor: fieldError === '' ? palette.border : palette.err,
            },
          ]}
        />
        <Text style={[styles.help, { color: palette.textDim }]}>
          {Platform.OS === 'web'
            ? 'On the web app use the address you opened it from, e.g. http://192.168.1.20:8081.'
            : 'Use your own FastAPI server. Android emulator: http://10.0.2.2:8081.'}
        </Text>
        {fieldError !== '' && (
          <Text accessibilityRole="alert" style={[styles.error, { color: palette.err }]}>
            {fieldError}
          </Text>
        )}
        {fieldError === '' && urlWarning !== null && (
          <Text style={[styles.help, { color: palette.warn }]}>{urlWarning}</Text>
        )}
        <View style={styles.actions}>
          <ActionButton label="Save settings" onPress={handleSave} disabled={saving} />
          <ActionButton
            label="Check server health"
            onPress={handleHealthCheck}
            disabled={health.status === 'checking'}
            secondary
          />
        </View>
        {message !== '' && (
          <Text accessibilityLiveRegion="polite" style={[styles.help, { color: palette.ok }]}>
            {message}
          </Text>
        )}
        {health.status === 'checking' && (
          <Text accessibilityLiveRegion="polite" style={{ color: palette.textDim }}>
            Checking server…
          </Text>
        )}
        {health.status === 'online' && (
          <Text accessibilityLiveRegion="polite" style={[styles.help, { color: palette.ok }]}>
            Server online · yt-dlp {health.health.ytDlp} · ffmpeg{' '}
            {health.health.ffmpeg ? 'ready' : 'missing'} · {health.health.jobs} jobs
          </Text>
        )}
        {health.status === 'error' && (
          <Text accessibilityRole="alert" style={[styles.error, { color: palette.err }]}>
            {health.message}
          </Text>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.label, { color: palette.text }]}>Appearance</Text>
        <Text style={[styles.help, { color: palette.textDim }]}>
          Current theme: {palette.mode}. Saved on this device.
        </Text>
        <ActionButton
          label={`Use ${palette.mode === 'dark' ? 'light' : 'dark'} theme`}
          onPress={() => void toggleTheme()}
          secondary
        />
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.label, { color: palette.text }]}>App updates</Text>

        {updates.status === 'unavailable' ? (
          <Text style={[styles.help, { color: palette.textDim }]}>
            {Platform.OS === 'web'
              ? 'In the browser app, updates arrive when the page reloads. Redeploying the web build publishes a new version.'
              : "Over-the-air updates are unavailable in this build. Expo Go and development builds don't include expo-updates; install a release build to receive updates."}
          </Text>
        ) : (
          <>
            <Text style={[styles.help, { color: palette.textDim }]}>
              {updates.info.isEmbeddedLaunch || updates.info.updateId === null
                ? 'Running the build embedded in the app.'
                : `Update ${updates.info.updateId.slice(0, 8)}`}
              {updates.info.channel === null ? '' : ` · channel ${updates.info.channel}`}
              {updates.info.runtimeVersion === null
                ? ''
                : ` · runtime ${updates.info.runtimeVersion}`}
            </Text>

            {updates.status === 'checking' && (
              <Text accessibilityLiveRegion="polite" style={{ color: palette.textDim }}>
                Checking for updates…
              </Text>
            )}
            {updates.status === 'downloading' && (
              <Text accessibilityLiveRegion="polite" style={{ color: palette.textDim }}>
                Downloading update…
              </Text>
            )}
            {updates.status === 'up-to-date' && (
              <Text accessibilityLiveRegion="polite" style={[styles.help, { color: palette.ok }]}>
                You&apos;re on the latest update.
              </Text>
            )}
            {updates.status === 'available' && (
              <Text accessibilityLiveRegion="polite" style={[styles.help, { color: palette.warn }]}>
                An update is available.
              </Text>
            )}
            {updates.status === 'ready' && (
              <Text accessibilityLiveRegion="polite" style={[styles.help, { color: palette.ok }]}>
                Update downloaded. Reload to apply it.
              </Text>
            )}
            {updates.status === 'error' && (
              <Text accessibilityRole="alert" style={[styles.error, { color: palette.err }]}>
                {updates.error}
              </Text>
            )}

            {updates.status === 'ready' ? (
              <ActionButton label="Reload to apply update" onPress={() => void updates.reload()} />
            ) : updates.status === 'available' ? (
              <ActionButton label="Download update" onPress={() => void updates.download()} />
            ) : (
              <ActionButton
                label={updates.status === 'checking' ? 'Checking for updates…' : 'Check for updates'}
                onPress={() => void updates.check()}
                disabled={updates.status === 'checking' || updates.status === 'downloading'}
                secondary
              />
            )}

            <Text style={[styles.help, { color: palette.textFaint }]}>
              Updates replace JavaScript and assets only. Native changes (a new module, permission
              or SDK version) still need a new APK.
            </Text>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 12 },
  label: { fontSize: 16, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, fontSize: 16 },
  help: { fontSize: 14, lineHeight: 21 },
  error: { fontSize: 14, lineHeight: 21 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
