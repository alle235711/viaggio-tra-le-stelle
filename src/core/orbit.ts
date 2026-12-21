/**
 * Rotazione della vista attorno a un centro (interazione dell'utente: non fa parte del percorso s).
 *
 * Due gradi di libertà, come un mappamondo che si prende con un dito:
 *   yaw    rotazione del SISTEMA attorno all'asse `axis` (la normale del disco) passante per il centro;
 *   pitch  rialzo della camera sopra il piano del disco, attorno all'asse destro della camera.
 * Stato (yaw, pitch) = (0, 0) è l'identità: la vista del percorso resta esattamente quella di dive.cameraAt(s).
 *
 * Convenzioni (v = vettore camera − centro, u = «su» della camera):
 *   yaw > 0   il sistema ruota di +yaw attorno a `axis` (regola della mano destra) visto da una camera ferma:
 *             equivale a ruotare la camera di −yaw. Con `axis` orientato verso l'alto dello schermo, il lato vicino
 *             all'osservatore si sposta a destra: un trascinamento verso destra dà yaw > 0.
 *   pitch > 0 la camera sale (si avvicina alla verticale del piano), 0 ≤ |pitch| ≤ PITCH_LIMIT.
 * Il limite impedisce di scavalcare il polo (immagine capovolta) e rende la mappa (yaw, pitch) → vista iniettiva.
 * Tutte le rotazioni conservano |v| e l'ortogonalità fra v e u.
 */
export type V3 = readonly [number, number, number];

/** Rialzo massimo/minimo (rad): ~60°. */
export const PITCH_LIMIT = 1.05;

const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const n = norm(a); return n > 0 ? [a[0] / n, a[1] / n, a[2] / n] : [0, 0, 0]; };

/** Formula di Rodrigues: rotazione di `v` di `angle` attorno all'asse UNITARIO `k`. */
export function rotateAbout(v: V3, k: V3, angle: number): V3 {
  const c = Math.cos(angle), s = Math.sin(angle), kv = dot(k, v), kxv = cross(k, v);
  return [
    v[0] * c + kxv[0] * s + k[0] * kv * (1 - c),
    v[1] * c + kxv[1] * s + k[1] * kv * (1 - c),
    v[2] * c + kxv[2] * s + k[2] * kv * (1 - c),
  ];
}

export const clampPitch = (p: number): number => (p < -PITCH_LIMIT ? -PITCH_LIMIT : p > PITCH_LIMIT ? PITCH_LIMIT : p);

/** Porta l'angolo in (−π, π]: «Riporta la vista» torna indietro per la via più corta. */
export function wrapAngle(a: number): number {
  const t = 2 * Math.PI;
  const r = a - t * Math.floor((a + Math.PI) / t);
  return r === -Math.PI ? Math.PI : r;
}

/**
 * Vista ruotata: (rel, up) → (rel', up'). `axis` non deve essere nullo (si normalizza). `weight` ∈ [0,1] scala entrambi
 * gli angoli (usato per introdurre la rotazione in modo graduale lungo s).
 */
export function orbitView(rel: V3, up: V3, axis: V3, yaw: number, pitch: number, weight = 1): { rel: V3; up: V3 } {
  const w = weight < 0 ? 0 : weight > 1 ? 1 : weight;
  const a = unit(axis);
  const psi = yaw * w;
  // il sistema ruota di +yaw: la camera di −yaw
  const rel1 = rotateAbout(rel, a, -psi), up1 = rotateAbout(up, a, -psi);
  const right = unit(cross(up1, rel1));      // asse destro della camera (guarda verso −rel)
  // R(right, φ) porta la camera verso −u (in basso) per φ > 0: il rialzo è quindi −φ
  const phi = -clampPitch(pitch) * w;
  return { rel: rotateAbout(rel1, right, phi), up: rotateAbout(up1, right, phi) };
}
