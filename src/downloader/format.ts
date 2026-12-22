const SPEED_UNITS = ['B/s', 'KiB/s', 'MiB/s', 'GiB/s', 'TiB/s'] as const;

/** Whole-number percent, clamped to the bar's 0-100 range. */
export function formatPercent(percent: number): string {
  if (!Number.isFinite(percent)) {
    return '0%';
  }
  return `${Math.round(Math.max(0, Math.min(100, percent)))}%`;
}

/** yt-dlp reports bytes per second; show binary units. */
export function formatSpeed(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) {
    return '0 B/s';
  }

  let value = bytesPerSecond;
  let index = 0;
  while (value >= 1024 && index < SPEED_UNITS.length - 1) {
    value /= 1024;
    index += 1;
  }

  const unit = SPEED_UNITS[index] ?? 'B/s';
  return index === 0 ? `${Math.round(value)} ${unit}` : `${value.toFixed(1)} ${unit}`;
}

/**
 * ETA as a clock. Zero, negative or NaN means the server has no estimate yet,
 * so the field is hidden rather than shown as a fake "0:00".
 */
export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '—';
  }

  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}
