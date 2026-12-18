/**
 * Suddivisione del ritaglio in «cellule» (quadtree): fitte vicino al puntino, più larghe lontano.
 * Ogni cellula è un tassello della mesh; quando la mesh si rompe, la cellula diventa una particella
 * che conserva il colore dei pixel Webb che copriva. Le foglie coprono il ritaglio esattamente.
 */
export interface Cell { x: number; y: number; size: number }

export interface Tier {
  /** lato minimo e massimo delle cellule, in px immagine (potenze di 2) */
  minLeaf: number;
  maxLeaf: number;
  /** raggio entro cui vale minLeaf; poi il lato raddoppia a ogni anello */
  r0: number;
}

export const TIERS = {
  low: { minLeaf: 8, maxLeaf: 32, r0: 260 },
  mid: { minLeaf: 4, maxLeaf: 32, r0: 280 },
  high: { minLeaf: 2, maxLeaf: 32, r0: 200 },
} as const satisfies Record<string, Tier>;
export type TierName = keyof typeof TIERS;

const distToRect = (px: number, py: number, x: number, y: number, s: number): number => {
  const dx = Math.max(x - px, 0, px - (x + s));
  const dy = Math.max(y - py, 0, py - (y + s));
  return Math.hypot(dx, dy);
};

/** Lato desiderato a distanza `dist` dal puntino. */
export function leafSizeAt(dist: number, t: Tier): number {
  const ring = dist < t.r0 ? 0 : Math.floor(Math.log2(dist / t.r0)) + 1;
  return Math.min(t.maxLeaf, t.minLeaf * 2 ** ring);
}

/**
 * `cropSize` deve essere una potenza di 2; (dotX, dotY) in coordinate del ritaglio.
 * `fine(x, y, size)`: se vera, la cellula scende fino a `minLeaf` (bordo della colonna).
 */
export function buildCells(cropSize: number, dotX: number, dotY: number, t: Tier, fine?: (x: number, y: number, s: number) => boolean): Cell[] {
  if ((cropSize & (cropSize - 1)) !== 0) throw new Error('cropSize deve essere una potenza di 2');
  const out: Cell[] = [];
  const visit = (x: number, y: number, s: number): void => {
    const want = fine?.(x, y, s) ? t.minLeaf : leafSizeAt(distToRect(dotX, dotY, x, y, s), t);
    if (s <= want || s <= t.minLeaf) { out.push({ x, y, size: s }); return; }
    const h = s / 2;
    visit(x, y, h); visit(x + h, y, h); visit(x, y + h, h); visit(x + h, y + h, h);
  };
  visit(0, 0, cropSize);
  return out;
}

/** PRNG deterministico (mulberry32): stesse cellule → stessa nuvola, a ogni caricamento. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
