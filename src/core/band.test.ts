import { describe, expect, it } from 'vitest';
import { buildBand, touchesBand } from './band';
import { buildCells, TIERS } from './cells';

/** Mappa sintetica: disco pieno (maschera 255) di raggio 300 px ritaglio, bordo morbido di 8 px. */
function disc(size = 128, scale = 16): Uint8Array {
  const d = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((x + 0.5) * scale - 1024, (y + 0.5) * scale - 1024);
    const m = Math.min(1, Math.max(0, (300 - r) / 24 + 0.5));
    d[(y * size + x) * 3 + 1] = Math.round(m * 255);
  }
  return d;
}

describe('banda del bordo', () => {
  const b = buildBand(disc(), 128, 3, 16, 2);
  it('tocca il bordo del disco ma non il centro né il vuoto lontano', () => {
    expect(touchesBand(b, 1024 + 290, 1024, 8)).toBe(true);
    expect(touchesBand(b, 1000, 1000, 16)).toBe(false);
    expect(touchesBand(b, 100, 100, 64)).toBe(false);
  });
  it('un rettangolo che contiene il bordo lo tocca sempre', () => {
    expect(touchesBand(b, 0, 0, 2048)).toBe(true);
  });
  it('le cellule lungo il bordo sono fini e coprono comunque il ritaglio', () => {
    const cells = buildCells(2048, 1024, 1024, TIERS.low, (x, y, s) => touchesBand(b, x, y, s));
    expect(cells.reduce((a, c) => a + c.size * c.size, 0)).toBe(2048 * 2048);
    const onEdge = cells.filter((c) => Math.abs(Math.hypot(c.x + c.size / 2 - 1024, c.y + c.size / 2 - 1024) - 300) < 6);
    expect(onEdge.length).toBeGreaterThan(20);
    expect(onEdge.every((c) => c.size === TIERS.low.minLeaf)).toBe(true);
  });
});
