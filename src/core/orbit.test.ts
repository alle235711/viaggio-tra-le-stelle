import { describe, expect, it } from 'vitest';
import { PITCH_LIMIT, clampPitch, orbitView, rotateAbout, wrapAngle, type V3 } from './orbit';

const norm = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const near = (a: V3, b: V3, eps = 1e-9) => { for (let i = 0; i < 3; i++) expect(Math.abs(a[i] - b[i])).toBeLessThan(eps); };

const rel: V3 = [3, 4, 12];            // |rel| = 13
const up: V3 = [0, 1, 0];
const axis: V3 = [0.2, 0.9, 0.1];

describe('rotateAbout', () => {
  it('ruota di 90° attorno a z: x → y', () => near(rotateAbout([1, 0, 0], [0, 0, 1], Math.PI / 2), [0, 1, 0]));
  it('conserva la norma e l\'asse', () => {
    const k: V3 = [0, 0, 1];
    expect(norm(rotateAbout(rel, k, 0.7))).toBeCloseTo(13, 12);
    near(rotateAbout([0, 0, 5], k, 1.3), [0, 0, 5]);
  });
});

describe('orbitView', () => {
  it('identità a (0,0) e a peso 0', () => {
    const a = orbitView(rel, up, axis, 0, 0);
    near(a.rel, rel); near(a.up, up);
    const b = orbitView(rel, up, axis, 2.1, 0.8, 0);
    near(b.rel, rel); near(b.up, up);
  });
  it('conserva |rel| e l\'angolo fra rel e up', () => {
    for (const [y, p] of [[0.4, 0.3], [-2.2, -0.9], [5.1, 1.0], [Math.PI, 0.5]] as const) {
      const r = orbitView(rel, up, axis, y, p);
      expect(norm(r.rel)).toBeCloseTo(13, 10);
      expect(norm(r.up)).toBeCloseTo(1, 10);
      expect(dot(r.rel, r.up)).toBeCloseTo(dot(rel, up), 10);
    }
  });
  it('un giro completo di yaw è l\'identità', () => {
    const r = orbitView(rel, up, axis, 2 * Math.PI, 0);
    near(r.rel, rel, 1e-9); near(r.up, up, 1e-9);
  });
  it('yaw: la distanza dall\'asse e la quota lungo l\'asse restano fisse', () => {
    const a = axis.map((x) => x / norm(axis)) as unknown as V3;
    for (const y of [0.3, 1.7, -2.5]) {
      const r = orbitView(rel, up, axis, y, 0).rel;
      expect(dot(r, a)).toBeCloseTo(dot(rel, a), 10);
    }
  });
  it('yaw e pitch non commutano nel verso giusto: il pitch agisce sull\'asse destro DOPO lo yaw', () => {
    const yawFirst = orbitView(rel, up, axis, 0.9, 0.4).rel;
    // stesso risultato scomponendo: prima solo yaw, poi pitch sulla vista già ruotata
    const y = orbitView(rel, up, axis, 0.9, 0);
    const p = orbitView(y.rel, y.up, axis, 0, 0.4).rel;
    near(yawFirst, p, 1e-9);
  });
  it('pitch > 0 alza la camera (rel guadagna componente lungo up), pitch < 0 la abbassa', () => {
    const flat: V3 = [0, 0, 10];
    expect(orbitView(flat, up, axis, 0, 0.5).rel[1]).toBeGreaterThan(0);
    expect(orbitView(flat, up, axis, 0, -0.5).rel[1]).toBeLessThan(0);
    expect(orbitView(flat, up, axis, 0, 0.5).rel[1]).toBeCloseTo(10 * Math.sin(0.5), 10);
  });
  it('il pitch è limitato: oltre PITCH_LIMIT non cambia più la vista', () => {
    expect(clampPitch(9)).toBe(PITCH_LIMIT);
    expect(clampPitch(-9)).toBe(-PITCH_LIMIT);
    const a = orbitView(rel, up, axis, 0, PITCH_LIMIT), b = orbitView(rel, up, axis, 0, 50);
    near(a.rel, b.rel, 1e-9);
  });
  it('con un asse orientato verso l\'alto, yaw > 0 sposta a destra il lato vicino (camera su +z, su +y, destra +x)', () => {
    // camera in (0,0,10) che guarda l'origine: il punto (0,0,1) è sul lato vicino; con yaw>0 va verso +x
    const near3: V3 = [0, 0, 1];
    const r = rotateAbout(near3, [0, 1, 0], 0.3);          // moto del punto per «sistema ruota di +yaw»
    expect(r[0]).toBeGreaterThan(0);
    // e la camera, ruotata di −yaw, vede lo stesso: coerenza con orbitView
    const v = orbitView([0, 0, 10], [0, 1, 0], [0, 1, 0], 0.3, 0).rel;
    const back = rotateAbout(v, [0, 1, 0], 0.3);          // rimettendo il sistema a posto la camera tornerebbe in (0,0,10)
    near(back, [0, 0, 10], 1e-9);
  });
});

describe('wrapAngle', () => {
  it('porta in (−π, π]', () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(2 * Math.PI + 0.2)).toBeCloseTo(0.2, 12);
    expect(wrapAngle(-2 * Math.PI - 0.2)).toBeCloseTo(-0.2, 12);
    expect(wrapAngle(Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapAngle(-Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapAngle(7 * Math.PI)).toBeCloseTo(Math.PI, 10);
  });
});
