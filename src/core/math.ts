/** Utilità numeriche pure. */
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Smoothstep di Hermite su [0,1] (derivata nulla agli estremi). */
export const smooth01 = (x: number): number => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
export const smoothstep = (a: number, b: number, x: number): number => smooth01((x - a) / (b - a));
