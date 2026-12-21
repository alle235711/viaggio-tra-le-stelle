/**
 * Rilievo INVENTATO della ricostruzione: da (profilo p, maschera m, dettaglio d) letti dalla mappa di
 * profondità a una quota z, in px immagine. È la stessa formula dello shader (src/sim/shaders.ts):
 * qui serve a ordinare le cellule, a testare e a trovare la quota sopra il puntino.
 */
import { lerp } from './math';

export interface Relief { top: number; back: number; detail: number }

/** z = lerp(−back, top·(p + detail·(d−½)), m): colonna gonfiata davanti, sfondo (stelle) lontano. */
export function reliefZ(p: number, m: number, d: number, r: Relief): number {
  return lerp(-r.back, r.top * (p + r.detail * (d - 0.5)), m);
}

/** Campionamento bilineare di una mappa RGB a 8 bit (0..255) in coordinate texel continue. */
export function sampleRGB(data: Uint8Array | Uint8ClampedArray, size: number, channels: number, u: number, v: number): [number, number, number] {
  const x = Math.min(Math.max(u * size - 0.5, 0), size - 1);
  const y = Math.min(Math.max(v * size - 0.5, 0), size - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, size - 1), y1 = Math.min(y0 + 1, size - 1);
  const fx = x - x0, fy = y - y0;
  const at = (xi: number, yi: number, c: number): number => data[(yi * size + xi) * channels + c] / 255;
  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    out[c] = lerp(lerp(at(x0, y0, c), at(x1, y0, c), fx), lerp(at(x0, y1, c), at(x1, y1, c), fx), fy);
  }
  return out;
}
