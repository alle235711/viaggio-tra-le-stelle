/**
 * Il percorso di immersione come funzione ESPLICITA di un unico parametro s.
 *
 *   s ∈ [0, s1]      zoom nella foto reale (OpenSeadragon)
 *   s = s1           passaggio invisibile OpenSeadragon → Three.js (stesso fotogramma)
 *   s ∈ [s1, ...]    la camera 3D continua con la stessa curva di zoom; la foto ha volume
 *   rottura b(s)     la mesh si rompe in particelle; la camera le attraversa
 *   τ(s)             evoluzione fisica (collasso) e tempo trascorso
 *
 * Nessuno stato nascosto: ogni funzione dipende solo da (config, origine, vista, s), quindi si
 * scorre avanti e indietro senza errori e «segui il relatore» sincronizza semplicemente s.
 *
 * Convenzioni. Unità: pixel dell'immagine originale. Mondo 3D: x = x immagine − x puntino,
 * y = −(y immagine − y puntino) (asse y in su), z verso lo spettatore; il piano della foto è z = 0.
 */
import { clamp, smooth01 } from './math';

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
  /** Allontanamento della camera durante il collasso, per inquadrare la nube che si stringe. */
  pull: { from: number; to: number; extra: number };
  /** Intervallo di s dell'evoluzione fisica (τ da 0 a 1). */
  collapse: { from: number; to: number };
  /** Durata fisica del collasso rappresentato, in anni. */
  collapseYears: number;
}

export type Phase = 'photo' | 'volume' | 'crossing' | 'collapse';
export type LabelKey = 'photo' | 'reconstruction' | 'simulation';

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
  /** progresso dell'evoluzione fisica τ ∈ [0,1] */
  tauAt(s: number): number;
  /** tempo fisico trascorso in anni (0 prima del collasso) */
  yearsAt(s: number): number;
  phaseAt(s: number): Phase;
  labelAt(s: number): LabelKey;
  /** s a cui la distanza camera–piano (fase 3D, approccio) vale dd */
  sAtCameraZ(dd: number): number;
  /** conversione px immagine → mondo */
  toWorld(x: number, y: number): [number, number];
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
  const pullAmt = (s: number): number => cfg.pull.extra * smooth01((s - cfg.pull.from) / (cfg.pull.to - cfg.pull.from));
  const cameraZ = (s: number): number => (s <= s1 ? f / zoomAt(s) : approachZ(s) + pullAmt(s));

  const cameraAt = (s: number): CameraState => {
    if (s <= s1) {
      const vp = viewportAt(s);
      const [x, y] = toWorld(vp.cx, vp.cy);
      return { pos: [x, y, f / vp.zoom], target: [x, y, 0], fovY };
    }
    const u = s - s1;
    const L = cfg.lateral.gain * (cfg.d1 - approachZ(s)) * smooth01(u / cfg.lateral.ramp);
    return {
      pos: [L * Math.cos(cfg.lateral.phi), L * Math.sin(cfg.lateral.phi), cameraZ(s)],
      target: [0, 0, cfg.zC],
      fovY,
    };
  };

  const sB0 = sAtCameraZ(cfg.breakDist[0]);
  const sB1 = sAtCameraZ(cfg.breakDist[1]);
  const breakAt = (s: number): number => smooth01((s - sB0) / (sB1 - sB0));
  const tauAt = (s: number): number => clamp((s - cfg.collapse.from) / (cfg.collapse.to - cfg.collapse.from));
  const yearsAt = (s: number): number => cfg.collapseYears * tauAt(s);
  const phaseAt = (s: number): Phase =>
    s < s1 ? 'photo' : s < sB0 ? 'volume' : s < cfg.collapse.from ? 'crossing' : 'collapse';
  // La foto è «foto reale» fino all'istante del passaggio; da lì la forma 3D è inventata.
  const labelAt = (s: number): LabelKey => (s < s1 ? 'photo' : s < cfg.collapse.from ? 'reconstruction' : 'simulation');

  return {
    cfg, view, zoomLimit, sStart, sEnd: cfg.collapse.to,
    viewportAt, cameraAt, cameraZ, breakAt, tauAt, yearsAt, phaseAt, labelAt, sAtCameraZ, toWorld,
  };
}

