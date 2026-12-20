/** Utilità numeriche pure. */
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Smoothstep di Hermite su [0,1] (derivata nulla agli estremi). */
export const smooth01 = (x: number): number => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
export const smoothstep = (a: number, b: number, x: number): number => smooth01((x - a) / (b - a));

/**
 * Interpolazione cubica di Hermite monotona (Fritsch–Carlson) con derivata iniziale assegnata d0.
 * Serve per i fotogrammi chiave della camera, in ln(distanza): C¹ con il tratto precedente, mai oscillazioni
 * (un dato monotono resta monotono, salvo la derivata iniziale di segno opposto). Fuori da [xs[0], xs[n−1]] resta costante.
 */
export function pchip(xs: readonly number[], ys: readonly number[], d0: number): (x: number) => number {
  const n = xs.length;
  if (n < 2 || ys.length !== n) throw new Error('pchip: servono almeno due nodi');
  const h = new Array<number>(n - 1), del = new Array<number>(n - 1);
  for (let k = 0; k < n - 1; k++) {
    h[k] = xs[k + 1] - xs[k];
    if (!(h[k] > 0)) throw new Error('pchip: i nodi devono essere crescenti');
    del[k] = (ys[k + 1] - ys[k]) / h[k];
  }
  const m = new Array<number>(n).fill(0);
  for (let k = 1; k < n - 1; k++) {
    if (del[k - 1] * del[k] <= 0) { m[k] = 0; continue; }
    const w1 = 2 * h[k] + h[k - 1], w2 = h[k] + 2 * h[k - 1];
    m[k] = (w1 + w2) / (w1 / del[k - 1] + w2 / del[k]); // media armonica pesata
  }
  // derivata iniziale: quella data (la continuità C¹ ha la precedenza). Se ha il segno del dato è limitata perché il
  // primo tratto resti monotono (|m| ≤ 3|Δ|); se ha il segno opposto, il primo tratto ha un'unica piccola inversione.
  m[0] = Math.sign(d0) === Math.sign(del[0]) ? Math.sign(d0) * Math.min(Math.abs(d0), 3 * Math.abs(del[0])) : d0;
  m[n - 1] = n > 2 ? del[n - 2] : m[0];
  return (x: number): number => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
    const t = (x - xs[lo]) / h[lo], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[lo] + (t3 - 2 * t2 + t) * h[lo] * m[lo] + (-2 * t3 + 3 * t2) * ys[lo + 1] + (t3 - t2) * h[lo] * m[lo + 1];
  };
}
