/**
 * Layout math kept pure so portrait, landscape and small phones are testable
 * without a renderer (RNTL cannot compute real layout).
 */

const HORIZONTAL_PADDING = 48;
const ARTWORK_MAX = 220;
const ARTWORK_MIN = 96;

/**
 * Square artwork edge that fits the viewport in both orientations.
 * Width-bound on narrow phones, height-bound in landscape.
 */
export function artworkSize(width: number, height: number): number {
  const byWidth = width - HORIZONTAL_PADDING;
  const byHeight = height * 0.32;
  const fitted = Math.min(ARTWORK_MAX, byWidth, byHeight);
  return Math.round(Math.max(ARTWORK_MIN, fitted));
}
