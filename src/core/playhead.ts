/**
 * Avanzamento del parametro di percorso s nel tempo. Funzione pura: la usa il ciclo di animazione del
 * controller e la provano i test.
 *
 *  - avanti (dir = +1): si ferma al limite `lim` (la foto aspetta finché la scena 3D non è pronta);
 *    a `sEnd` la riproduzione si ferma.
 *  - indietro (dir = −1): arrivati a `sStart` il viaggio finisce (`ended`) e si torna alla foto.
 *  - Il fine-corsa iniziale NON è una fine: toccare un puntino parte da s = sStart con dir = +1 e dt = 0.
 */
export interface Playhead { s: number; dir: -1 | 0 | 1; ended: boolean }

export function advance(
  cur: { s: number; dir: -1 | 0 | 1 },
  dt: number,
  rate: number,
  b: { sStart: number; sEnd: number; lim: number },
): Playhead {
  if (cur.dir === 0) return { s: cur.s, dir: 0, ended: false };
  let s = cur.s + cur.dir * rate * dt;
  let dir: -1 | 0 | 1 = cur.dir;
  if (dir < 0 && s <= b.sStart) return { s: b.sStart, dir: 0, ended: true };
  if (s < b.sStart) s = b.sStart;
  if (s >= b.lim) { s = b.lim; if (b.lim >= b.sEnd) dir = 0; }
  return { s, dir, ended: false };
}
