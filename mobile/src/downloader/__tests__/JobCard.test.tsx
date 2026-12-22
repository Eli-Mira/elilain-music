import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { DownloadJob } from '../api';
import { copyText } from '../clipboard';
import { JobCard } from '../JobCard';

jest.mock('../clipboard', () => ({ copyText: jest.fn() }));

jest.mock('@/theme/ThemeProvider', () => {
  const { getPalette } = jest.requireActual('@/theme/palette');
  return {
    useLainTheme: () => ({ palette: getPalette('dark'), setThemeMode: jest.fn() }),
  };
});

const copyTextMock = copyText as jest.Mock;

function job(overrides: Partial<DownloadJob> = {}): DownloadJob {
  return {
    id: 'job1',
    url: 'https://youtu.be/x',
    label: 'x',
    quality: 'high',
    state: 'done',
    percent: 100,
    speed: 0,
    eta: 0,
    statusText: 'Done',
    path: '/music',
    files: [],
    error: '',
    elapsed: 4,
    ...overrides,
  };
}

describe('JobCard', () => {
  beforeEach(() => {
    copyTextMock.mockReset();
  });

  it('copies a finished file path and confirms it', async () => {
    const rendered = await render(<JobCard job={job({ files: ['/music/a.mp3', '/music/b.mp3'] })} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Copy path /music/a.mp3' }));

    expect(copyTextMock).toHaveBeenCalledWith('/music/a.mp3');
    expect(screen.getByText('Copied path to clipboard.')).toBeTruthy();
    await rendered.unmount();
  });

  it('offers no copy action for a job without files', async () => {
    const rendered = await render(<JobCard job={job({ state: 'running', files: [] })} />);

    expect(screen.queryByRole('button', { name: /Copy path/ })).toBeNull();
    await rendered.unmount();
  });

  it('resets the copy confirmation after a moment and announces each copy', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      const rendered = await render(<JobCard job={job({ files: ['/music/a.mp3'] })} />);

      await fireEvent.press(screen.getByRole('button', { name: 'Copy path /music/a.mp3' }));
      expect(screen.getByText('Copied path to clipboard.')).toBeTruthy();
      expect(announce).toHaveBeenCalledWith('Copied path to clipboard.');

      await waitFor(() => expect(screen.queryByText('Copied path to clipboard.')).toBeNull(), {
        timeout: 3000,
      });
      await rendered.unmount();
    } finally {
      announce.mockRestore();
    }
  });
});
