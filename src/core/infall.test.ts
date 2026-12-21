import { describe, expect, it } from 'vitest';
import { mulberry32 } from './cells';
import { accretionRateAt, buildTracks, centralMassAt, collapseEnd, diskRadiusAt, G, keplerE, makeCore, rankByValue, sampleIc, soundSpeed, starMassAt, stateAt, type CoreParams, type State } from './infall';

const P: CoreParams = { T: 10, mu: 2.33, R0: 12000, betaRot: 0.003, rSink: 10, tauSettle: 5000 };
const core = makeCore(P);
const mk = (n = 4000, seed = 7) => buildTracks(core, sampleIc(core, n, mulberry32(seed)), mulberry32(seed + 1));
const st = (): State => ({ x: 0, y: 0, z: 0, heat: 0 });

describe('costanti e relazioni della letteratura', () => {
  it('c_s a 10 K ≈ 0,19 km/s = 0,0397 UA/anno', () => {
    expect(soundSpeed(10, 2.33)).toBeGreaterThan(0.0395);
    expect(soundSpeed(10, 2.33)).toBeLessThan(0.0399);
  });
  it('ṁ = 0,975 c_s³/G = 1,54·10⁻⁶ M☉/anno a 10 K (McKee & Ostriker 2007, eq. 44)', () => {
    expect(Math.abs(core.mdot / 1.54e-6 - 1)).toBeLessThan(0.02);
    expect(Math.abs(makeCore({ ...P, T: 20 }).mdot / (1.54e-6 * 2 ** 1.5) - 1)).toBeLessThan(0.02);
  });
  it('massa del nucleo = 2 c_s² R0 / G ≈ 0,96 M☉ e GM☉ = 4π² UA³/anno²', () => {
    expect(core.M0).toBeGreaterThan(0.9);
    expect(core.M0).toBeLessThan(1.0);
    expect(G).toBeCloseTo(39.478, 3);
  });
  it('raggio massimo del disco R_d = 3 β_rot R0 (McKee & Ostriker 2007, eq. 45)', () => {
    // guscio più esterno, sull'equatore
    const ic = sampleIc(core, 10, mulberry32(1));
    ic.cosTh.fill(0);
    ic.r0[9] = core.R0;
    const tr = buildTracks(core, ic, mulberry32(2));
    expect(Math.abs(tr.p[9] / (3 * core.betaRot * core.R0) - 1)).toBeLessThan(1e-9);
  });
  it('R_d ∝ r0³ ∝ t³ sull\'equatore (Cassen & Moosman 1981)', () => {
    const ic = sampleIc(core, 4, mulberry32(1));
    ic.cosTh.fill(0);
    ic.r0.set([1000, 2000, 4000, 8000]);
    const tr = buildTracks(core, ic, mulberry32(2));
    expect(tr.p[1] / tr.p[0]).toBeCloseTo(8, 6);
    const slope = Math.log(tr.p[3] / tr.p[1]) / Math.log(tr.tL[3] / tr.tL[1]);
    expect(slope).toBeGreaterThan(2.9);
    expect(slope).toBeLessThan(3.1);
  });
});

describe('orbita kepleriana del guscio', () => {
  const tr = mk();
  it('Keplero: E − e sinE = Mn', () => {
    for (const e of [0, 0.3, 0.9, 0.999, 0.99999]) for (const Mn of [3.2, 4, 5, 6]) {
      const E = keplerE(Mn, e);
      if (E - e * Math.sin(E) - Mn > 1e-9) throw new Error(`e=${e} Mn=${Mn}`);
      expect(Math.abs(E - e * Math.sin(E) - Mn)).toBeLessThan(1e-9);
    }
  });
  it('energia e momento angolare si conservano lungo la caduta (differenze finite)', () => {
    for (const i of [500, 1700, 3300]) {
      const r0 = tr.r0[i], mu = 2 * core.cs ** 2 * r0;
      const s = Math.hypot(tr.r0hat[3 * i], tr.r0hat[3 * i + 1]);
      const vt = core.omega0 * r0 * s, E0 = 0.5 * vt * vt - mu / r0, j0 = vt * r0;
      for (const f of [0.15, 0.5, 0.85]) {
        const t = tr.tRel[i] + f * (tr.tL[i] - tr.tRel[i]);
        const h = 1e-4 * (tr.tL[i] - tr.tRel[i]);
        const A = stateAt(tr, i, t - h, st()), B = stateAt(tr, i, t, st()), C = stateAt(tr, i, t + h, st());
        const v = [(C.x - A.x) / (2 * h), (C.y - A.y) / (2 * h), (C.z - A.z) / (2 * h)];
        const r = Math.hypot(B.x, B.y, B.z);
        const E = 0.5 * (v[0] ** 2 + v[1] ** 2 + v[2] ** 2) - mu / r;
        const L = [B.y * v[2] - B.z * v[1], B.z * v[0] - B.x * v[2], B.x * v[1] - B.y * v[0]];
        expect(Math.abs(E / E0 - 1)).toBeLessThan(2e-4);
        expect(Math.abs(Math.hypot(...L) / j0 - 1)).toBeLessThan(2e-4);
      }
    }
  });
  it('rotazione nulla: tempo di caduta libera t_ff = (π/4) r0/c_s', () => {
    const c0 = makeCore({ ...P, betaRot: 1e-12 });
    const ic = sampleIc(c0, 3, mulberry32(3));
    const t = buildTracks(c0, ic, mulberry32(4));
    for (let i = 0; i < 3; i++) expect(Math.abs((t.tL[i] - t.tRel[i]) / ((Math.PI / 4) * t.r0[i] / c0.cs) - 1)).toBeLessThan(1e-4);
  });
  it('atterraggio: z = 0 e |r| = p, poi continuità con il disco', () => {
    for (const i of [300, 1200, 2500, 3900]) {
      const before = stateAt(tr, i, tr.tL[i] - 1e-6, st()), after = stateAt(tr, i, tr.tL[i] + 1e-6, st());
      if (tr.accreted[i]) continue;
      expect(Math.abs(before.z)).toBeLessThan(1e-3 * tr.p[i] + 1e-6);
      expect(Math.abs(Math.hypot(before.x, before.y, before.z) / tr.p[i] - 1)).toBeLessThan(1e-6);
      expect(Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z)).toBeLessThan(1e-4 * tr.p[i] + 1e-6);
    }
  });
  it('prima del rilascio la particella sta ferma al suo posto iniziale', () => {
    const i = 2000;
    const a = stateAt(tr, i, 0, st()), b = stateAt(tr, i, tr.tRel[i] * 0.99, st());
    expect([b.x, b.y, b.z]).toEqual([a.x, a.y, a.z]);
    expect(Math.hypot(a.x, a.y, a.z)).toBeCloseTo(tr.r0[i], 6);
  });
});

describe('accrescimento e disco', () => {
  const tr = mk(6000);
  it('la massa caduta cresce monotona e supera il tasso di Shu al più del 30% (gusci a massa interna conservata)', () => {
    let prev = 0;
    for (const f of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.0]) {
      const t = f * collapseEnd(tr), m = centralMassAt(tr, t);
      expect(m).toBeGreaterThanOrEqual(prev);
      prev = m;
      if (f >= 0.3 && f <= 0.8) {
        const ratio = m / (core.mdot * t);
        expect(ratio).toBeGreaterThan(0.95);
        expect(ratio).toBeLessThan(1.3);
      }
    }
    expect(centralMassAt(tr, collapseEnd(tr))).toBeCloseTo(core.M0, 6);
  });
  it('il collasso dura ≈ 0,5 milioni di anni (Classe 0 + Classe I: Evans et al. 2009)', () => {
    expect(collapseEnd(tr)).toBeGreaterThan(4e5);
    expect(collapseEnd(tr)).toBeLessThan(7e5);
  });
  it('il disco cresce nel tempo e a fine collasso è di ~100 UA', () => {
    const r1 = diskRadiusAt(tr, 0.4 * collapseEnd(tr)), r2 = diskRadiusAt(tr, 0.7 * collapseEnd(tr)), r3 = diskRadiusAt(tr, collapseEnd(tr));
    expect(r1).toBeLessThan(r2);
    expect(r2).toBeLessThan(r3);
    expect(r3).toBeGreaterThan(40);
    expect(r3).toBeLessThan(200);
  });
  it('le particelle polari (j ≈ 0) finiscono sulla stella; quelle equatoriali restano nel disco', () => {
    let polar = 0, polarAcc = 0, eq = 0, eqAcc = 0;
    for (let i = 0; i < tr.n; i++) {
      const c = Math.abs(tr.r0hat[3 * i + 2]);
      if (c > 0.95) { polar++; polarAcc += tr.accreted[i]; }
      if (c < 0.1 && tr.r0[i] > 8000) { eq++; eqAcc += tr.accreted[i]; } // r0 < ~5400 UA: p < r_sink, giustamente sulla stella
    }
    expect(polarAcc / polar).toBeGreaterThan(0.8);
    expect(eqAcc / eq).toBeLessThan(0.05);
  });
  it('determinismo: stessi ingressi → stessi stati', () => {
    const a = mk(500, 11), b = mk(500, 11);
    const sa = st(), sb = st();
    for (const i of [3, 77, 400]) for (const t of [0, 1e4, 2e5, 5e5]) {
      stateAt(a, i, t, sa); stateAt(b, i, t, sb);
      expect(sa).toEqual(sb);
    }
  });
  it('lo stato è funzione solo di t: valutare in ordine diverso non cambia nulla', () => {
    const ts = [4e5, 1e4, 3e5, 0, 5e5, 2e5];
    const first = ts.map((t) => ({ ...stateAt(tr, 1234, t, st()) }));
    const again = [...ts].reverse().map((t) => ({ ...stateAt(tr, 1234, t, st()) })).reverse();
    expect(again).toEqual(first);
  });
});

describe('massa della stella e ranghi', () => {
  const core = makeCore(P);
  const tr = buildTracks(core, sampleIc(core, 6000, mulberry32(7)), mulberry32(8));
  it('la massa della stella non decresce, parte da 0 e a fine collasso è la somma delle particelle accresciute', () => {
    expect(starMassAt(tr, 0)).toBe(0);
    let prev = 0;
    for (let t = 0; t <= 7e5; t += 1e4) { const m = starMassAt(tr, t); expect(m).toBeGreaterThanOrEqual(prev); prev = m; }
    const nAcc = tr.accreted.reduce((a, b) => a + b, 0);
    expect(starMassAt(tr, 1e9)).toBeCloseTo(nAcc * tr.mp, 12);
  });
  it('il tasso medio di accrescimento è dell’ordine di quello di Shu (qualche 10⁻⁶ M☉/anno)', () => {
    const r = accretionRateAt(tr, 2.5e5, 5e4);
    expect(r).toBeGreaterThan(0.5 * core.mdot);
    expect(r).toBeLessThan(2 * core.mdot);
  });
  it('rankByValue è una permutazione e rispetta l’ordine', () => {
    const v = [3, 1, 2, 1, 5];
    expect(Array.from(rankByValue(v))).toEqual([3, 0, 2, 1, 4]);
  });
});
