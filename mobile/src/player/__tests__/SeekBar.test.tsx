import { fireEvent, render, screen } from '@testing-library/react-native';

import { SeekBar } from '../SeekBar';

jest.mock('@/theme/ThemeProvider', () => {
  const { getPalette } = jest.requireActual('@/theme/palette');
  return {
    useLainTheme: () => ({ palette: getPalette('dark'), setThemeMode: jest.fn() }),
  };
});

describe('SeekBar', () => {
  it('exposes the position as an accessible adjustable value', async () => {
    const rendered = await render(
      <SeekBar positionMs={65_000} durationMs={245_000} onSeek={jest.fn()} />,
    );

    const bar = screen.getByRole('adjustable');
    expect(bar.props.accessibilityValue).toEqual({
      min: 0,
      max: 245_000,
      now: 65_000,
      text: '1:05 of 4:05',
    });
    await rendered.unmount();
  });

  it('seeks by tapping the track at the pressed fraction', async () => {
    const onSeek = jest.fn();
    const rendered = await render(
      <SeekBar positionMs={0} durationMs={200_000} onSeek={onSeek} />,
    );
    const bar = screen.getByRole('adjustable');

    await fireEvent(bar, 'layout', { nativeEvent: { layout: { width: 200, height: 48 } } });
    await fireEvent.press(bar, { nativeEvent: { locationX: 50 } });

    expect(onSeek).toHaveBeenCalledWith(50_000);
    await rendered.unmount();
  });

  it('ignores taps before layout is known', async () => {
    const onSeek = jest.fn();
    const rendered = await render(
      <SeekBar positionMs={0} durationMs={200_000} onSeek={onSeek} />,
    );
    await fireEvent.press(screen.getByRole('adjustable'), {
      nativeEvent: { locationX: 50 },
    });
    expect(onSeek).not.toHaveBeenCalled();
    await rendered.unmount();
  });

  it('supports screen-reader increment and decrement actions', async () => {
    const onSeek = jest.fn();
    const rendered = await render(
      <SeekBar positionMs={60_000} durationMs={200_000} onSeek={onSeek} />,
    );
    const bar = screen.getByRole('adjustable');

    await fireEvent(bar, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onSeek).toHaveBeenLastCalledWith(70_000);

    await fireEvent(bar, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onSeek).toHaveBeenLastCalledWith(50_000);
    await rendered.unmount();
  });

  it('clamps to the duration bounds', async () => {
    const onSeek = jest.fn();
    const rendered = await render(
      <SeekBar positionMs={195_000} durationMs={200_000} onSeek={onSeek} />,
    );

    await fireEvent(screen.getByRole('adjustable'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(onSeek).toHaveBeenLastCalledWith(200_000);
    await rendered.unmount();
  });
});
