import { describe, expect, it } from 'vitest';
import { reliefZ, sampleRGB } from './relief';

const R = { top: 300, back: 650, detail: 0.1 };

describe('rilievo inventato', () => {
  it('fuori dalla colonna lo sfondo è lontano; dentro la colonna è davanti', () => {
    expect(reliefZ(0, 0, 0.5, R)).toBe(-650);
    expect(reliefZ(1, 1, 0.5, R)).toBe(300);
    expect(reliefZ(0.5, 1, 0.5, R)).toBe(150);
  });
  it('il dettaglio sposta la quota di pochissimo e solo dentro la colonna', () => {
    expect(reliefZ(0.5, 1, 1, R) - reliefZ(0.5, 1, 0, R)).toBeCloseTo(300 * 0.1, 9);
    expect(reliefZ(0.5, 0, 1, R)).toBe(-650);
  });
  it('campionamento bilineare: media nel punto medio e bordi bloccati', () => {
    const d = new Uint8Array([0, 0, 0, 255, 255, 255, 0, 0, 0, 255, 255, 255]); // 2x1? usiamo 2x2 sotto
    const img = new Uint8Array(2 * 2 * 3);
    img.set([0, 0, 0], 0); img.set([255, 255, 255], 3); img.set([0, 0, 0], 6); img.set([255, 255, 255], 9);
    expect(d.length).toBe(12);
    const mid = sampleRGB(img, 2, 3, 0.5, 0.5);
    expect(mid[0]).toBeCloseTo(0.5, 6);
    expect(sampleRGB(img, 2, 3, 0, 0)[0]).toBe(0);
    expect(sampleRGB(img, 2, 3, 1, 1)[0]).toBe(1);
  });
});
