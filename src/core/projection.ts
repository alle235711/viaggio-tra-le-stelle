/**
 * Proiezione prospettica «a foro stenopeico» e corrispondenza fra l'inquadratura di OpenSeadragon
 * e la camera di Three.js. Serve ai test (e a verificare la matematica del passaggio invisibile).
 */
import type { CameraState, OriginViewport, ViewSize } from './dive';

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

/** Pixel CSS (origine in alto a sinistra) in cui la camera vede il punto P; null se alle spalle. */
export function project(cam: CameraState, view: ViewSize, P: V3): [number, number] | null {
  const fwd = norm(sub(cam.target, cam.pos));
  // «su» del mondo = +y; se la camera guarda dritto in basso, +y è comunque ben definito
  const upRef: V3 = Math.abs(fwd[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0];
  const right = norm(cross(fwd, upRef));
  const up = cross(right, fwd);
  const v = sub(P, cam.pos);
  const zc = dot(v, fwd);
  if (zc <= 1e-9) return null;
  const f = view.h / 2 / Math.tan((cam.fovY * Math.PI) / 360);
  return [view.w / 2 + (f * dot(v, right)) / zc, view.h / 2 - (f * dot(v, up)) / zc];
}

/** Pixel CSS in cui OpenSeadragon mostra il punto (x,y) dell'immagine. */
export function osdProject(vp: OriginViewport, view: ViewSize, x: number, y: number): [number, number] {
  return [view.w / 2 + (x - vp.cx) * vp.zoom, view.h / 2 + (y - vp.cy) * vp.zoom];
}
