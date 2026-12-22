import { artworkSize } from '../layout';

describe('artworkSize', () => {
  it('fits a 375px portrait phone', () => {
    expect(artworkSize(375, 667)).toBe(213);
  });

  it('shrinks in landscape where height is the constraint', () => {
    expect(artworkSize(667, 375)).toBe(120);
  });

  it('never exceeds the maximum on a tablet', () => {
    expect(artworkSize(1024, 1366)).toBe(220);
  });

  it('keeps a usable minimum on a very small screen', () => {
    expect(artworkSize(240, 320)).toBe(102);
    expect(artworkSize(100, 100)).toBe(96);
  });
});
