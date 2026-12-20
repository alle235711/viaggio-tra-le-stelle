/**
 * Capitolo 2 — dal disco ai pianeti. È un MODELLO SCHEMATICO, non una simulazione fisica: i tempi seguono la
 * letteratura (SOURCES.md, sezione 5), le orbite finali sono quelle vere, la dinamica intermedia è una legge esplicita
 * e dichiarata. Come il capitolo 1 è una funzione esplicita del tempo t (anni dall'inizio del collasso): nessuno stato,
 * quindi scorrere avanti e indietro è esatto. La stessa matematica gira nello shader (src/sim/solarGlsl.ts).
 *
 * Le particelle sono le stesse del capitolo 1 (e, prima ancora, le cellule della foto Webb). Quelle cadute sulla stella
 * restano la stella. Le altre, al tempo t1 = fine del capitolo 1, hanno raggio r1 e azimut φ1 (la simulazione fisica):
 *  – il modello del capitolo 1 non risolve il disco interno (buco a rSink = 10 UA) né le zone oltre ~110 UA, mentre il
 *    Sistema Solare occupa 0,3–60 UA: i raggi si ridistribuiscono, in modo monotono (l'ordine non cambia), sui raggi
 *    di destinazione r_T. Fisicamente è la deriva radiale di gas e granelli;
 *  – ogni granello è «gas» (alone che si disperde fra gas.from e gas.to) o «solido» (polvere e ghiaccio);
 *  – un solido nella zona di alimentazione di un pianeta ne viene assorbito al tempo t_acc, scelto in modo che la
 *    frazione assorbita al tempo t sia M(t)/M_finale: la massa del pianeta mostrata e le particelle tornano;
 *  – un solido fuori dalle zone (fascia degli asteroidi, fascia di Kuiper) resta.
 * I raggi si DISEGNANO in scala logaritmica (dichiarata): in scala lineare Mercurio starebbe a un pixel dalla stella.
 */
import { clamp, pchip, smoothstep } from './math';

export interface PlanetDef {
  id: string;
  /** semiasse maggiore attuale, UA */
  a: number;
  /** massa attuale, masse terrestri */
  mass: number;
  /** crescita: frazione della massa finale (0 → 1) ai tempi dati (anni dall'inizio del collasso), interpolata in ln t */
  knots: readonly (readonly [number, number])[];
  /** zona di alimentazione schematica, UA */
  zone: readonly [number, number];
  kind: 'rocky' | 'giant' | 'ice';
  /** azimut iniziale (rad), solo per disporre i pianeti sul disegno */
  phi0: number;
  /** colore (sRGB lineare, 0..1) del disco del pianeta */
  color: readonly [number, number, number];
}

export interface SolarConfig {
  planets: readonly PlanetDef[];
  /** linea del ghiaccio dell'acqua, UA (ESO eso1626: ~3 UA attorno a una stella giovane di tipo solare) */
  iceLine: number;
  /** raggio minimo e massimo di destinazione dei granelli, UA */
  rMin: number;
  rMax: number;
  /** il gas si disperde fra queste due date (anni) */
  gas: { from: number; to: number };
  /** frazione dei granelli del disco che rappresentano gas */
  gasFraction: number;
  /** i raggi hanno raggiunto la destinazione a questa data (anni) */
  redistribution: number;
  /** scala logaritmica del disegno: ρ(r) = ρmax · ln(1 + r/r0) / ln(1 + rMax/r0), in px del mondo */
  display: { rhoMax: number; r0: number };
  /**
   * rotazione mostrata (NON fisica, solo per vedere il moto): dφ/d ln t = Ω(r)·f(ln t/t1), Ω(r) = κ (r² + rs²)^(−3/4) (kepleriana
   * per r ≫ rs, satura all'interno) e f = floor + (1 − floor)·exp(−lt/tau): parte alla velocità del capitolo 1 (continuità), poi rallenta
   */
  spin: { kappa: number; rs: number; floor: number; tau: number };
  /** alone della protostella (px CSS): da `from` a `to` fra t0 e t1 anni, in ln t (contrazione fino alla sequenza principale) */
  glow: { from: number; to: number; t0: number; t1: number };
}

// ------------------------------------------------------------------ crescita dei pianeti

export interface Growth {
  /** frazione della massa finale al tempo t */
  at(t: number): number;
  /** tempo (anni) a cui la frazione vale u ∈ (0,1) */
  inv(u: number): number;
  /** primo e ultimo tempo dei nodi */
  t0: number;
  t1: number;
}

export function makeGrowth(p: PlanetDef): Growth {
  const xs = p.knots.map((k) => Math.log(k[0])), ys = p.knots.map((k) => k[1]);
  if (ys[0] !== 0 || ys[ys.length - 1] !== 1) throw new Error(`crescita di ${p.id}: i nodi devono andare da 0 a 1`);
  for (let k = 1; k < ys.length; k++) if (!(ys[k] >= ys[k - 1])) throw new Error(`crescita di ${p.id}: non monotona`);
  const f = pchip(xs, ys, 0);
  const at = (t: number): number => (t <= 0 ? 0 : clamp(f(Math.log(t))));
  const lo0 = xs[0], hi0 = xs[xs.length - 1];
  const inv = (u: number): number => {
    let lo = lo0, hi = hi0; // f è monotona: bisezione
    for (let k = 0; k < 60; k++) { const mid = 0.5 * (lo + hi); if (f(mid) < u) lo = mid; else hi = mid; }
    return Math.exp(0.5 * (lo + hi));
  };
  return { at, inv, t0: p.knots[0][0], t1: p.knots[p.knots.length - 1][0] };
}

// ------------------------------------------------------------------ geometria del disegno

/** Raggio disegnato (px del mondo) per r in UA: mescola lineare (capitolo 1, `pxPerAU` px per UA) e logaritmica (λ = 0 → 1). */
export function displayRadius(cfg: SolarConfig, r: number, lambda: number, pxPerAU: number): number {
  const lin = r * pxPerAU;
  const log = (cfg.display.rhoMax * Math.log(1 + r / cfg.display.r0)) / Math.log(1 + cfg.rMax / cfg.display.r0);
  return lin + (log - lin) * lambda;
}

/** Quanto è avanzata la ridistribuzione dei raggi, 0 → 1, in ln t. */
export const redistributionAt = (cfg: SolarConfig, t1: number, t: number): number =>
  smoothstep(0, Math.log(cfg.redistribution / t1), Math.log(Math.max(t, t1) / t1));

/** Rotazione mostrata: rad per unità di ln(t/t1) all'inizio, a raggio r (UA). Per r ≫ rs è kepleriana (∝ r^−3/2); dentro rs satura. */
export const spinRate = (cfg: SolarConfig, r: number): number => cfg.spin.kappa * Math.pow(r * r + cfg.spin.rs * cfg.spin.rs, -0.75);
/** ∫₀^lt f: l'angolo accumulato in unità di spinRate. */
export const spinPhase = (cfg: SolarConfig, lt: number): number =>
  cfg.spin.floor * lt + (1 - cfg.spin.floor) * cfg.spin.tau * (1 - Math.exp(-lt / cfg.spin.tau));

/**
 * Raggio di destinazione per il rango u ∈ (0,1): uniforme in ln r (stesso numero di granelli per ogni intervallo logaritmico).
 * I granelli sono MARCATORI, non massa: con la scala logaritmica del disegno questa scelta dà una densità leggibile
 * anche vicino alla stella (un profilo Σ ∝ r^−3/2 lascerebbe vuoto il Sistema Solare interno nel disegno).
 */
export function targetRadius(cfg: SolarConfig, u: number): number {
  return cfg.rMin * Math.pow(cfg.rMax / cfg.rMin, u);
}

export const zoneOf = (cfg: SolarConfig, r: number): number => cfg.planets.findIndex((p) => r >= p.zone[0] && r < p.zone[1]);

// ------------------------------------------------------------------ assegnazione per particella

export const KIND = { star: -1, gas: 0, solidStay: 1, solidPlanet: 2 } as const;

export interface SchemAttrs {
  /** KIND */
  kind: Int8Array;
  /** ln del raggio di destinazione (UA) */
  lnRT: Float32Array;
  /** solido di un pianeta: ln a del pianeta, ln t di inizio e di fine (assorbimento); gas: ln t di dispersione in lnTe */
  lnA: Float32Array;
  lnT0: Float32Array;
  lnTe: Float32Array;
  /** indice del pianeta (−1 se nessuno) */
  planet: Int8Array;
  n: number;
}

/**
 * `rc` e `accreted` sono quelli del capitolo 1 (per particella); `rnd` un generatore seminato. Deterministico.
 * I raggi di destinazione seguono l'ordine di r_c separatamente per gas e solidi (stessa distribuzione per entrambi).
 */
export function buildSchematic(cfg: SolarConfig, rc: ArrayLike<number>, accreted: ArrayLike<number>, rnd: () => number): SchemAttrs {
  const n = rc.length;
  const out: SchemAttrs = {
    kind: new Int8Array(n).fill(KIND.star), lnRT: new Float32Array(n), lnA: new Float32Array(n), lnT0: new Float32Array(n),
    lnTe: new Float32Array(n), planet: new Int8Array(n).fill(-1), n,
  };
  const idx: number[] = [];
  for (let i = 0; i < n; i++) if (!accreted[i]) idx.push(i);
  idx.sort((x, y) => rc[x] - rc[y] || x - y);
  const isGas = idx.map(() => rnd() < cfg.gasFraction);
  const nGas = isGas.reduce((a: number, g) => a + (g ? 1 : 0), 0), nSolid = idx.length - nGas;
  const growth = cfg.planets.map(makeGrowth);
  const lnG0 = Math.log(cfg.gas.from), lnG1 = Math.log(cfg.gas.to);
  let rs = 0, rg = 0;
  idx.forEach((i, j) => {
    const gas = isGas[j];
    const u = gas ? (rg++ + 0.5) / nGas : (rs++ + 0.5) / nSolid;
    const r = targetRadius(cfg, u);
    out.lnRT[i] = Math.log(r);
    if (gas) {
      out.kind[i] = KIND.gas;
      out.lnTe[i] = lnG0 + rnd() * (lnG1 - lnG0);
      return;
    }
    const k = zoneOf(cfg, r);
    out.planet[i] = k;
    if (k < 0) { out.kind[i] = KIND.solidStay; return; }
    out.kind[i] = KIND.solidPlanet;
    out.lnA[i] = Math.log(cfg.planets[k].a);
    out.lnT0[i] = Math.log(growth[k].t0);
    out.lnTe[i] = Math.log(growth[k].inv(0.01 + 0.98 * rnd()));
  });
  return out;
}

// ------------------------------------------------------------------ stato di una particella

export interface SchemState {
  /** raggio disegnato (px del mondo), azimut (rad), quota (px del mondo) */
  rho: number; phi: number; z: number;
  /** visibilità 0..1 */
  vis: number;
  /** composizione: 0 roccia/neutra, 1 ghiaccio */
  comp: number;
  /** raggio fisico mostrato, UA */
  r: number;
}

/**
 * Stato al tempo t ≥ t1 di una particella del disco; (r1, phi1, g) = raggio (UA), azimut e numero gaussiano di spessore
 * del capitolo 1 a t1. Per t = t1 coincide con il capitolo 1 (il test lo verifica).
 */
export function schemState(cfg: SolarConfig, a: SchemAttrs, i: number, r1: number, phi1: number, g: number, t1: number, t: number, pxPerAU: number, out: SchemState): SchemState {
  const tt = Math.max(t, t1), lt = Math.log(tt / t1), lnT = Math.log(tt);
  const lam = redistributionAt(cfg, t1, tt);
  const kind = a.kind[i];
  let lnr = Math.log(r1) + (a.lnRT[i] - Math.log(r1)) * lam;
  let vis = 1;
  if (kind === KIND.solidPlanet) {
    const psi = a.lnTe[i] > a.lnT0[i] ? smoothstep(a.lnT0[i], a.lnTe[i], lnT) : 1;
    lnr += (a.lnA[i] - lnr) * psi;
    vis = 1 - smoothstep(a.lnTe[i] - 0.12, a.lnTe[i], lnT);
  } else if (kind === KIND.gas) {
    vis = 1 - smoothstep(a.lnTe[i] - 0.35, a.lnTe[i], lnT);
  } else if (kind === KIND.star) vis = 0;
  const r = Math.exp(lnr);
  out.r = r;
  out.rho = displayRadius(cfg, r, lam, pxPerAU);
  out.phi = phi1 + spinRate(cfg, r) * spinPhase(cfg, lt);
  // i solidi si depositano verso il piano del disco (qualitativo); il gas resta gonfio
  const thin = kind === KIND.gas ? 1 : 1 - 0.85 * smoothstep(Math.log(1e6), Math.log(5e6), lnT);
  out.z = 0.05 * out.rho * Math.pow(r / 100, 0.25) * g * thin;
  out.vis = vis;
  out.comp = smoothstep(cfg.iceLine * 0.85, cfg.iceLine * 1.15, Math.exp(a.lnRT[i])) * lam;
  return out;
}

// ------------------------------------------------------------------ pianeti

export interface PlanetState {
  /** raggio disegnato (px del mondo) e azimut */
  rho: number; phi: number;
  /** massa raggiunta, masse terrestri */
  mass: number;
  /** frazione della massa finale */
  frac: number;
  /** diametro del disegno (px CSS) e opacità */
  px: number; alpha: number;
}

/** Diametro disegnato (px CSS) di un pianeta di massa m (masse terrestri): logaritmico, per leggere sia Mercurio sia Giove. */
export const planetPx = (m: number): number => 4 + (8 * Math.log10(1 + m)) / 2.5;

export function planetState(cfg: SolarConfig, p: PlanetDef, growth: Growth, t1: number, t: number, pxPerAU: number): PlanetState {
  const tt = Math.max(t, t1), lt = Math.log(tt / t1);
  const lam = redistributionAt(cfg, t1, tt);
  const frac = growth.at(tt);
  const mass = p.mass * frac;
  return {
    rho: displayRadius(cfg, p.a, lam, pxPerAU),
    phi: p.phi0 + spinRate(cfg, p.a) * spinPhase(cfg, lt),
    mass, frac, px: planetPx(mass),
    alpha: smoothstep(0.0, 0.03, frac) * lam,
  };
}

// ------------------------------------------------------------------ stella e getti

/** Larghezza (px CSS) dell'alone della protostella: contrazione fino alla sequenza principale. */
export function glowPx(cfg: SolarConfig, t: number): number {
  const { from, to, t0, t1 } = cfg.glow;
  return from + (to - from) * smoothstep(Math.log(t0), Math.log(t1), Math.log(Math.max(t, t0)));
}

/** Frazione del gas ancora presente: i getti di una stella giovane seguono l'accrescimento dal disco gassoso. */
export const gasLeft = (cfg: SolarConfig, t: number): number =>
  1 - clamp((Math.log(Math.max(t, 1)) - Math.log(cfg.gas.from)) / (Math.log(cfg.gas.to) - Math.log(cfg.gas.from)));

/** Luminosità della linea del ghiaccio: compare con il disco e svanisce con il gas. */
export const iceLineVis = (cfg: SolarConfig, t1: number, t: number): number =>
  redistributionAt(cfg, t1, t) * (1 - smoothstep(Math.log(cfg.gas.to), Math.log(cfg.gas.to * 4), Math.log(Math.max(t, 1))));
