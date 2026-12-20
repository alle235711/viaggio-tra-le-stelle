import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { pchip } from './math';

describe('pchip: fotogrammi chiave della camera', () => {
  const xs = [0, 1, 2.5, 4, 5];
  const ys = [5.4, 4.9, 3.0, 1.2, 0.8]; // ln della distanza, decrescente
  it('passa per i nodi ed è costante fuori dall’intervallo', () => {
    const f = pchip(xs, ys, -0.2);
    xs.forEach((x, k) => expect(f(x)).toBeCloseTo(ys[k], 12));
    expect(f(-3)).toBe(ys[0]);
    expect(f(9)).toBe(ys[4]);
  });
  it('rispetta la derivata iniziale assegnata (continuità C¹ con il tratto precedente)', () => {
    const d0 = -0.2, f = pchip(xs, ys, d0), h = 1e-6;
    expect((f(h) - f(0)) / h).toBeCloseTo(d0, 4);
  });
  it('un dato monotono resta monotono (nessun rimbalzo), per qualunque derivata iniziale dello stesso verso', () => {
    fc.assert(fc.property(fc.double({ min: -5, max: 0, noNaN: true }), (d0) => {
      const f = pchip(xs, ys, d0);
      let prev = Infinity;
      for (let x = 0; x <= 5; x += 0.01) { const y = f(x); expect(y).toBeLessThanOrEqual(prev + 1e-12); prev = y; }
    }));
  });
  it('derivata iniziale di verso opposto al dato: C¹ rispettata, inversione limitata al primo tratto', () => {
    const f = pchip(xs, ys, 0.3), h = 1e-6;
    expect((f(h) - f(0)) / h).toBeCloseTo(0.3, 4);
    let prev = Infinity;
    for (let x = 1; x <= 5; x += 0.01) { const y = f(x); expect(y).toBeLessThanOrEqual(prev + 1e-12); prev = y; }
  });
  it('è C¹ nei nodi interni', () => {
    const f = pchip(xs, ys, -0.2), h = 1e-6;
    for (const x of [1, 2.5, 4]) expect(Math.abs((f(x + h) - f(x)) / h - (f(x) - f(x - h)) / h)).toBeLessThan(1e-3);
  });
});
