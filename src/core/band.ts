/**
 * Banda attorno al bordo della colonna, dove la quota cambia in fretta: lì le cellule devono essere
 * fini, altrimenti i giunti a T fra cellule di lato diverso aprono fessure sul fianco ripido.
 * Tabella delle somme (SAT) per sapere in O(1) se un rettangolo tocca la banda.
 */
export interface Band { size: number; sat: Int32Array; scale: number }

/** `g`: canale «maschera morbida» 0..255 di una mappa size×size con `channels` canali; `scale` = px ritaglio per texel. */
export function buildBand(data: ArrayLike<number>, size: number, channels: number, scale: number, grow = 6, lo = 5, hi = 250): Band {
  const edge = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = data[(y * size + x) * channels + 1];
    if (v > lo && v < hi) edge[y * size + x] = 1;
  }
  // dilatazione separabile di `grow` texel
  const tmp = new Uint8Array(size * size), dil = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    let last = -1e9;
    for (let x = 0; x < size; x++) { if (edge[y * size + x]) last = x; if (x - last <= grow) tmp[y * size + x] = 1; }
    last = 1e9;
    for (let x = size - 1; x >= 0; x--) { if (edge[y * size + x]) last = x; if (last - x <= grow) tmp[y * size + x] = 1; }
  }
  for (let x = 0; x < size; x++) {
    let last = -1e9;
    for (let y = 0; y < size; y++) { if (tmp[y * size + x]) last = y; if (y - last <= grow) dil[y * size + x] = 1; }
    last = 1e9;
    for (let y = size - 1; y >= 0; y--) { if (tmp[y * size + x]) last = y; if (last - y <= grow) dil[y * size + x] = 1; }
  }
  const n = size + 1;
  const sat = new Int32Array(n * n);
  for (let y = 0; y < size; y++) {
    let row = 0;
    for (let x = 0; x < size; x++) { row += dil[y * size + x]; sat[(y + 1) * n + x + 1] = sat[y * n + x + 1] + row; }
  }
  return { size, sat, scale };
}

/** true se il quadrato (x, y, s) in px del ritaglio tocca la banda. */
export function touchesBand(b: Band, x: number, y: number, s: number): boolean {
  const n = b.size + 1;
  const x0 = Math.max(0, Math.floor(x / b.scale)), y0 = Math.max(0, Math.floor(y / b.scale));
  const x1 = Math.min(b.size, Math.ceil((x + s) / b.scale)), y1 = Math.min(b.size, Math.ceil((y + s) / b.scale));
  if (x1 <= x0 || y1 <= y0) return false;
  return b.sat[y1 * n + x1] - b.sat[y0 * n + x1] - b.sat[y1 * n + x0] + b.sat[y0 * n + x0] > 0;
}
