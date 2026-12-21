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
      for (let s = cfg.s1; s <= cfg.collapse.from; s += 0.01) {
        const z = d.cameraZ(s);
        expect(z).toBeLessThanOrEqual(prev + 1e-9);
        prev = z;
      }
      const sCross = d.sAtCameraZ(cfg.surfaceAtDot);
      expect(sCross).toBeGreaterThan(d.sAtCameraZ(cfg.breakDist[0]));
      expect(sCross).toBeLessThan(cfg.collapse.from);
      expect(d.cameraZ(cfg.collapse.from)).toBeLessThan(cfg.surfaceAtDot); // a riposo siamo dentro la nube
    });

    it(`${tag}: la rottura inizia dopo il passaggio, finisce prima del collasso, è monotona`, () => {
      expect(d.breakAt(cfg.s1)).toBe(0);
      expect(d.breakAt(cfg.collapse.from)).toBeCloseTo(1, 6);
      let prev = -1;
      for (let s = 0; s <= d.sEnd; s += 0.01) { const b = d.breakAt(s); expect(b).toBeGreaterThanOrEqual(prev - 1e-12); prev = b; }
    });
  }

  it('onestà: l’etichetta passa da foto a ricostruzione esattamente al passaggio', () => {
    const d = makeDive(cfg, origin, views[0]);
    expect(d.labelAt(cfg.s1 - 1e-9)).toBe('photo');
    expect(d.labelAt(cfg.s1)).toBe('reconstruction');
    expect(d.labelAt(cfg.collapse.from - 1e-9)).toBe('reconstruction');
    expect(d.labelAt(cfg.collapse.from)).toBe('simulation');
    expect(d.phaseAt(cfg.s1 - 1e-9)).toBe('photo');
    expect(d.phaseAt(cfg.s1)).toBe('volume');
  });

  it('ogni funzione dipende solo da s: si può scorrere in qualunque ordine (avanti e indietro)', () => {
    const d = makeDive(cfg, origin, views[1]);
    fc.assert(fc.property(fc.array(fc.double({ min: 0, max: 4.6, noNaN: true }), { minLength: 2, maxLength: 30 }), (ss) => {
      const snap = (s: number): string => JSON.stringify([d.viewportAt(s), d.cameraAt(s), d.breakAt(s), d.tauAt(s), d.yearsAt(s), d.labelAt(s)]);
      const first = ss.map(snap);
      const shuffled = [...ss].reverse().map(snap).reverse();
      expect(shuffled).toEqual(first);
    }));
  });

  it('il tempo fisico è 0 prima del collasso e cresce fino alla durata dichiarata', () => {
    const d = makeDive(cfg, origin, views[0]);
    expect(d.yearsAt(0)).toBe(0);
    expect(d.yearsAt(cfg.collapse.from)).toBe(0);
    expect(d.yearsAt(cfg.collapse.to)).toBeCloseTo(cfg.collapseYears, 6);
    expect(d.yearsAt(cfg.collapse.to + 10)).toBeCloseTo(cfg.collapseYears, 6);
  });

  it('il mondo 3D non dipende dal dispositivo: stessa distanza al passaggio su ogni schermo', () => {
    const zs = views.map((v) => makeDive(cfg, origin, v).cameraZ(cfg.s1));
    for (const z of zs) expect(z).toBeCloseTo(cfg.d1, 6);
  });

  it('la parte 3D cade negli stessi s su ogni dispositivo (sincronizzazione del relatore)', () => {
    const ds = views.map((v) => makeDive(cfg, origin, v));
    for (let s = cfg.s1; s <= cfg.collapse.to; s += 0.1) {
      for (const d of ds.slice(1)) {
        expect(d.cameraZ(s)).toBeCloseTo(ds[0].cameraZ(s), 6);
        expect(d.breakAt(s)).toBeCloseTo(ds[0].breakAt(s), 9);
        expect(d.yearsAt(s)).toBeCloseTo(ds[0].yearsAt(s), 6);
      }
    }
  });
});
