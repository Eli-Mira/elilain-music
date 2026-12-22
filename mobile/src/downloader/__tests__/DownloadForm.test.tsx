import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { SettingsProvider } from '@/settings/SettingsProvider';
import { ThemeProvider } from '@/theme/ThemeProvider';

import type { DownloadRequest } from '../api';
import { DownloadForm } from '../DownloadForm';
import * as formPreferences from '../formPreferences';
import { FORM_PREFERENCES_STORAGE_KEY } from '../formPreferences';

async function renderForm(submitDownload: (request: DownloadRequest) => Promise<void>) {
  const rendered = await render(
    <SettingsProvider>
      <ThemeProvider>
        <DownloadForm submitDownload={submitDownload} />
      </ThemeProvider>
    </SettingsProvider>,
  );
  await screen.findByLabelText('Download URL');
  return rendered;
}

function deferred() {
  let resolve!: () => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('DownloadForm', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('submits a valid URL with the default options', async () => {
    const submit = jest.fn(async (_request: DownloadRequest) => undefined);
    const rendered = await renderForm(submit);

    await fireEvent.changeText(
      screen.getByLabelText('Download URL'),
      '  https://youtu.be/abc  ',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Start download' }));

    await waitFor(() =>
      expect(submit).toHaveBeenCalledWith({
        url: 'https://youtu.be/abc',
        quality: 'high',
        outputDir: '',
        embedMetadata: true,
        embedThumbnail: true,
      }),
    );
    expect(screen.getByText('Download queued.')).toBeTruthy();
    expect(screen.getByLabelText('Download URL').props.value).toBe('');

    await rendered.unmount();
  });

  it('rejects an empty URL without calling the server', async () => {
    const submit = jest.fn(async () => undefined);
    const rendered = await renderForm(submit);

    await fireEvent.press(screen.getByRole('button', { name: 'Start download' }));

    expect(screen.getByText('Paste a URL to download.')).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();

    await rendered.unmount();
  });

  it('rejects a URL longer than 2000 characters', async () => {
    const submit = jest.fn(async () => undefined);
    const rendered = await renderForm(submit);
    const longUrl = `https://example.com/${'a'.repeat(2000)}`;

    await fireEvent.changeText(screen.getByLabelText('Download URL'), longUrl);
    await fireEvent.press(screen.getByRole('button', { name: 'Start download' }));

    expect(screen.getByText('URLs are limited to 2000 characters.')).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();

    await rendered.unmount();
  });

  it('rejects a URL without an http or https scheme', async () => {
    const submit = jest.fn(async () => undefined);
    const rendered = await renderForm(submit);

    await fireEvent.changeText(screen.getByLabelText('Download URL'), 'youtu.be/abc');
    await fireEvent.press(screen.getByRole('button', { name: 'Start download' }));

    expect(screen.getByText('Enter an http:// or https:// URL.')).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();

    await rendered.unmount();
  });

  it('sends the selected quality, trimmed output directory and toggles', async () => {
    const submit = jest.fn(async () => undefined);
    const rendered = await renderForm(submit);

    await fireEvent.changeText(screen.getByLabelText('Download URL'), 'https://youtu.be/a');
    await fireEvent.press(screen.getByRole('radio', { name: 'Lossless quality' }));
    await fireEvent.changeText(screen.getByLabelText('Output directory'), '  /music  ');
    await fireEvent.press(screen.getByRole('switch', { name: 'Embed metadata' }));
    await fireEvent.press(screen.getByRole('switch', { name: 'Embed thumbnail' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start download' }));

    await waitFor(() =>
      expect(submit).toHaveBeenCalledWith({
        url: 'https://youtu.be/a',
        quality: 'lossless',
        outputDir: '/music',
        embedMetadata: false,
        embedThumbnail: false,
      }),
    );

    await rendered.unmount();
  });

  it('disables the button and shows progress while the request is pending', async () => {
    const pending = deferred();
    const submit = jest.fn(() => pending.promise);
    const rendered = await renderForm(submit);

    await fireEvent.changeText(screen.getByLabelText('Download URL'), 'https://youtu.be/a');
    await fireEvent.press(screen.getByRole('button', { name: 'Start download' }));

    const button = screen.getByRole('button', { name: 'Starting download…' });
    expect(button.props.accessibilityState).toEqual({ disabled: true });
    expect(submit).toHaveBeenCalledTimes(1);

    pending.resolve();
    await waitFor(() => expect(screen.getByText('Download queued.')).toBeTruthy());

    await rendered.unmount();
  });

  it('shows the server error and keeps the URL for a retry', async () => {
    const submit = jest.fn(async () => {
      throw new Error('Downloader server returned HTTP 422.');
    });
    const rendered = await renderForm(submit);

    await fireEvent.changeText(screen.getByLabelText('Download URL'), 'https://youtu.be/a');
    await fireEvent.press(screen.getByRole('button', { name: 'Start download' }));

    await waitFor(() =>
      expect(
        screen.getByText('Could not start the download: Downloader server returned HTTP 422.'),
      ).toBeTruthy(),
    );
    expect(screen.getByLabelText('Download URL').props.value).toBe('https://youtu.be/a');

    await rendered.unmount();
  });

  it('restores the last used options and persists changes', async () => {
    await AsyncStorage.setItem(
      FORM_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        quality: 'lossless',
        outputDir: '/music',
        embedMetadata: false,
        embedThumbnail: false,
      }),
    );
    const submit = jest.fn(async () => undefined);
    const rendered = await renderForm(submit);

    await waitFor(() =>
      expect(
        screen.getByRole('radio', { name: 'Lossless quality' }).props.accessibilityState,
      ).toMatchObject({ checked: true }),
    );
    expect(screen.getByLabelText('Output directory').props.value).toBe('/music');
    expect(
      screen.getByRole('switch', { name: 'Embed metadata' }).props.accessibilityState,
    ).toMatchObject({ checked: false });

    await fireEvent.press(screen.getByRole('radio', { name: 'Low quality' }));
    await waitFor(() =>
      expect(AsyncStorage.setItem).toHaveBeenLastCalledWith(
        FORM_PREFERENCES_STORAGE_KEY,
        expect.stringContaining('"quality":"low"'),
      ),
    );

    await rendered.unmount();
  });

  it('keeps edits made while stored preferences are still loading', async () => {
    const gate = deferred();
    const load = jest
      .spyOn(formPreferences, 'loadFormPreferences')
      .mockImplementationOnce(async () => {
        await gate.promise;
        return { quality: 'low', outputDir: '/stored', embedMetadata: false, embedThumbnail: false };
      });
    const rendered = await renderForm(jest.fn(async () => undefined));

    await fireEvent.changeText(screen.getByLabelText('Output directory'), '/edited');
    gate.resolve();

    await waitFor(() =>
      expect(
        screen.getByRole('radio', { name: 'Low quality' }).props.accessibilityState,
      ).toMatchObject({ checked: true }),
    );
    // The edited field keeps the user's value; untouched fields take the stored ones.
    expect(screen.getByLabelText('Output directory').props.value).toBe('/edited');
    expect(
      screen.getByRole('switch', { name: 'Embed metadata' }).props.accessibilityState,
    ).toMatchObject({ checked: false });
    load.mockRestore();
    await rendered.unmount();
  });

  it('does not overwrite stored preferences when loading them fails', async () => {
    const setItem = AsyncStorage.setItem as jest.Mock;
    setItem.mockClear();
    const load = jest
      .spyOn(formPreferences, 'loadFormPreferences')
      .mockRejectedValueOnce(new Error('unreadable'));
    const rendered = await renderForm(jest.fn(async () => undefined));

    await waitFor(() => expect(load).toHaveBeenCalled());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    expect(setItem).not.toHaveBeenCalled();
    load.mockRestore();
    await rendered.unmount();
  });

  it('does not write just-loaded preferences straight back', async () => {
    await AsyncStorage.setItem(
      FORM_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        quality: 'lossless',
        outputDir: '/music',
        embedMetadata: true,
        embedThumbnail: true,
      }),
    );
    const setItem = AsyncStorage.setItem as jest.Mock;
    setItem.mockClear();
    const rendered = await renderForm(jest.fn(async () => undefined));

    await waitFor(() => expect(screen.getByLabelText('Output directory').props.value).toBe('/music'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    expect(setItem).not.toHaveBeenCalled();
    await rendered.unmount();
  });

  it('coalesces rapid output directory edits into one write', async () => {
    await AsyncStorage.setItem(
      FORM_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        quality: 'high',
        outputDir: '/stored',
        embedMetadata: true,
        embedThumbnail: true,
      }),
    );
    const rendered = await renderForm(jest.fn(async () => undefined));
    await waitFor(() => expect(screen.getByLabelText('Output directory').props.value).toBe('/stored'));
    const setItem = AsyncStorage.setItem as jest.Mock;
    setItem.mockClear();

    await fireEvent.changeText(screen.getByLabelText('Output directory'), '/a');
    await fireEvent.changeText(screen.getByLabelText('Output directory'), '/ab');
    await fireEvent.changeText(screen.getByLabelText('Output directory'), '/abc');

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    const writes = setItem.mock.calls.filter(([key]) => key === FORM_PREFERENCES_STORAGE_KEY);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.[1]).toContain('"outputDir":"/abc"');
    await rendered.unmount();
  });
});
