import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { makeDive } from './dive';
import { osdProject, project } from './projection';
import { pilastri } from '../data/pilastri';

const cfg = pilastri.dots[0].dive;
const views = [
  { w: 1280, h: 720, dpr: 1 },   // portatile / proiettore
  { w: 390, h: 800, dpr: 3 },    // telefono in verticale
  { w: 844, h: 390, dpr: 3 },    // telefono in orizzontale
];
const origin = { cx: 4300, cy: 7200, zoom: 0.11 };

describe('percorso di immersione: un solo parametro s', () => {
  for (const view of views) {
    const d = makeDive(cfg, origin, view);
    const tag = `${view.w}x${view.h}@${view.dpr}`;

    it(`${tag}: fino a sStart l'inquadratura è quella di partenza; sStart ≥ 0`, () => {
      expect(d.sStart).toBeGreaterThanOrEqual(0);
      expect(d.sStart).toBeLessThan(cfg.s1);
      const vp = d.viewportAt(d.sStart);
      expect(vp.zoom).toBeCloseTo(origin.zoom, 12);
      expect(vp.cx).toBeCloseTo(origin.cx, 6);
      expect(vp.cy).toBeCloseTo(origin.cy, 6);
    });

    it(`${tag}: al passaggio il puntino è al centro, allo zoom limite`, () => {
      const vp = d.viewportAt(cfg.s1);
      expect(vp.cx).toBeCloseTo(cfg.dot.x, 6);
      expect(vp.cy).toBeCloseTo(cfg.dot.y, 6);
      expect(vp.zoom * view.dpr).toBeCloseTo(cfg.limitPixelRatio, 9);
    });

    it(`${tag}: stesso fotogramma al passaggio — i punti della foto cadono negli stessi pixel`, () => {
      // punti del piano della foto in una griglia attorno al puntino
      for (const eps of [0, 1e-9, 1e-4]) {
        const cam = d.cameraAt(cfg.s1 + eps);
        const vp = d.viewportAt(cfg.s1);
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
          const x = cfg.dot.x + i * 90, y = cfg.dot.y + j * 120;
          const [wx, wy] = d.toWorld(x, y);
          const a = osdProject(vp, view, x, y);
          const b = project(cam, view, [wx, wy, 0])!;
          // eps=1e-4 è un passo di ~0,03 s di animazione: lo spostamento resta sotto 0,1 px
          const tol = eps === 0 ? 1e-6 : eps === 1e-9 ? 1e-4 : 0.2;
          expect(Math.abs(a[0] - b[0])).toBeLessThan(tol);
          expect(Math.abs(a[1] - b[1])).toBeLessThan(tol);
        }
      }
    });

    it(`${tag}: la camera 3D coincide con OpenSeadragon in tutta la fase foto`, () => {
      for (let s = 0; s <= cfg.s1; s += 0.05) {
        const vp = d.viewportAt(s), cam = d.cameraAt(s);
        const [wx, wy] = d.toWorld(cfg.dot.x + 40, cfg.dot.y - 25);
        const a = osdProject(vp, view, cfg.dot.x + 40, cfg.dot.y - 25);
        const b = project(cam, view, [wx, wy, 0])!;
        expect(Math.abs(a[0] - b[0])).toBeLessThan(1e-6);
        expect(Math.abs(a[1] - b[1])).toBeLessThan(1e-6);
      }
    });

    it(`${tag}: velocità di zoom continua al passaggio (nessuno scatto, nessuna pausa)`, () => {
      const h = 1e-5;
      const zoomSpeedBefore = (Math.log(d.viewportAt(cfg.s1).zoom) - Math.log(d.viewportAt(cfg.s1 - h).zoom)) / h;
      // dopo il passaggio lo zoom equivalente è f / z_camera
      const f = d.zoomLimit * cfg.d1;
      const eq = (s: number): number => Math.log(f / d.cameraZ(s));
      const zoomSpeedAfter = (eq(cfg.s1 + h) - eq(cfg.s1)) / h;
      expect(zoomSpeedBefore).toBeCloseTo(cfg.zoomSpeed, 3);
      expect(Math.abs(zoomSpeedAfter - zoomSpeedBefore) / zoomSpeedBefore).toBeLessThan(1e-3);
    });

    it(`${tag}: nessuna velocità laterale al passaggio`, () => {
      const h = 1e-6; // velocità = differenza finita: l'errore è O(h), il valore vero è 0
      const p0 = d.cameraAt(cfg.s1).pos, p1 = d.cameraAt(cfg.s1 + h).pos;
      expect(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / h).toBeLessThan(0.05); // px/unità di s
      const q0 = d.cameraAt(cfg.s1 - h).pos;
      expect(Math.hypot(p0[0] - q0[0], p0[1] - q0[1]) / h).toBeLessThan(0.05);
    });

    it(`${tag}: la camera scende in modo monotono e attraversa la superficie`, () => {
      let prev = Infinity;
      for (let s = cfg.s1; s <= cfg.morph.from; s += 0.01) {
        const z = d.cameraZ(s);
        expect(z).toBeLessThanOrEqual(prev + 1e-9);
        prev = z;
      }
      const sCross = d.sAtCameraZ(cfg.surfaceAtDot);
      expect(sCross).toBeGreaterThan(d.sAtCameraZ(cfg.breakDist[0]));
      expect(sCross).toBeLessThan(cfg.morph.from);
      expect(d.cameraZ(cfg.morph.from)).toBeLessThan(cfg.surfaceAtDot); // a riposo siamo dentro la nube
    });

    it(`${tag}: la rottura inizia dopo il passaggio, finisce prima del collasso, è monotona`, () => {
      expect(d.breakAt(cfg.s1)).toBe(0);
      expect(d.breakAt(cfg.morph.from)).toBeCloseTo(1, 6);
      let prev = -1;
      for (let s = 0; s <= d.sEnd; s += 0.01) { const b = d.breakAt(s); expect(b).toBeGreaterThanOrEqual(prev - 1e-12); prev = b; }
    });
  }

  it('onestà: l’etichetta passa da foto a ricostruzione esattamente al passaggio', () => {
    const d = makeDive(cfg, origin, views[0]);
    expect(d.labelAt(cfg.s1 - 1e-9)).toBe('photo');
    expect(d.labelAt(cfg.s1)).toBe('reconstruction');
    // anche la transizione è ricostruzione: «simulazione» solo quando le particelle obbediscono alle equazioni (t = 0)
    expect(d.labelAt(cfg.morph.from)).toBe('reconstruction');
    expect(d.labelAt(cfg.sim.from - 1e-9)).toBe('reconstruction');
    expect(d.labelAt(cfg.sim.from)).toBe('simulation');
    expect(d.phaseAt(cfg.morph.from)).toBe('morph');
    expect(d.phaseAt(cfg.sim.from)).toBe('sim');
    expect(d.phaseAt(cfg.s1 - 1e-9)).toBe('photo');
    expect(d.phaseAt(cfg.s1)).toBe('volume');
  });

  it('ogni funzione dipende solo da s: si può scorrere in qualunque ordine (avanti e indietro)', () => {
    const d = makeDive(cfg, origin, views[1]);
    fc.assert(fc.property(fc.array(fc.double({ min: 0, max: 12.3, noNaN: true }), { minLength: 2, maxLength: 30 }), (ss) => {
      const snap = (s: number): string => JSON.stringify([d.viewportAt(s), d.cameraAt(s), d.breakAt(s), d.morphAt(s), d.yearsAt(s), d.stageAt(s), d.labelAt(s), d.phaseAt(s)]);
      const first = ss.map(snap);
      const shuffled = [...ss].reverse().map(snap).reverse();
      expect(shuffled).toEqual(first);
    }));
  });

  it('il tempo fisico è 0 fino a t = 0 della simulazione, poi cresce linearmente fino alla durata dichiarata', () => {
    const d = makeDive(cfg, origin, views[0]);
    expect(d.yearsAt(0)).toBe(0);
    expect(d.yearsAt(cfg.sim.from)).toBe(0);
    expect(d.yearsAt((cfg.sim.from + cfg.sim.to) / 2)).toBeCloseTo(cfg.sim.years / 2, 6);
    expect(d.yearsAt(cfg.sim.to)).toBeCloseTo(cfg.sim.years, 6);
    expect(d.stageAt(cfg.sim.from - 1e-9)).toBeNull();
    expect(d.stageAt(cfg.sim.from)).toBe('infall');
    expect(d.stageAt(cfg.sim.to - 1e-9)).toBe('disk');
  });

  it('la transizione: 0 prima di morph.from, 1 da morph.to, monotona', () => {
    const d = makeDive(cfg, origin, views[0]);
    expect(d.morphAt(cfg.morph.from)).toBe(0);
    expect(d.morphAt(cfg.morph.to)).toBe(1);
    expect(d.morphAt(cfg.s1)).toBe(0);
    expect(cfg.morph.to).toBeLessThanOrEqual(cfg.sim.from);
    let prev = -1;
    for (let s = 0; s <= d.sEnd; s += 0.01) { const m = d.morphAt(s); expect(m).toBeGreaterThanOrEqual(prev); prev = m; }
  });

  it('la durata della simulazione copre la fine del collasso (e lascia vedere il disco assestato)', async () => {
    const { makeCore, collapseEnd, buildTracks, sampleIc } = await import('./infall');
    const { mulberry32 } = await import('./cells');
    const core = makeCore(cfg.sim.core);
    const tr = buildTracks(core, sampleIc(core, 4000, mulberry32(1)), mulberry32(2));
    expect(cfg.sim.years).toBeGreaterThan(collapseEnd(tr));
  });

  it('camera dopo la transizione: stessa direzione, C¹ in morph.from, semi estensione monotona e uguale su ogni schermo', () => {
    const ds = views.map((v) => makeDive(cfg, origin, v));
    for (const d of ds) {
      const h = 1e-5, m = cfg.morph.from;
      const c0 = d.cameraAt(m - h).pos, c1 = d.cameraAt(m).pos, c2 = d.cameraAt(m + h).pos;
      const v1 = [0, 1, 2].map((k) => (c1[k] - c0[k]) / h), v2 = [0, 1, 2].map((k) => (c2[k] - c1[k]) / h);
      for (let k = 0; k < 3; k++) expect(Math.abs(v2[k] - v1[k])).toBeLessThan(0.6); // px per unità di s (differenze finite, errore O(h)): nessuno scatto di velocità
      // la camera si allontana per inquadrare il nucleo (fino a morph.to), poi si avvicina senza mai risalire
      let prev = d.halfExtentAt(cfg.morph.from) - 1e-6;
      for (let s = cfg.morph.from; s <= cfg.morph.to; s += 0.01) { const e = d.halfExtentAt(s); expect(e).toBeGreaterThanOrEqual(prev - 0.05); prev = e; }
      prev = Infinity;
      for (let s = cfg.morph.to; s <= d.sEnd; s += 0.01) { const e = d.halfExtentAt(s); expect(e).toBeLessThanOrEqual(prev + 1e-9); prev = e; }
    }
    // a ogni fotogramma chiave la porzione di mondo inquadrata è la stessa su ogni dispositivo
    for (const k of [...cfg.sim.frame, ...cfg.solar!.frame]) for (const d of ds) expect(d.halfExtentAt(k.s)).toBeCloseTo(k.half, 6);
  });

  it('il mondo 3D non dipende dal dispositivo: stessa distanza al passaggio su ogni schermo', () => {
    const zs = views.map((v) => makeDive(cfg, origin, v).cameraZ(cfg.s1));
    for (const z of zs) expect(z).toBeCloseTo(cfg.d1, 6);
  });

  it('la parte 3D cade negli stessi s su ogni dispositivo (sincronizzazione del relatore)', () => {
    const ds = views.map((v) => makeDive(cfg, origin, v));
    for (let s = cfg.s1; s <= cfg.solar!.to; s += 0.1) {
      for (const d of ds.slice(1)) {
        if (s <= cfg.morph.from) expect(d.cameraZ(s)).toBeCloseTo(ds[0].cameraZ(s), 6);
        expect(d.breakAt(s)).toBeCloseTo(ds[0].breakAt(s), 9);
        expect(d.morphAt(s)).toBeCloseTo(ds[0].morphAt(s), 9);
        expect(d.yearsAt(s)).toBeCloseTo(ds[0].yearsAt(s), 6);
        expect(d.stageAt(s)).toBe(ds[0].stageAt(s));
      }
    }
  });
});

describe('capitolo 2: tempo logaritmico, tappe, etichette', () => {
  const sol = cfg.solar!;
  const d = makeDive(cfg, origin, views[0]);

  it('il percorso finisce a solar.to con solar.years; il capitolo 1 è invariato', () => {
    expect(d.sEnd).toBe(sol.to);
    expect(d.yearsAt(sol.to)).toBeCloseTo(sol.years, 3);
    expect(d.yearsAt(sol.to + 5)).toBeCloseTo(sol.years, 3);
    expect(d.yearsAt(cfg.sim.to)).toBeCloseTo(cfg.sim.years, 6);
  });
  it('il tempo cresce in modo monotono, è logaritmico (C¹ in ln t) e la sua velocità è continua alla giunzione', () => {
    let prev = -1;
    for (let s = cfg.sim.from; s <= sol.to; s += 0.005) { const t = d.yearsAt(s); expect(t).toBeGreaterThanOrEqual(prev); prev = t; }
    const h = 1e-5, lnT = (s: number) => Math.log(d.yearsAt(s));
    const before = (lnT(cfg.sim.to) - lnT(cfg.sim.to - h)) / h, after = (lnT(cfg.sim.to + h) - lnT(cfg.sim.to)) / h;
    expect(before).toBeCloseTo(1 / (cfg.sim.to - cfg.sim.from), 3); // d ln t / ds = 1/Δs alla fine del capitolo 1
    expect(Math.abs(after - before)).toBeLessThan(5e-3);          // nessuno scatto nella velocità del tempo
    // a regime la velocità è maggiore: il tempo ha davvero fretta
    expect((lnT(sol.to - 1) - lnT(sol.to - 1 - h)) / h).toBeGreaterThan(2 * before);
  });
  it('sAtYears è l\'inversa di yearsAt', () => {
    for (const t of [1e5, 6e5, 7e5, 2e6, 5e6, 4e7, 1e8]) expect(Math.abs(Math.log(d.yearsAt(d.sAtYears(t)) / t))).toBeLessThan(1e-9);
    for (const t of [6e5, 2e6, 5e6, 4e7, 1e8]) expect(Math.abs(Math.log(d.yearsAt(d.sAtYears(t)) / t))).toBeLessThan(1e-9);
  });
  it('le tappe: ordinate, nell\'intervallo del capitolo 2, la prima chiude il capitolo 1 e l\'ultima è la fine', () => {
    expect(d.stops.length).toBe(cfg.stops.length);
    expect(d.stops[0].s).toBeCloseTo(cfg.sim.to, 9);
    expect(d.stops[d.stops.length - 1].s).toBeCloseTo(sol.to, 6);
    for (let k = 1; k < d.stops.length; k++) expect(d.stops[k].s).toBeGreaterThan(d.stops[k - 1].s);
    expect(new Set(d.stops.map((x) => x.key)).size).toBe(d.stops.length);
  });
  it('nextStop: la prima tappa strettamente dopo s', () => {
    expect(d.nextStop(0)!.s).toBeCloseTo(cfg.sim.to, 9);
    expect(d.nextStop(cfg.sim.to)!.key).toBe(d.stops[1].key);
    expect(d.nextStop(cfg.sim.to - 1e-3)!.s).toBeCloseTo(cfg.sim.to, 9);
    expect(d.nextStop(sol.to)).toBeNull();
  });
  it('onestà: simulazione fisica solo fino a sim.to, poi modello schematico', () => {
    expect(d.labelAt(cfg.sim.to)).toBe('simulation');
    expect(d.labelAt(cfg.sim.to + 1e-6)).toBe('schematic');
    expect(d.labelAt(sol.to)).toBe('schematic');
    expect(d.phaseAt(cfg.sim.to)).toBe('sim');
    expect(d.phaseAt(cfg.sim.to + 1e-6)).toBe('solar');
  });
  it('didascalie: una per tappa fisica, nell\'ordine del tempo, e coprono tutto il capitolo 2', () => {
    const stages = [...cfg.sim.stages, ...sol.stages];
    for (let k = 1; k < stages.length; k++) expect(stages[k].from).toBeGreaterThan(stages[k - 1].from);
    expect(d.stageAt(cfg.sim.to + 0.5)).toBe('settle');
    expect(d.stageAt(sol.to)).toBe('final');
    // ogni tappa a tocco cade dentro la didascalia che ne parla
    const at = (key: string) => d.stageAt(d.stops.find((x) => x.key === key)!.s);
    expect(at('planets')).toBe('disk');
    expect(at('ice')).toBe('ice');
    expect(at('gasgone')).toBe('gasgone');
    expect(at('star')).toBe('star');
    expect(at('final')).toBe('final');
  });
  it('la camera nel capitolo 2 inquadra la stessa porzione su ogni schermo e non scatta', () => {
    for (const v of views) {
      const dv = makeDive(cfg, origin, v);
      const h = 1e-5, e = cfg.sim.to;
      const c0 = dv.cameraAt(e - h).pos, c1 = dv.cameraAt(e).pos, c2 = dv.cameraAt(e + h).pos;
      for (let k = 0; k < 3; k++) {
        const v1 = (c1[k] - c0[k]) / h, v2 = (c2[k] - c1[k]) / h;
        expect(Math.abs(v2 - v1)).toBeLessThan(0.05);
      }
      expect(dv.halfExtentAt(sol.to)).toBeCloseTo(4.6, 6);
    }
  });
});
