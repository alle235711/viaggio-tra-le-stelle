import { describe, expect, it } from 'vitest';
import { solarConfig as cfg } from '../data/solar';
import { mulberry32 } from './cells';
import { buildTracks, makeCore, sampleIc, stateAt, type State, type Tracks } from './infall';
import {
  KIND, buildSchematic, displayRadius, gasLeft, glowPx, makeGrowth, planetPx, planetState, redistributionAt, schemState,
  spinRate, targetRadius, zoneOf, type SchemState,
} from './solar';

const CORE = { T: 10, mu: 2.33, R0: 12_000, betaRot: 0.003, rSink: 10, tauSettle: 5000 };
const T1 = 600_000;
const PX_AU = 380 / 12_000;
const N = 6000;
const tr: Tracks = (() => {
  const core = makeCore(CORE);
  return buildTracks(core, sampleIc(core, N, mulberry32(7)), mulberry32(8));
})();
const A = buildSchematic(cfg, tr.rc, tr.accreted, mulberry32(9));
const growth = cfg.planets.map(makeGrowth);

describe('crescita dei pianeti', () => {
  it('è monotona da 0 a 1 e l\'inversa la restituisce', () => {
    for (const g of growth) {
      let prev = -1;
      for (let k = 0; k <= 400; k++) {
        const t = g.t0 * 0.5 * Math.pow(g.t1 * 2 / (g.t0 * 0.5), k / 400);
        const v = g.at(t);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
        prev = v;
      }
      expect(g.at(g.t0 * 0.99)).toBe(0);
      expect(g.at(g.t1 * 1.01)).toBe(1);
      for (const u of [0.01, 0.2, 0.5, 0.9, 0.99]) expect(g.at(g.inv(u))).toBeCloseTo(u, 6);
    }
  });
  it('rispetta i vincoli di letteratura: Giove e Saturno finiscono con il gas (≤ 5 Myr), Marte in 5–10 Myr, Terra e Venere a ~100 Myr', () => {
    const by = (id: string) => growth[cfg.planets.findIndex((p) => p.id === id)];
    expect(by('jupiter').t1).toBeLessThanOrEqual(cfg.gas.to);
    expect(by('saturn').t1).toBeLessThanOrEqual(cfg.gas.to);
    expect(by('mars').t1).toBeGreaterThanOrEqual(5e6);
    expect(by('mars').t1).toBeLessThanOrEqual(1e7);
    expect(by('earth').t1).toBeGreaterThanOrEqual(6e7);
    // il nucleo di Giove: ~15 M⊕ (5 % di 318) intorno a 1–2,5 Myr
    const j = cfg.planets.find((p) => p.id === 'jupiter')!;
    const core = j.mass * by('jupiter').at(2e6);
    expect(core).toBeGreaterThan(10);
    expect(core).toBeLessThan(25);
  });
});

describe('tabella dei pianeti', () => {
  it('semiassi crescenti, zone ordinate e senza sovrapposizioni, ognuna contiene il proprio semiasse', () => {
    for (let k = 0; k < cfg.planets.length; k++) {
      const p = cfg.planets[k];
      expect(p.a).toBeGreaterThanOrEqual(p.zone[0]);
      expect(p.a).toBeLessThan(p.zone[1]);
      if (k) {
        expect(p.a).toBeGreaterThan(cfg.planets[k - 1].a);
        expect(p.zone[0]).toBeGreaterThanOrEqual(cfg.planets[k - 1].zone[1]);
      }
      expect(zoneOf(cfg, p.a)).toBe(k);
    }
  });
  it('la linea del ghiaccio sta fra Marte e Giove (i rocciosi dentro, i giganti fuori)', () => {
    const a = (id: string) => cfg.planets.find((p) => p.id === id)!.a;
    expect(cfg.iceLine).toBeGreaterThan(a('mars'));
    expect(cfg.iceLine).toBeLessThan(a('jupiter'));
  });
  it('tutti i pianeti stanno nel disegno e l\'ordine dei raggi disegnati segue quello fisico', () => {
    let prev = 0;
    for (const p of cfg.planets) {
      const rho = displayRadius(cfg, p.a, 1, PX_AU);
      expect(rho).toBeGreaterThan(prev);
      expect(rho).toBeLessThan(cfg.display.rhoMax);
      prev = rho;
    }
    expect(displayRadius(cfg, cfg.rMax, 1, PX_AU)).toBeCloseTo(cfg.display.rhoMax, 9);
  });
  it('dimensione disegnata crescente con la massa', () => {
    expect(planetPx(0.0553)).toBeLessThan(planetPx(1));
    expect(planetPx(1)).toBeLessThan(planetPx(14.5));
    expect(planetPx(14.5)).toBeLessThan(planetPx(317.8));
  });
});

describe('assegnazione delle particelle', () => {
  it('le cadute sulla stella restano la stella; le altre sono gas o solidi', () => {
    let nStar = 0;
    for (let i = 0; i < N; i++) {
      if (tr.accreted[i]) { expect(A.kind[i]).toBe(KIND.star); nStar++; } else expect(A.kind[i]).not.toBe(KIND.star);
    }
    expect(nStar).toBeGreaterThan(0.5 * N);
  });
  it('è deterministica', () => {
    const B = buildSchematic(cfg, tr.rc, tr.accreted, mulberry32(9));
    expect(Array.from(B.lnRT)).toEqual(Array.from(A.lnRT));
    expect(Array.from(B.lnTe)).toEqual(Array.from(A.lnTe));
  });
  it('i raggi di destinazione sono monotoni in r_c (l\'ordine non cambia), separatamente per gas e solidi', () => {
    for (const kinds of [[KIND.gas], [KIND.solidStay, KIND.solidPlanet]]) {
      const idx = Array.from({ length: N }, (_, i) => i).filter((i) => (kinds as number[]).includes(A.kind[i])).sort((x, y) => tr.rc[x] - tr.rc[y]);
      for (let k = 1; k < idx.length; k++) expect(A.lnRT[idx[k]]).toBeGreaterThanOrEqual(A.lnRT[idx[k - 1]] - 1e-6);
    }
  });
  it('tutti i raggi di destinazione stanno in [rMin, rMax] e i solidi dei pianeti nella loro zona', () => {
    for (let i = 0; i < N; i++) {
      if (A.kind[i] === KIND.star) continue;
      const r = Math.exp(A.lnRT[i]);
      expect(r).toBeGreaterThanOrEqual(cfg.rMin * 0.9999);
      expect(r).toBeLessThanOrEqual(cfg.rMax * 1.0001);
      if (A.kind[i] === KIND.solidPlanet) {
        const p = cfg.planets[A.planet[i]];
        expect(r).toBeGreaterThanOrEqual(p.zone[0] * 0.9999);
        expect(r).toBeLessThan(p.zone[1] * 1.0001);
      }
    }
  });
  it('il profilo è Σ ∝ r^-3/2: la frazione dentro r va come √r − √rMin', () => {
    const r = Array.from({ length: 200 }, (_, k) => targetRadius(cfg, (k + 0.5) / 200));
    const fracIn3 = r.filter((x) => x < 3).length / r.length;
    expect(fracIn3).toBeCloseTo((Math.sqrt(3) - Math.sqrt(cfg.rMin)) / (Math.sqrt(cfg.rMax) - Math.sqrt(cfg.rMin)), 2);
  });
  it('la frazione assorbita da ogni pianeta al tempo t coincide con la sua crescita M(t)/Mf', () => {
    // statistica: serve un campione grande per pianeta, quindi si usa un campione dedicato e molto numeroso
    const big = 400_000;
    const rc = new Float64Array(big), acc = new Uint8Array(big);
    const rr = mulberry32(3);
    for (let i = 0; i < big; i++) rc[i] = 12 + 100 * rr();
    const B = buildSchematic(cfg, rc, acc, mulberry32(4));
    for (let k = 0; k < cfg.planets.length; k++) {
      const total = Array.from(B.planet).filter((p) => p === k).length;
      expect(total).toBeGreaterThan(2000);
      for (const t of [2e6, 5e6, 2e7, 8e7]) {
        let absorbed = 0;
        for (let i = 0; i < big; i++) if (B.planet[i] === k && Math.exp(B.lnTe[i]) <= t) absorbed++;
        const expected = Math.min(1, Math.max(0, (growth[k].at(t) - 0.01) / 0.98));
        expect(absorbed / total).toBeCloseTo(expected, 1);
      }
    }
  });
  it('il gas sparisce fra gas.from e gas.to e i solidi che restano non spariscono', () => {
    const s: SchemState = { rho: 0, phi: 0, z: 0, vis: 0, comp: 0, r: 0 };
    const st: State = { x: 0, y: 0, z: 0, heat: 0 };
    for (let i = 0; i < N; i++) {
      if (A.kind[i] === KIND.star) continue;
      stateAt(tr, i, T1, st);
      const r1 = Math.hypot(st.x, st.y), phi1 = Math.atan2(st.y, st.x);
      schemState(cfg, A, i, r1, phi1, tr.g[i], T1, cfg.gas.to * 1.0001, PX_AU, s);
      if (A.kind[i] === KIND.gas) expect(s.vis).toBe(0);
      if (A.kind[i] === KIND.solidStay) expect(s.vis).toBe(1);
      if (A.kind[i] === KIND.solidPlanet) expect(s.vis).toBeGreaterThanOrEqual(0);
      schemState(cfg, A, i, r1, phi1, tr.g[i], T1, 1e8, PX_AU, s);
      if (A.kind[i] === KIND.solidPlanet) expect(s.vis).toBe(0);
    }
  });
});

describe('continuità con il capitolo 1', () => {
  it('a t = t1 posizione, azimut e quota coincidono con la simulazione fisica', () => {
    const s: SchemState = { rho: 0, phi: 0, z: 0, vis: 0, comp: 0, r: 0 };
    const st: State = { x: 0, y: 0, z: 0, heat: 0 };
    let n = 0;
    for (let i = 0; i < N; i++) {
      if (A.kind[i] === KIND.star) continue;
      stateAt(tr, i, T1, st);
      const r1 = Math.hypot(st.x, st.y), phi1 = Math.atan2(st.y, st.x);
      schemState(cfg, A, i, r1, phi1, tr.g[i], T1, T1, PX_AU, s);
      expect(s.rho).toBeCloseTo(r1 * PX_AU, 9);
      expect(s.vis).toBe(1);
      expect(s.comp).toBe(0);
      const dphi = Math.atan2(Math.sin(s.phi - phi1), Math.cos(s.phi - phi1));
      expect(Math.abs(dphi)).toBeLessThan(1e-9);
      // z del capitolo 1 (in UA) per px/UA: stesso spessore, il disco è già posato (1 − k ≈ 1)
      expect(s.z).toBeCloseTo(st.z * PX_AU, 4);
      n++;
    }
    expect(n).toBeGreaterThan(1000);
  });
  it('la fine del capitolo 1 cade dopo l\'atterraggio di ogni particella', () => {
    expect(Math.max(...tr.tL)).toBeLessThan(T1);
  });
  it('la velocità angolare mostrata è continua (entro 30 %) alla giunzione, per la particella mediana', () => {
    // capitolo 1: dφ/dt = ω_vis; capitolo 2: dφ/d ln t = spinRate → dφ/dt = spinRate / t
    const ids = Array.from({ length: N }, (_, i) => i).filter((i) => A.kind[i] !== KIND.star);
    const ratios = ids.map((i) => (spinRate(cfg, tr.rc[i]) / T1) / tr.omegaVis[i]).sort((a, b) => a - b);
    const med = ratios[ratios.length >> 1];
    expect(med).toBeGreaterThan(0.7);
    expect(med).toBeLessThan(1.3);
  });
});

describe('evoluzione', () => {
  it('la ridistribuzione è completa a redistribution e monotona', () => {
    expect(redistributionAt(cfg, T1, T1)).toBe(0);
    expect(redistributionAt(cfg, T1, cfg.redistribution)).toBe(1);
    let p = -1;
    for (let k = 0; k <= 50; k++) { const v = redistributionAt(cfg, T1, T1 * Math.pow(cfg.redistribution / T1, k / 50)); expect(v).toBeGreaterThanOrEqual(p); p = v; }
  });
  it('lo stato è una funzione di t: nessuna dipendenza dal percorso', () => {
    const s1: SchemState = { rho: 0, phi: 0, z: 0, vis: 0, comp: 0, r: 0 }, s2 = { ...s1 };
    const i = Array.from({ length: N }, (_, k) => k).find((k) => A.kind[k] === KIND.solidPlanet)!;
    schemState(cfg, A, i, 40, 1, 0.3, T1, 3e6, PX_AU, s1);
    schemState(cfg, A, i, 40, 1, 0.3, T1, 7e6, PX_AU, s2);
    schemState(cfg, A, i, 40, 1, 0.3, T1, 3e6, PX_AU, s2);
    expect(s2).toEqual(s1);
  });
  it('un solido di un pianeta converge sull\'orbita del pianeta prima di sparire', () => {
    const i = Array.from({ length: N }, (_, k) => k).find((k) => A.kind[k] === KIND.solidPlanet && A.planet[k] === 4)!;
    const s: SchemState = { rho: 0, phi: 0, z: 0, vis: 0, comp: 0, r: 0 };
    const te = Math.exp(A.lnTe[i]);
    schemState(cfg, A, i, 40, 1, 0, T1, te * 0.9999, PX_AU, s);
    const a = cfg.planets[4].a;
    expect(Math.abs(Math.log(s.r / a))).toBeLessThan(0.02);
  });
  it('il ghiaccio compare solo oltre la linea del ghiaccio, a ridistribuzione compiuta', () => {
    const s: SchemState = { rho: 0, phi: 0, z: 0, vis: 0, comp: 0, r: 0 };
    for (let i = 0; i < N; i++) {
      if (A.kind[i] === KIND.star) continue;
      schemState(cfg, A, i, 40, 1, 0, T1, cfg.redistribution, PX_AU, s);
      const rT = Math.exp(A.lnRT[i]);
      if (rT < cfg.iceLine * 0.85) expect(s.comp).toBe(0);
      if (rT > cfg.iceLine * 1.15) expect(s.comp).toBe(1);
    }
  });
  it('alone della stella: scende fino alla sequenza principale e poi resta; i getti seguono il gas', () => {
    expect(glowPx(cfg, T1)).toBe(cfg.glow.from);
    expect(glowPx(cfg, cfg.glow.t1)).toBe(cfg.glow.to);
    expect(glowPx(cfg, 1e8)).toBe(cfg.glow.to);
    expect(glowPx(cfg, 5e6)).toBeLessThan(cfg.glow.from);
    expect(gasLeft(cfg, cfg.gas.from)).toBe(1);
    expect(gasLeft(cfg, cfg.gas.to)).toBe(0);
    expect(gasLeft(cfg, 3e6)).toBeGreaterThan(0);
    expect(gasLeft(cfg, 3e6)).toBeLessThan(1);
  });
  it('pianeti: invisibili all\'inizio, a regime in fondo', () => {
    for (let k = 0; k < cfg.planets.length; k++) {
      const p = cfg.planets[k];
      const a = planetState(cfg, p, growth[k], T1, T1, PX_AU);
      expect(a.alpha).toBe(0);
      const z = planetState(cfg, p, growth[k], T1, 1e8, PX_AU);
      expect(z.frac).toBe(1);
      expect(z.alpha).toBe(1);
      expect(z.mass).toBeCloseTo(p.mass, 9);
      expect(z.px).toBeCloseTo(planetPx(p.mass), 9);
    }
  });
});
