/**
 * Collasso di un nucleo denso in rotazione, a forma chiusa. Funzione ESPLICITA del tempo fisico t:
 * nessuno stato nascosto, quindi si scorre avanti e indietro senza errori e «segui il relatore» sincronizza s.
 *
 * Il modello (tutto in UA, anni, masse solari):
 *
 *  1. Nucleo = sfera isoterma singolare (SIS), ρ = c_s²/(2πG r²), a riposo, che ruota rigidamente con Ω0.
 *     Massa interna M(<r) = 2 c_s² r / G ⇒ con particelle di massa uguale, i raggi iniziali sono uniformi in r.
 *  2. Collasso «da dentro a fuori» (Shu 1977): un'onda di espansione r_ew = c_s·t porta ogni guscio in caduta
 *     libera. Il guscio iniziale r0 parte da fermo al tempo t_rel = r0 / c_s.
 *  3. Approssimazione balistica (Ulrich 1976, Cassen & Moosman 1981): ogni guscio cade sulla massa che ha
 *     dentro, M_i = 2 c_s² r0 / G, conservata (nessun incrocio di gusci), con la sua velocità tangenziale
 *     Ω0·r0·sinθ0. È un'orbita kepleriana con apoastro r0: si risolve in forma chiusa (equazione di Keplero).
 *  4. Atterraggio: la traiettoria attraversa il piano equatoriale a r = p = j²/(G M_i) (il semilato retto)
 *     e lì si scontra con la sua immagine speculare dell'altro emisfero. Da quel momento la particella
 *     sta nel disco, con il momento angolare assiale j_z = Ω0 r0² sin²θ0 conservato, e relaxa verso l'orbita
 *     circolare r_c = j_z² / (G M_c) in un tempo di smorzamento τ_s (scelto, non calcolato).
 *     M_c = massa già caduta al momento dell'atterraggio (stella + disco interno).
 *  5. Se r_c < r_sink la particella è accresciuta sulla stella.
 *
 * Verifiche di consistenza con la letteratura (src/core/infall.test.ts):
 *   ṁ = 0,975 c_s³/G = 1,54·10⁻⁶ M☉/anno a 10 K (McKee & Ostriker 2007, eq. 44),
 *   R_d,max = 3 β_rot R0 (stessa fonte, eq. 45), R_d ∝ t³ (Cassen & Moosman 1981).
 *
 * Limiti dichiarati: nessun campo magnetico (con i campi il disco cresce circa linearmente col tempo),
 * nessuna pressione né autogravità fra le particelle, nessun incrocio di gusci, disco senza viscosità
 * (non si allarga), orbita nel disco circolarizzata con tempo di smorzamento scelto. La rotazione nel disco
 * è rallentata di un fattore ROT_SLOWDOWN per essere visibile (altrimenti ruoterebbe centinaia di volte per fotogramma).
 */
import { smoothstep } from './math';

// ---- costanti fisiche (SI) e unità -----------------------------------------------------------------------
const K_B = 1.380649e-23;
const M_H = 1.6735575e-27;
const AU_M = 1.495978707e11;
const YR_S = 3.15576e7; // anno giuliano
/** G in UA³ M☉⁻¹ anno⁻² (a meno di 10⁻⁴: GM☉ = 4π² UA³/anno²). */
export const G = 4 * Math.PI * Math.PI;
export const ROT_SLOWDOWN = 3000;

/** Velocità del suono isoterma, in UA/anno. */
export const soundSpeed = (T: number, mu: number): number => (Math.sqrt((K_B * T) / (mu * M_H)) * YR_S) / AU_M;

export interface CoreParams {
  /** temperatura del nucleo, K */
  T: number;
  /** peso molecolare medio (gas molecolare con He) */
  mu: number;
  /** raggio del nucleo, UA */
  R0: number;
  /** energia rotazionale / gravitazionale di una sfera uniforme (Goodman et al. 1993) */
  betaRot: number;
  /** raggio sotto il quale il gas è accresciuto sulla stella, UA */
  rSink: number;
  /** tempo di smorzamento dell'orbita dopo l'atterraggio, anni */
  tauSettle: number;
}

export interface Core extends CoreParams {
  cs: number;
  /** massa totale del nucleo (SIS entro R0), M☉ */
  M0: number;
  /** velocità angolare, rad/anno */
  omega0: number;
  /** tasso di caduta di Shu, M☉/anno */
  mdot: number;
}

export function makeCore(p: CoreParams): Core {
  const cs = soundSpeed(p.T, p.mu);
  const M0 = (2 * cs * cs * p.R0) / G;
  const omega0 = Math.sqrt((3 * p.betaRot * G * M0) / p.R0 ** 3);
  return { ...p, cs, M0, omega0, mdot: (0.975 * cs ** 3) / G };
}

/** Condizioni iniziali: i raggi sono ordinati (indice = rango), le direzioni isotrope e casuali. */
export interface Ic { r0: Float64Array; cosTh: Float64Array; phi0: Float64Array }

export function sampleIc(core: Core, n: number, rnd: () => number): Ic {
  const r0 = new Float64Array(n), cosTh = new Float64Array(n), phi0 = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    r0[i] = (core.R0 * (i + 0.5)) / n; // massa uguale ⇒ M(<r) ∝ r ⇒ r uniforme
    cosTh[i] = 2 * rnd() - 1;
    phi0[i] = 2 * Math.PI * rnd();
  }
  return { r0, cosTh, phi0 };
}

export interface Tracks {
  n: number;
  core: Core;
  /** apoastro (posizione iniziale): direzione unitaria r̂0 e raggio r0 */
  r0: Float64Array; r0hat: Float64Array;
  /** orbita kepleriana del guscio */
  tRel: Float64Array; a: Float64Array; e: Float64Array; nMean: Float64Array;
  /** atterraggio nel disco */
  tL: Float64Array; p: Float64Array; rc: Float64Array; phiL: Float64Array; omegaVis: Float64Array;
  accreted: Uint8Array;
  /** numero gaussiano fisso per lo spessore verticale del disco */
  g: Float64Array;
  /** tempi di atterraggio ordinati (per la massa centrale) */
  sortedL: Float64Array;
  /** tempi di atterraggio, ordinati, delle sole particelle accresciute sulla stella */
  accL: Float64Array;
  /** massa di una particella, M☉ */
  mp: number;
}

/** Anomalia eccentrica E ∈ [π, 2π] da E − e sinE = Mn, Newton con rete di sicurezza (bisezione). */
export function keplerE(Mn: number, e: number): number {
  let lo = Math.PI, hi = 2 * Math.PI;
  let E = Math.min(Math.max(Mn, lo), hi);
  for (let k = 0; k < 40; k++) {
    const f = E - e * Math.sin(E) - Mn;
    if (f > 0) hi = E; else lo = E;
    const d = 1 - e * Math.cos(E);
    let En = E - f / d;
    if (!(En > lo && En < hi)) En = 0.5 * (lo + hi);
    if (Math.abs(En - E) < 1e-14) { E = En; break; }
    E = En;
  }
  return E;
}

export function buildTracks(core: Core, ic: Ic, rnd: () => number): Tracks {
  const n = ic.r0.length;
  const t: Tracks = {
    n, core, r0: ic.r0,
    r0hat: new Float64Array(3 * n),
    tRel: new Float64Array(n), a: new Float64Array(n), e: new Float64Array(n), nMean: new Float64Array(n),
    tL: new Float64Array(n), p: new Float64Array(n), rc: new Float64Array(n), phiL: new Float64Array(n),
    omegaVis: new Float64Array(n), accreted: new Uint8Array(n), g: new Float64Array(n),
    sortedL: new Float64Array(n), accL: new Float64Array(0), mp: core.M0 / n,
  };
  const jz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r0 = ic.r0[i], c = ic.cosTh[i], s = Math.sqrt(Math.max(0, 1 - c * c)), phi0 = ic.phi0[i];
    const mu = 2 * core.cs * core.cs * r0; // G·M_i, con M_i = 2 c_s² r0 / G
    const q = Math.min(0.999, (core.omega0 * core.omega0 * r0 * r0 * s * s) / (2 * core.cs * core.cs)); // = p/r0
    const e = 1 - q, a = r0 / (2 - q), nMean = Math.sqrt(mu / a ** 3);
    const EL = 2 * Math.PI - Math.acos(e); // cosE = e: la traiettoria attraversa l'equatore
    const MnL = EL - e * Math.sin(EL);
    t.tRel[i] = r0 / core.cs;
    t.a[i] = a; t.e[i] = e; t.nMean[i] = nMean; t.p[i] = q * r0;
    t.tL[i] = t.tRel[i] + (MnL - Math.PI) / nMean;
    t.r0hat[3 * i] = s * Math.cos(phi0); t.r0hat[3 * i + 1] = s * Math.sin(phi0); t.r0hat[3 * i + 2] = c;
    t.phiL[i] = phi0 + Math.PI / 2; // t̂ = ẑ × r̂0 / sinθ0
    jz[i] = core.omega0 * r0 * r0 * s * s;
    // Box–Muller
    const u1 = Math.max(1e-12, rnd()), u2 = rnd();
    t.g[i] = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }
  // massa centrale al momento dell'atterraggio: particelle già atterrate, nell'ordine dei tempi di atterraggio
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => t.tL[x] - t.tL[y] || x - y);
  order.forEach((idx, rank) => {
    t.sortedL[rank] = t.tL[idx];
    const Mc = t.mp * (rank + 1);
    const rc = (jz[idx] * jz[idx]) / (G * Mc);
    t.rc[idx] = Math.max(rc, 1e-6);
    t.accreted[idx] = rc < core.rSink ? 1 : 0;
    const omegaK = Math.sqrt((G * Mc) / (t.rc[idx] ** 3));
    t.omegaVis[idx] = omegaK / ROT_SLOWDOWN;
  });
  const acc: number[] = [];
  for (let i = 0; i < n; i++) if (t.accreted[i]) acc.push(t.tL[i]);
  t.accL = Float64Array.from(acc).sort();
  return t;
}

/** Posizione di ciascun elemento nell'ordinamento crescente (a parità, vince l'indice minore). */
export function rankByValue(v: ArrayLike<number>): Uint32Array {
  const n = v.length;
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => v[x] - v[y] || x - y);
  const rank = new Uint32Array(n);
  order.forEach((idx, r) => { rank[idx] = r; });
  return rank;
}

/** Massa già caduta al centro (stella + disco) al tempo t, M☉. */
export function centralMassAt(tr: Tracks, t: number): number {
  let lo = 0, hi = tr.n;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (tr.sortedL[mid] <= t) lo = mid + 1; else hi = mid; }
  return lo * tr.mp;
}

const upperBound = (a: Float64Array, t: number): number => {
  let lo = 0, hi = a.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid] <= t) lo = mid + 1; else hi = mid; }
  return lo;
};

/** Massa della protostella (particelle accresciute) al tempo t, M☉. */
export const starMassAt = (tr: Tracks, t: number): number => upperBound(tr.accL, t) * tr.mp;

/** Tasso di accrescimento sulla stella mediato su una finestra [t−w, t+w] (M☉/anno). */
export function accretionRateAt(tr: Tracks, t: number, w: number): number {
  const a = Math.max(0, t - w), b = t + w;
  return (starMassAt(tr, b) - starMassAt(tr, a)) / (b - a);
}

/** Raggio del disco al tempo t: il massimo di r_c fra le particelle già atterrate, UA. */
export function diskRadiusAt(tr: Tracks, t: number): number {
  let r = 0;
  for (let i = 0; i < tr.n; i++) if (tr.tL[i] <= t && !tr.accreted[i]) r = Math.max(r, tr.rc[i]);
  return r;
}

export interface State { x: number; y: number; z: number; /** 0 gas freddo … 1 gas caldo; −1 accresciuta sulla stella */ heat: number }

const TAU_COOL = 4e4;
/** Spessore del disco: H/r ≈ 0,05 (r/100 UA)^¼. */
export const diskScale = (r: number): number => 0.05 * r * Math.pow(Math.max(r, 1e-3) / 100, 0.25);

/** Posizione e «calore» della particella i al tempo t, nel sistema in cui l'asse di rotazione è z. */
export function stateAt(tr: Tracks, i: number, t: number, out: State): State {
  const rx = tr.r0hat[3 * i], ry = tr.r0hat[3 * i + 1], rz = tr.r0hat[3 * i + 2];
  const a = tr.a[i], e = tr.e[i];
  out.heat = 0;
  if (t <= tr.tRel[i]) {
    const r = a * (1 + e);
    out.x = r * rx; out.y = r * ry; out.z = r * rz;
    return out;
  }
  if (t < tr.tL[i]) {
    const E = keplerE(Math.PI + tr.nMean[i] * (t - tr.tRel[i]), e);
    const s = Math.hypot(rx, ry);
    const tx = s > 1e-6 ? -ry / s : 0, ty = s > 1e-6 ? rx / s : 1; // t̂
    const A = a * (e - Math.cos(E)), B = -a * Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E);
    out.x = A * rx + B * tx; out.y = A * ry + B * ty; out.z = A * rz;
    return out;
  }
  const dt = t - tr.tL[i];
  if (tr.accreted[i]) { out.x = out.y = out.z = 0; out.heat = -1; return out; }
  const k = Math.exp(-dt / tr.core.tauSettle);
  const r = tr.rc[i] + (tr.p[i] - tr.rc[i]) * k;
  const phi = tr.phiL[i] + tr.omegaVis[i] * dt;
  out.x = r * Math.cos(phi); out.y = r * Math.sin(phi);
  out.z = diskScale(r) * tr.g[i] * (1 - k);
  const floor = 0.28 * (1 - smoothstep(1.0, 2.5, Math.log10(tr.rc[i])));
  out.heat = floor + (0.9 - floor) * Math.exp(-dt / TAU_COOL);
  return out;
}

/** Fine del collasso: quando l'ultimo guscio atterra, anni. */
export const collapseEnd = (tr: Tracks): number => tr.sortedL[tr.n - 1];
