import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { buildCells, leafSizeAt, mulberry32, TIERS } from './cells';

describe('cellule (quadtree)', () => {
  for (const [name, tier] of Object.entries(TIERS)) {
    it(`${name}: le cellule coprono il ritaglio esattamente, senza sovrapposizioni`, () => {
      const N = 2048;
      const cells = buildCells(N, 1024, 1024, tier);
      const area = cells.reduce((a, c) => a + c.size * c.size, 0);
      expect(area).toBe(N * N);
      // nessuna sovrapposizione: ogni cellula è allineata alla sua griglia e le aree sommano
      for (const c of cells) {
        expect(c.x % c.size).toBe(0);
        expect(c.y % c.size).toBe(0);
        expect(c.x + c.size).toBeLessThanOrEqual(N);
        expect(c.y + c.size).toBeLessThanOrEqual(N);
      }
      const grid = new Uint8Array((N / tier.minLeaf) ** 2);
      const G = N / tier.minLeaf;
      for (const c of cells) {
        for (let j = c.y / tier.minLeaf; j < (c.y + c.size) / tier.minLeaf; j++)
          for (let i = c.x / tier.minLeaf; i < (c.x + c.size) / tier.minLeaf; i++) grid[j * G + i]++;
      }
      expect(grid.every((v) => v === 1)).toBe(true);
    });
  }

  it('numero di cellule entro il budget dei livelli di qualità', () => {
    expect(buildCells(2048, 1024, 1024, TIERS.low).length).toBeLessThan(15_000);
    expect(buildCells(2048, 1024, 1024, TIERS.mid).length).toBeLessThan(60_000);
    expect(buildCells(2048, 1024, 1024, TIERS.high).length).toBeLessThan(110_000);
  });

  it('più fitte vicino al puntino', () => {
    expect(leafSizeAt(0, TIERS.mid)).toBe(4);
    expect(leafSizeAt(10_000, TIERS.mid)).toBe(TIERS.mid.maxLeaf);
    fc.assert(fc.property(fc.double({ min: 0, max: 3000, noNaN: true }), fc.double({ min: 0, max: 3000, noNaN: true }), (a, b) => {
      const [lo, hi] = a < b ? [a, b] : [b, a];
      expect(leafSizeAt(lo, TIERS.mid)).toBeLessThanOrEqual(leafSizeAt(hi, TIERS.mid));
    }));
  });

  it('il PRNG è deterministico e uniforme in [0,1)', () => {
    const a = mulberry32(7), b = mulberry32(7);
    for (let i = 0; i < 100; i++) { const x = a(); expect(x).toBe(b()); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }
  });
});
