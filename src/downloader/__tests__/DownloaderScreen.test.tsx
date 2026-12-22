import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import {
  cancelJob,
  checkHealth,
  clearAllJobs,
  clearFinishedJobs,
  listJobs,
  startDownload,
  type DownloadJob,
  type HealthStatus,
} from '@/downloader/api';
import { SettingsProvider } from '@/settings/SettingsProvider';
import { ThemeProvider } from '@/theme/ThemeProvider';

import { DownloaderScreen } from '../DownloaderScreen';

jest.mock('@/downloader/api', () => ({
  ...jest.requireActual('@/downloader/api'),
  checkHealth: jest.fn(),
  listJobs: jest.fn(),
  cancelJob: jest.fn(),
  clearFinishedJobs: jest.fn(),
  clearAllJobs: jest.fn(),
  startDownload: jest.fn(),
}));

const checkHealthMock = checkHealth as jest.MockedFunction<typeof checkHealth>;
const listJobsMock = listJobs as jest.MockedFunction<typeof listJobs>;
const cancelJobMock = cancelJob as jest.MockedFunction<typeof cancelJob>;
const clearFinishedJobsMock = clearFinishedJobs as jest.MockedFunction<typeof clearFinishedJobs>;
const clearAllJobsMock = clearAllJobs as jest.MockedFunction<typeof clearAllJobs>;
const startDownloadMock = startDownload as jest.MockedFunction<typeof startDownload>;

const HEALTH: HealthStatus = {
  ok: true,
  ytDlp: '2026.12.12',
  ffmpeg: true,
  active: 0,
  jobs: 0,
  theme: 'dark',
};

function job(overrides: Partial<DownloadJob> = {}): DownloadJob {
  return {
    id: 'abc123def456',
    url: 'https://youtu.be/x',
    label: 'x',
    quality: 'high',
    state: 'queued',
    percent: 0,
    speed: 0,
    eta: 0,
    statusText: 'Queued',
    path: '',
    files: [],
    error: '',
    elapsed: 0,
    ...overrides,
  };
}

async function renderScreen() {
  await AsyncStorage.clear();
  const rendered = await render(
    <SettingsProvider>
      <ThemeProvider>
        <DownloaderScreen />
      </ThemeProvider>
    </SettingsProvider>,
  );
  await screen.findByRole('header', { name: 'Downloader' });
  return rendered;
}

describe('DownloaderScreen', () => {
  beforeEach(() => {
    checkHealthMock.mockReset();
    listJobsMock.mockReset();
    cancelJobMock.mockReset();
    clearFinishedJobsMock.mockReset();
    clearAllJobsMock.mockReset();
    startDownloadMock.mockReset();
    checkHealthMock.mockResolvedValue(HEALTH);
    listJobsMock.mockResolvedValue([]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the server health chip, tooling and configured base URL', async () => {
    const rendered = await renderScreen();

    expect(await screen.findByText('Online')).toBeTruthy();
    expect(screen.getByText('yt-dlp 2026.12.12')).toBeTruthy();
    expect(screen.getByText('ffmpeg ready')).toBeTruthy();
    expect(screen.getByText('http://127.0.0.1:8081')).toBeTruthy();

    await rendered.unmount();
  });

  it('shows an offline chip with the connection error', async () => {
    checkHealthMock.mockRejectedValue(
      new Error('Cannot reach the downloader server. Check the URL and that FastAPI is running.'),
    );
    const rendered = await renderScreen();

    expect(await screen.findByText('Offline')).toBeTruthy();
    expect(
      screen.getByText(
        'Cannot reach the downloader server. Check the URL and that FastAPI is running.',
      ),
    ).toBeTruthy();

    expect(screen.getByText('Downloader server unreachable')).toBeTruthy();
    expect(checkHealthMock).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(checkHealthMock).toHaveBeenCalledTimes(2));

    await rendered.unmount();
  });

  it('shows the queue loading state before the first response', async () => {
    listJobsMock.mockReturnValue(new Promise(() => undefined));
    const rendered = await renderScreen();

    expect(await screen.findByText('Reading the queue…')).toBeTruthy();

    await rendered.unmount();
  });

  it('shows an empty queue state', async () => {
    const rendered = await renderScreen();

    expect(await screen.findByText('The queue is empty.')).toBeTruthy();

    await rendered.unmount();
  });

  it('renders live job state, progress, speed, ETA, errors and files', async () => {
    listJobsMock.mockResolvedValue([
      job({ id: 'running1', state: 'running', percent: 12.5, speed: 1048576, eta: 42, statusText: 'Downloading' }),
      job({ id: 'error1', state: 'error', percent: 30, statusText: 'Failed', error: 'HTTP Error 404: Not Found' }),
      job({ id: 'done1', state: 'done', percent: 100, statusText: 'Done', files: ['/music/a.mp3'] }),
    ]);
    const rendered = await renderScreen();

    expect(await screen.findByText('RUNNING')).toBeTruthy();
    expect(screen.getByText('13%')).toBeTruthy();
    expect(screen.getByText('1.0 MiB/s')).toBeTruthy();
    expect(screen.getByText('ETA 0:42')).toBeTruthy();
    expect(screen.getByText('ERROR')).toBeTruthy();
    expect(screen.getByText('HTTP Error 404: Not Found')).toBeTruthy();
    expect(screen.getByText('DONE')).toBeTruthy();
    expect(screen.getByText('/music/a.mp3')).toBeTruthy();

    await rendered.unmount();
  });

  it('shows a queue error and retries on demand', async () => {
    listJobsMock.mockRejectedValueOnce(new Error('Downloader server returned HTTP 503.'));
    listJobsMock.mockResolvedValue([]);
    const rendered = await renderScreen();

    expect(await screen.findByText('Downloader server returned HTTP 503.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry queue' }));

    await waitFor(() => expect(screen.getByText('The queue is empty.')).toBeTruthy());

    await rendered.unmount();
  });

  it('cancels every active download and says so', async () => {
    listJobsMock.mockResolvedValue([job({ id: 'running1', state: 'running' })]);
    cancelJobMock.mockResolvedValue(job({ id: 'running1', state: 'cancelled' }));
    const rendered = await renderScreen();

    const cancelButton = await screen.findByRole('button', {
      name: 'Cancel all active downloads',
    });
    expect(screen.getByText('Cancel stops every active download on the server.')).toBeTruthy();

    await fireEvent.press(cancelButton);

    await waitFor(() => expect(cancelJobMock).toHaveBeenCalledWith('http://127.0.0.1:8081', 'running1'));

    await rendered.unmount();
  });

  it('hides the cancel action when no job is active', async () => {
    listJobsMock.mockResolvedValue([job({ state: 'done' })]);
    const rendered = await renderScreen();

    expect(await screen.findByText('DONE')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel all active downloads' })).toBeNull();

    await rendered.unmount();
  });

  it('clears finished jobs', async () => {
    listJobsMock.mockResolvedValue([job({ state: 'done' })]);
    clearFinishedJobsMock.mockResolvedValue(1);
    const rendered = await renderScreen();

    await fireEvent.press(await screen.findByRole('button', { name: 'Clear finished' }));

    await waitFor(() => expect(clearFinishedJobsMock).toHaveBeenCalledWith('http://127.0.0.1:8081'));

    await rendered.unmount();
  });

  it('asks for confirmation before clearing every job', async () => {
    listJobsMock.mockResolvedValue([job()]);
    clearAllJobsMock.mockResolvedValue(1);
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const rendered = await renderScreen();

    await fireEvent.press(await screen.findByRole('button', { name: 'Clear all jobs' }));

    expect(alertSpy).toHaveBeenCalledTimes(1);
    const buttons = alertSpy.mock.calls[0]?.[2] ?? [];
    const destructive = buttons.find((button) => button.style === 'destructive');
    expect(destructive).toBeDefined();

    await act(async () => {
      destructive?.onPress?.();
    });

    await waitFor(() => expect(clearAllJobsMock).toHaveBeenCalledWith('http://127.0.0.1:8081'));

    await rendered.unmount();
  });

  it('refreshes health and jobs on pull-to-refresh', async () => {
    const rendered = await renderScreen();
    await screen.findByText('The queue is empty.');
    expect(listJobsMock).toHaveBeenCalledTimes(1);
    expect(checkHealthMock).toHaveBeenCalledTimes(1);

    await fireEvent(screen.getByTestId('jobs-list'), 'refresh');

    await waitFor(() => expect(listJobsMock).toHaveBeenCalledTimes(2));
    expect(checkHealthMock).toHaveBeenCalledTimes(2);

    await rendered.unmount();
  });

  it('starts a download through the form and refreshes the queue', async () => {
    startDownloadMock.mockResolvedValue(job());
    const rendered = await renderScreen();
    await screen.findByText('The queue is empty.');

    await fireEvent.changeText(screen.getByLabelText('Download URL'), 'https://youtu.be/new');
    await fireEvent.press(screen.getByRole('button', { name: 'Start download' }));

    await waitFor(() =>
      expect(startDownloadMock).toHaveBeenCalledWith(
        'http://127.0.0.1:8081',
        expect.objectContaining({ url: 'https://youtu.be/new' }),
      ),
    );
    await waitFor(() => expect(listJobsMock).toHaveBeenCalledTimes(2));

    await rendered.unmount();
  });
});
