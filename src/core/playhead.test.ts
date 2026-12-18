import { describe, expect, it } from 'vitest';
import { advance } from './playhead';

const B = { sStart: 0.2, sEnd: 4.8, lim: 4.8 };

describe('advance', () => {
  it('REGRESSIONE: il primo fotogramma dopo il tocco (dt = 0, s = sStart, avanti) non chiude il viaggio', () => {
    const r = advance({ s: B.sStart, dir: 1 }, 0, 0.34, B);
    expect(r).toEqual({ s: B.sStart, dir: 1, ended: false });
  });
  it('avanti cresce di rate·dt', () => {
    expect(advance({ s: 1, dir: 1 }, 0.5, 0.34, B).s).toBeCloseTo(1.17, 12);
  });
  it('si ferma al limite mentre la scena non è pronta e riparte quando il limite si alza', () => {
    const held = advance({ s: 1.19, dir: 1 }, 1, 0.34, { ...B, lim: 1.2 - 1e-4 });
    expect(held.s).toBeCloseTo(1.2 - 1e-4, 12);
    expect(held.dir).toBe(1);
    expect(advance(held, 0.1, 0.34, B).s).toBeGreaterThan(held.s);
  });
  it('a sEnd la riproduzione si ferma', () => {
    expect(advance({ s: 4.79, dir: 1 }, 1, 0.34, B)).toEqual({ s: 4.8, dir: 0, ended: false });
  });
  it('indietro fino a sStart: il viaggio finisce', () => {
    expect(advance({ s: 0.25, dir: -1 }, 1, 0.34, B)).toEqual({ s: B.sStart, dir: 0, ended: true });
  });
  it('indietro con dt = 0 sopra sStart non finisce', () => {
    expect(advance({ s: 1, dir: -1 }, 0, 0.34, B)).toEqual({ s: 1, dir: -1, ended: false });
  });
  it('in pausa non si muove', () => {
    expect(advance({ s: 2, dir: 0 }, 1, 0.34, B)).toEqual({ s: 2, dir: 0, ended: false });
  });
});
