import { formatEta, formatPercent, formatSpeed } from '../format';

describe('downloader formatting', () => {
  it('rounds percentages to whole numbers and never shows negative progress', () => {
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(12.5)).toBe('13%');
    expect(formatPercent(100)).toBe('100%');
    expect(formatPercent(-3)).toBe('0%');
    expect(formatPercent(Number.NaN)).toBe('0%');
  });

  it('formats transfer speeds with binary units', () => {
    expect(formatSpeed(0)).toBe('0 B/s');
    expect(formatSpeed(512)).toBe('512 B/s');
    expect(formatSpeed(1024)).toBe('1.0 KiB/s');
    expect(formatSpeed(1048576)).toBe('1.0 MiB/s');
    expect(formatSpeed(1572864)).toBe('1.5 MiB/s');
    expect(formatSpeed(1073741824)).toBe('1.0 GiB/s');
    expect(formatSpeed(-5)).toBe('0 B/s');
  });

  it('formats ETA as a clock and hides unknown values', () => {
    expect(formatEta(0)).toBe('—');
    expect(formatEta(-1)).toBe('—');
    expect(formatEta(Number.NaN)).toBe('—');
    expect(formatEta(5)).toBe('0:05');
    expect(formatEta(65)).toBe('1:05');
    expect(formatEta(3725)).toBe('1:02:05');
  });
});
