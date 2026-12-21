/**
 * Il percorso di immersione come funzione ESPLICITA di un unico parametro s.
 *
 *   s ∈ [0, s1]      zoom nella foto reale (OpenSeadragon)
 *   s = s1           passaggio invisibile OpenSeadragon → Three.js (stesso fotogramma)
 *   s ∈ [s1, ...]    la camera 3D continua con la stessa curva di zoom; la foto ha volume
 *   rottura b(s)     la mesh si rompe in particelle; la camera le attraversa
 *   m(s)             transizione: le stesse particelle si dispongono nella sfera del nucleo che sta per collassare
 *   t(s)             tempo fisico della simulazione (src/core/infall.ts), lineare in s fra sim.from e sim.to
 *   s > sim.to       capitolo 2 (src/core/solar.ts): dal disco ai pianeti, tempo LOGARITMICO in s fino a solar.years;
 *                    la velocità del tempo è continua con il capitolo 1 (C¹ in ln t) e sale dolcemente
 *   tappe            istanti (in anni) in cui la riproduzione si ferma e aspetta un tocco: dati, non codice
 *
 * Nessuno stato nascosto: ogni funzione dipende solo da (config, origine, vista, s), quindi si
 * scorre avanti e indietro senza errori e «segui il relatore» sincronizza semplicemente s.
 *
 * Convenzioni. Unità: pixel dell'immagine originale. Mondo 3D: x = x immagine − x puntino,
 * y = −(y immagine − y puntino) (asse y in su), z verso lo spettatore; il piano della foto è z = 0.
 */
import type { CoreParams } from './infall';
import { clamp, pchip, smooth01 } from './math';
import type { SolarConfig } from './solar';

export interface ViewSize { w: number; h: number; dpr: number }
/** Inquadratura di OpenSeadragon: centro in px immagine, zoom in px CSS per px immagine. */
export interface OriginViewport { cx: number; cy: number; zoom: number }

export interface DiveConfig {
  dot: { x: number; y: number };
  /** s al passaggio OpenSeadragon → Three.js. */
  s1: number;
  /**
   * Velocità di zoom a regime, d(ln zoom)/ds, uguale su ogni dispositivo: così la parte 3D del percorso
   * (da s1 in poi) cade negli stessi s ovunque, e «segui il relatore» può sincronizzare s.
   * Cambia solo la durata della fase foto (sStart), non quella che la segue.
   */
  zoomSpeed: number;
  /** Avvio morbido: durata (in s) in cui la velocità di zoom sale da 0 al regime. */
  easeIn: number;
  /** Pixel del dispositivo per pixel immagine al limite di risoluzione (al passaggio). */
  limitPixelRatio: number;
  /** Distanza camera–piano foto al passaggio: fissa, così il mondo 3D non dipende dal dispositivo. */
  d1: number;
  /** Quote INVENTATE della ricostruzione: cima della colonna (verso la camera) e sfondo lontano. */
  relief: { top: number; back: number; detail: number };
  /** Altezza (z) della protostella, dentro la colonna. */
  zC: number;
  /** Altezza della camera sopra la protostella a riposo, dentro la nube. */
  zRest: number;
  /** Quota della superficie-foto sopra il puntino (dalla mappa di profondità). */
  surfaceAtDot: number;
  /** Distanze camera–piano a cui la rottura inizia e finisce. */
  breakDist: [number, number];
  /** Spostamento laterale (orbita) della camera, per vedere la parallasse. */
  lateral: { gain: number; phi: number; ramp: number };
  /** Capitolo 2 (opzionale): dopo sim.to, dal disco ai pianeti. */
  solar?: {
    /** s e tempo (anni) alla fine del percorso */
    to: number;
    years: number;
    /** durata (in s) in cui la velocità di ln t sale dal valore del capitolo 1 a quello di regime */
    ramp: number;
    config: SolarConfig;
    /** didascalie per tappa: dalla prima t (anni) in cui valgono (continua l'elenco di sim.stages) */
    stages: { from: number; key: SimStage }[];
    /** fotogrammi chiave della camera, come sim.frame */
    frame: { s: number; half: number }[];
  };
  /** Tappe: la riproduzione automatica si ferma a questi tempi (anni). La prima in coda a sim.years chiude il capitolo 1. */
  stops: { years: number; key: StopKey }[];
  /** Transizione simulata: da s = morph.from (nube-ricostruzione) a s = morph.to (nucleo sferico a t = 0). */
  morph: { from: number; to: number };
  /** La simulazione fisica: t = 0 a s = sim.from, t = sim.years a s = sim.to (lineare in s). */
  sim: {
    from: number;
    to: number;
    years: number;
    core: CoreParams;
    /** raggio del nucleo nel mondo 3D, px (fissa la scala: R0 / coreRadius UA per px) */
    coreRadius: number;
    /** semi estensione inquadrata (px del mondo, = D·min(tan metà campo)) a ogni fotogramma chiave, da morph.to in poi */
    frame: { s: number; half: number }[];
    /** didascalie per tappa fisica: dalla prima t (anni) in cui valgono */
    stages: { from: number; key: SimStage }[];
  };
}

export type SimStage = 'infall' | 'spin' | 'disk' | 'settle' | 'ice' | 'giants' | 'gasgone' | 'rocky' | 'star' | 'final';
/** Chiave dei testi di una tappa (i18n.stops) */
export type StopKey = 'planets' | 'ice' | 'gasgone' | 'star' | 'final';

export type Phase = 'photo' | 'volume' | 'crossing' | 'morph' | 'sim' | 'solar';
export type LabelKey = 'photo' | 'reconstruction' | 'simulation' | 'schematic';

export interface CameraState {
  /** posizione e punto guardato nel mondo 3D */
  pos: [number, number, number];
  target: [number, number, number];
  /** campo visivo verticale in gradi (costante lungo tutto il percorso) */
  fovY: number;
}

export interface Dive {
  readonly cfg: DiveConfig;
  readonly view: ViewSize;
  /** zoom (px CSS per px immagine) al limite di risoluzione */
  readonly zoomLimit: number;
  /** primo s in cui qualcosa si muove (la fase foto dura meno se si parte già vicini) */
  readonly sStart: number;
  readonly sEnd: number;
  /** inquadratura di OpenSeadragon per s ≤ s1 (per s > s1 resta quella del passaggio) */
  viewportAt(s: number): OriginViewport;
  /** camera 3D per ogni s (per s ≤ s1 è la camera equivalente all'inquadratura OSD) */
  cameraAt(s: number): CameraState;
  /** distanza camera–piano della foto (z della camera) */
  cameraZ(s: number): number;
  /** rottura della mesh in particelle, 0 → 1 */
  breakAt(s: number): number;
  /** progresso della transizione nube → nucleo, 0 → 1 (lineare in s; l'easing lo applica lo shader per particella) */
  morphAt(s: number): number;
  /** tempo fisico trascorso in anni (0 prima della simulazione); lineare nel capitolo 1, logaritmico (C¹) nel capitolo 2 */
  yearsAt(s: number): number;
  /** inversa di yearsAt per t ≥ 0: s a cui il tempo fisico vale t anni */
  sAtYears(t: number): number;
  /** le tappe, in ordine di s */
  readonly stops: readonly { s: number; years: number; key: StopKey }[];
  /** prima tappa con s > dopo (s = Infinity se non ce ne sono) */
  nextStop(after: number): { s: number; years: number; key: StopKey } | null;
  /** tappa fisica corrente (per le didascalie); null fuori dalla simulazione */
  stageAt(s: number): SimStage | null;
  /** semi estensione inquadrata (px del mondo): distanza × min(tan metà campo orizzontale, verticale) */
  halfExtentAt(s: number): number;
  phaseAt(s: number): Phase;
  labelAt(s: number): LabelKey;
  /** s a cui la distanza camera–piano (fase 3D, approccio) vale dd */
  sAtCameraZ(dd: number): number;
  /** conversione px immagine → mondo */
  toWorld(x: number, y: number): [number, number];
  /** direzione (unitaria) dalla protostella alla camera durante la simulazione: serve a inclinare l'asse di rotazione rispetto alla vista */
  readonly viewDir: readonly [number, number, number];
}

export function makeDive(cfg: DiveConfig, origin: OriginViewport, view: ViewSize): Dive {
  const { s1 } = cfg;
  const z0 = origin.zoom;
  // almeno un po' di zoom da fare, altrimenti la rampa di avvio non fa in tempo a completarsi
  const zoomLimit = Math.max(cfg.limitPixelRatio / view.dpr, z0 * Math.exp((cfg.zoomSpeed * cfg.easeIn) / 2 + 0.05));
  const lnR = Math.log(zoomLimit / z0);

  // ---- fase foto: ln z = ln z0 + v·G(s − sStart), con G(u) = ∫ w e w sale morbidamente da 0 a 1 in `a`
  const v = cfg.zoomSpeed;
  const a = Math.max(1e-6, cfg.easeIn);
  const G = (u: number): number => {
    if (u <= 0) return 0;
    if (u <= a) { const x = u / a; return a * (x ** 3 - 0.5 * x ** 4); }
    return a / 2 + (u - a);
  };
  // la fase foto dura u1 = lnR/v + a/2 in s e finisce esattamente in s1, con velocità v
  const u1 = lnR / v + a / 2;
  const sStart = cfg.s1 - u1;
  const zoomAt = (s: number): number => z0 * Math.exp(v * G(Math.min(s, s1) - sStart));

  // Il puntino scorre sullo schermo dalla sua posizione iniziale al centro e arriva con velocità 0.
  const o0x = (cfg.dot.x - origin.cx) * z0;
  const o0y = (cfg.dot.y - origin.cy) * z0;
  const q = (s: number): number => smooth01((s - sStart) / u1);
  const viewportAt = (s: number): OriginViewport => {
    const ss = clamp(s, sStart, s1);
    const z = zoomAt(ss);
    const k = 1 - q(ss);
    return { zoom: z, cx: cfg.dot.x - (o0x * k) / z, cy: cfg.dot.y - (o0y * k) / z };
  };

  // ---- camera: f (px CSS) fisso ⇒ zoom = dolly, d = f / zoom
  const f = zoomLimit * cfg.d1;
  const tanHalf = view.h / 2 / f;
  const fovY = (2 * Math.atan(tanHalf) * 180) / Math.PI;
  const toWorld = (x: number, y: number): [number, number] => [x - cfg.dot.x, -(y - cfg.dot.y)];

  // ---- fase 3D: avvicinamento esponenziale C¹ con la fase foto, verso la quota di riposo
  const zRestAbs = cfg.zC + cfg.zRest;
  const kappa = (v * cfg.d1) / (cfg.d1 - zRestAbs);
  const approachZ = (s: number): number => zRestAbs + (cfg.d1 - zRestAbs) * Math.exp(-kappa * (s - s1));
  const sAtCameraZ = (dd: number): number => {
    if (dd >= cfg.d1) return s1;
    if (dd <= zRestAbs) return Infinity;
    return s1 - Math.log((dd - zRestAbs) / (cfg.d1 - zRestAbs)) / kappa;
  };
  const cameraZ = (s: number): number => (s <= s1 ? f / zoomAt(s) : s <= cfg.morph.from ? approachZ(s) : camAfter(s).pos[2]);

  // Camera di avvicinamento (da s1 a morph.from): orbita laterale + discesa esponenziale verso la quota di riposo.
  const approachCam = (s: number): CameraState => {
    const u = s - s1;
    const L = cfg.lateral.gain * (cfg.d1 - approachZ(s)) * smooth01(u / cfg.lateral.ramp);
    return { pos: [L * Math.cos(cfg.lateral.phi), L * Math.sin(cfg.lateral.phi), approachZ(s)], target: [0, 0, cfg.zC], fovY };
  };

  // Dopo morph.from la camera guarda la protostella dalla stessa direzione e cambia solo distanza, secondo fotogrammi
  // chiave in ln(semi estensione inquadrata). tan metà campo orizzontale/verticale dipendono dallo schermo; la semi
  // estensione no, quindi la regia inquadra la stessa porzione di mondo su ogni dispositivo.
  const tanX = view.w / 2 / f;
  const minTan = Math.min(tanX, tanHalf);
  const target: [number, number, number] = [0, 0, cfg.zC];
  const p0 = approachCam(cfg.morph.from).pos;
  const rel0: [number, number, number] = [p0[0] - target[0], p0[1] - target[1], p0[2] - target[2]];
  const D0 = Math.hypot(...rel0);
  const uDir: [number, number, number] = [rel0[0] / D0, rel0[1] / D0, rel0[2] / D0];
  // derivate in morph.from del tratto che precede: pendenza di ln D e deriva della direzione (per la continuità C¹)
  const { dLnD0, dUdir0 } = (() => {
    const h = 1e-5, p = approachCam(cfg.morph.from - h).pos;
    const q: [number, number, number] = [p[0] - target[0], p[1] - target[1], p[2] - target[2]];
    const Dm = Math.hypot(...q);
    return {
      dLnD0: (Math.log(D0) - Math.log(Dm)) / h,
      dUdir0: [0, 1, 2].map((k) => (uDir[k] - q[k] / Dm) / h) as [number, number, number],
    };
  })();
  const keys = [...cfg.sim.frame, ...(cfg.solar?.frame ?? [])];
  const lnHalf = pchip([cfg.morph.from, ...keys.map((k) => k.s)], [Math.log(D0 * minTan), ...keys.map((k) => Math.log(k.half))], dLnD0);
  const distAfter = (s: number): number => Math.exp(lnHalf(s)) / minTan;
  const halfExtentAt = (s: number): number => (s <= cfg.morph.from ? D0 * minTan : Math.exp(lnHalf(s)));
  // la direzione continua con la sua deriva, che si spegne in fretta (g(0) = 0, g'(0) = 1, g → 0): poi è fissa
  const camAfter = (s: number): CameraState => {
    const D = distAfter(s), u = s - cfg.morph.from, g = u * Math.exp(-u / 0.12);
    const v = [0, 1, 2].map((k) => uDir[k] + dUdir0[k] * g);
    const n = Math.hypot(v[0], v[1], v[2]);
    return { pos: [target[0] + (D * v[0]) / n, target[1] + (D * v[1]) / n, target[2] + (D * v[2]) / n], target, fovY };
  };

  const cameraAt = (s: number): CameraState => {
    if (s <= s1) {
      const vp = viewportAt(s);
      const [x, y] = toWorld(vp.cx, vp.cy);
      return { pos: [x, y, f / vp.zoom], target: [x, y, 0], fovY };
    }
    return s <= cfg.morph.from ? approachCam(s) : camAfter(s);
  };

  const sB0 = sAtCameraZ(cfg.breakDist[0]);
  const sB1 = sAtCameraZ(cfg.breakDist[1]);
  const breakAt = (s: number): number => smooth01((s - sB0) / (sB1 - sB0));
  const morphAt = (s: number): number => clamp((s - cfg.morph.from) / (cfg.morph.to - cfg.morph.from));
  const simU = (s: number): number => clamp((s - cfg.sim.from) / (cfg.sim.to - cfg.sim.from));
  // ---- tempo fisico. Capitolo 1: lineare in s. Capitolo 2: ln(t/t1) = r0·u + (r1 − r0)·H(u), u = s − sim.to, dove
  //      r0 = 1/(sim.to − sim.from) è la velocità di ln t alla fine del capitolo 1 (continuità C¹ del tempo, della
  //      rotazione mostrata e dell'orologio) e r1 si ricava imponendo ln(solar.years/t1) a u = U. H è la stessa rampa morbida di G.
  const sol = cfg.solar;
  const U = sol ? sol.to - cfg.sim.to : 0;
  const ramp = sol ? Math.min(sol.ramp, U) : 1;
  const rate0 = 1 / (cfg.sim.to - cfg.sim.from);
  const Lall = sol ? Math.log(sol.years / cfg.sim.years) : 0;
  const Hfun = (u: number): number => (u <= 0 ? 0 : u <= ramp ? ramp * ((u / ramp) ** 3 - 0.5 * (u / ramp) ** 4) : ramp / 2 + (u - ramp));
  const rate1 = sol ? rate0 + (Lall - rate0 * U) / Hfun(U) : rate0;
  const lnRatio = (u: number): number => rate0 * u + (rate1 - rate0) * Hfun(u);
  const yearsAt = (s: number): number =>
    s <= cfg.sim.to || !sol ? cfg.sim.years * simU(s) : cfg.sim.years * Math.exp(lnRatio(Math.min(s, sol.to) - cfg.sim.to));
  const sAtYears = (t: number): number => {
    if (t <= cfg.sim.years || !sol) return cfg.sim.from + (cfg.sim.to - cfg.sim.from) * clamp(t / cfg.sim.years);
    const target = Math.log(Math.min(t, sol.years) / cfg.sim.years);
    let lo = 0, hi = U; // lnRatio è crescente: bisezione
    for (let k = 0; k < 60; k++) { const mid = 0.5 * (lo + hi); if (lnRatio(mid) < target) lo = mid; else hi = mid; }
    return cfg.sim.to + 0.5 * (lo + hi);
  };
  const sEnd = sol ? sol.to : cfg.sim.to;
  const stopList = cfg.stops.map((st) => ({ s: sAtYears(st.years), years: st.years, key: st.key })).sort((a, b) => a.s - b.s);
  const nextStop = (after: number) => stopList.find((st) => st.s > after + 1e-6) ?? null;
  const allStages = [...cfg.sim.stages, ...(sol?.stages ?? [])];
  const stageAt = (s: number): SimStage | null => {
    if (s < cfg.sim.from) return null;
    const t = yearsAt(s);
    let key = allStages[0].key;
    for (const st of allStages) if (t >= st.from) key = st.key;
    return key;
  };
  const phaseAt = (s: number): Phase =>
    s < s1 ? 'photo' : s < sB0 ? 'volume' : s < cfg.morph.from ? 'crossing' : s < cfg.sim.from ? 'morph' : s <= cfg.sim.to ? 'sim' : 'solar';
  // La foto è «foto reale» fino all'istante del passaggio; la forma 3D e la transizione sono inventate;
  // «simulazione» solo da t = 0 a sim.to, quando le particelle obbediscono a equazioni del moto; dopo, il modello è schematico.
  const labelAt = (s: number): LabelKey =>
    s < s1 ? 'photo' : s < cfg.sim.from ? 'reconstruction' : s <= cfg.sim.to ? 'simulation' : 'schematic';

  return {
    cfg, view, zoomLimit, sStart, sEnd,
    viewportAt, cameraAt, cameraZ, breakAt, morphAt, yearsAt, sAtYears, stops: stopList, nextStop, stageAt, halfExtentAt, phaseAt, labelAt, sAtCameraZ, toWorld, viewDir: uDir,
  };
}

