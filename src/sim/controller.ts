/**
 * Regia dell'immersione: OpenSeadragon (foto) + Three.js (ricostruzione) pilotati da UN solo numero, s.
 *
 *   applyS(s):  s < s1  → OpenSeadragon visibile, inquadratura = dive.viewportAt(s)
 *               s ≥ s1  → Three.js visibile, fotogramma = DiveScene.render(dive, s); OpenSeadragon nascosto
 * Il passaggio avviene nello stesso fotogramma del browser: Three disegna e OpenSeadragon si nasconde
 * insieme. Nessuna dissolvenza: i due fotogrammi coincidono (vedi e2e/handoff.test.ts).
 */
import OpenSeadragon from 'openseadragon';
import type { TierName } from '../core/cells';
import { clampPitch, wrapAngle } from '../core/orbit';
import { advance } from '../core/playhead';
import { makeDive, type Dive, type LabelKey, type OriginViewport, type Phase, type SimStage, type StopKey } from '../core/dive';
import type { DotDef, PathDef } from '../data/pilastri';
import { buildCropCanvas, loadDziMeta } from './crop';
import { loadDepth } from './depth';
import { DiveScene, type Anchor } from './scene';

export interface Frame {
  s: number; sStart: number; sEnd: number;
  phase: Phase; label: LabelKey; years: number; stage: SimStage | null;
  mode: 'explore' | 'osd' | 'three';
  playing: boolean; ready: boolean; dotId: string | null;
  /** s delle tappe (per i segni sul cursore) */
  stopsS: readonly number[];
  /** tappa a cui si è fermati (riproduzione in pausa esattamente su una tappa), altrimenti null */
  atStop: { key: StopKey; years: number; last: boolean } | null;
  /** corpi e linea del ghiaccio proiettati sullo schermo (solo nel capitolo 2) */
  anchors: readonly Anchor[];
  /** primo piano su un corpo (index 0..7 pianeti, SUN_INDEX il Sole) e quanto è avanzato 0..1 */
  focus: { index: number; k: number; target: boolean } | null;
  /** rotazione col dito/mouse: possibile adesso (capitolo 2, ferma) e se la vista è ruotata rispetto al percorso */
  orbit: { enabled: boolean; rotated: boolean };
}

export interface ControllerOptions {
  tier: TierName;
  onFrame: (f: Frame) => void;
  onError?: (e: unknown) => void;
}

const DPR_CAP: Record<TierName, number> = { low: 1.5, mid: 2, high: 3 };
/** Velocità di riproduzione, in unità di s al secondo. */
const RATE = 0.34;
/** «Torna alla foto» scorre all'indietro più in fretta. */
const REWIND = 3;
/** Durata (s) dello zoom su un corpo. */
const FOCUS_SECONDS = 1.1;
/** Rotazione col dito: radianti per pixel moltiplicati per min(larghezza, altezza) (un trascinamento lungo il lato corto = ORBIT_GAIN rad). */
const ORBIT_GAIN = 3.2;
/** Sotto questo spostamento (px) un tocco resta un tocco: apre il pannello, non ruota. */
const TAP_SLOP = 6;
/** Costante di tempo (s) dell'inerzia dopo il rilascio, del ritorno automatico e di «Riporta la vista». */
const SPIN_TAU = 0.45;
const RESET_TAU = 0.18;
const PLAY_TAU = 0.25;
/** Un gesto fermo da più di questo tempo (ms) prima del rilascio non lascia inerzia. */
const FLING_MS = 90;

export function detectTier(): TierName {
  const q = new URLSearchParams(location.search).get('tier');
  if (q === 'low' || q === 'mid' || q === 'high') return q;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'low';
  const nav = navigator as Navigator & { deviceMemory?: number };
  if ((nav.deviceMemory ?? 8) <= 3 || navigator.hardwareConcurrency <= 4) return 'low';
  const coarse = matchMedia('(pointer: coarse)').matches;
  return coarse ? 'mid' : 'high';
}

export class DiveController {
  private viewer!: OpenSeadragon.Viewer;
  private readonly osdEl: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private scene: DiveScene | null = null;
  private sceneFor: string | null = null;
  private dive: Dive | null = null;
  private dot: DotDef | null = null;
  private origin: OriginViewport | null = null;
  private s = 0;
  private dir: -1 | 0 | 1 = 0;
  private ready = false;
  private forced: 'osd' | 'three' | null = null;
  private raf = 0;
  private last = 0;
  /** primo piano: corpo desiderato (null = nessuno) e avanzamento corrente 0..1 */
  private focusIndex: number | null = null;
  private focusShown = -1;
  private focusK = 0;
  private ro: ResizeObserver;
  private disposed = false;
  /** rotazione dell'utente (src/core/orbit.ts) e velocità residua per l'inerzia (rad/s) */
  private yaw = 0;
  private pitch = 0;
  private vYaw = 0;
  private vPitch = 0;
  private easeBack = false;
  /** la vista è cambiata per un trascinamento dall'ultimo fotogramma */
  private orbitDirty = false;
  private drag: { id: number; x: number; y: number; x0: number; y0: number; t: number; moved: boolean } | null = null;
  private swallowClick = false;
  private readonly root: HTMLElement;
  private readonly onDown = (e: PointerEvent): void => this.pointerDown(e);
  private readonly onMove = (e: PointerEvent): void => this.pointerMove(e);
  private readonly onUp = (e: PointerEvent): void => this.pointerUp(e);
  private readonly onClickCapture = (e: MouseEvent): void => {
    if (!this.swallowClick) return;
    this.swallowClick = false; e.stopPropagation(); e.preventDefault();
  };

  constructor(private host: HTMLElement, private path: PathDef, private opts: ControllerOptions) {
    this.osdEl = document.createElement('div');
    this.osdEl.className = 'stage__osd';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'stage__three';
    this.canvas.style.visibility = 'hidden';
    host.append(this.osdEl, this.canvas);
    this.ro = new ResizeObserver(() => this.onResize());
    this.ro.observe(host);
    // i listener stanno sulla radice dell'app, così anche i bottoni invisibili sui corpi (.hit) possono iniziare un trascinamento
    this.root = host.parentElement ?? host;
    this.root.addEventListener('pointerdown', this.onDown);
    this.root.addEventListener('pointermove', this.onMove);
    this.root.addEventListener('pointerup', this.onUp);
    this.root.addEventListener('pointercancel', this.onUp);
    this.root.addEventListener('click', this.onClickCapture, true);
  }

  // ------------------------------------------------------------------ avvio
  async start(): Promise<void> {
    const dpr = window.devicePixelRatio || 1;
    this.viewer = OpenSeadragon({
      element: this.osdEl,
      prefixUrl: '',
      tileSources: this.path.photo.dziUrl,
      showNavigationControl: false,
      showNavigator: false,
      drawer: 'canvas',               // identico ovunque, anche su iOS
      blendTime: 0,
      animationTime: 0.9,
      immediateRender: false,
      minZoomImageRatio: 0.5,
      maxZoomPixelRatio: 1.5 / dpr,      // px CSS per px immagine: 1,5 px del dispositivo per px immagine
      visibilityRatio: 0.5,
      constrainDuringPan: true,
      gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true },
      gestureSettingsTouch: { pinchRotate: false },
      preserveImageSizeOnResize: false,
    });
    this.viewer.addHandler('open', () => {
      this.fitHome(true);
      this.addDots();
      this.ready = true;
      this.emit();
    });
    this.viewer.addHandler('open-failed', (e) => this.opts.onError?.(e));
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  private fitHome(immediately: boolean): void {
    const { home, width: W } = this.path.photo;
    this.viewer.viewport.fitBounds(new OpenSeadragon.Rect(home.x0 / W, home.y0 / W, (home.x1 - home.x0) / W, (home.y1 - home.y0) / W), immediately);
  }

  private addDots(): void {
    const W = this.path.photo.width;
    for (const d of this.path.dots) {
      const el = document.createElement('div');
      el.className = 'dot';
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.dataset.dot = d.id;
      el.innerHTML = '<span class="dot__ring"></span><span class="dot__core"></span>';
      new OpenSeadragon.MouseTracker({ element: el, clickHandler: (e) => { if (e.quick) void this.selectDot(d.id); } });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void this.selectDot(d.id); } });
      this.viewer.addOverlay({ element: el, location: new OpenSeadragon.Point(d.x / W, d.y / W), placement: OpenSeadragon.Placement.CENTER, checkResize: false });
    }
  }

  // ------------------------------------------------------------------ viaggio
  private view() {
    return { w: this.host.clientWidth, h: this.host.clientHeight, dpr: window.devicePixelRatio || 1 };
  }

  private captureOrigin(): OriginViewport {
    const vp = this.viewer.viewport;
    const W = this.path.photo.width;
    const c = vp.getCenter(true);
    return { cx: c.x * W, cy: c.y * W, zoom: (vp.getZoom(true) * vp.getContainerSize().x) / W };
  }

  /** Tocco su un puntino: parte il volo dall'inquadratura attuale. */
  async selectDot(id: string): Promise<void> {
    const dot = this.path.dots.find((d) => d.id === id);
    if (!dot || this.dive) return;
    this.dot = dot;
    this.origin = this.captureOrigin();
    this.dive = makeDive(dot.dive, this.origin, this.view());
    this.host.classList.add('is-diving');
    this.viewer.setMouseNavEnabled(false);
    this.s = this.dive.sStart;
    this.dir = 1;
    void this.prepareScene(dot).catch((e) => this.opts.onError?.(e));
    this.applyS(this.s);
  }

  /** Carica ritaglio e mappa di profondità mentre la foto si avvicina; la scena è pronta prima del passaggio. */
  private async prepareScene(dot: DotDef): Promise<void> {
    if (this.sceneFor === dot.id && this.scene) return;
    this.scene?.dispose();
    this.scene = null; this.sceneFor = null;
    const [depth, meta] = await Promise.all([loadDepth(dot.depthUrl, dot.depthMetaUrl), loadDziMeta(this.path.photo.dziUrl)]);
    const photo = await buildCropCanvas(meta, depth.meta.cropX0, depth.meta.cropY0, depth.meta.cropSize);
    if (this.disposed) return;
    const v = this.view();
    const dive = this.dive ?? makeDive(dot.dive, this.origin!, v);
    const scene = new DiveScene({ canvas: this.canvas, photo, depth, cfg: dot.dive, tier: this.opts.tier, dive });
    scene.resize(v.w, v.h, Math.min(v.dpr, DPR_CAP[this.opts.tier]));
    // scalda: compila gli shader e carica le texture ora, non nel fotogramma del passaggio
    scene.render(dive, dive.cfg.s1);
    this.scene = scene; this.sceneFor = dot.id;
    this.emit();
  }

  private sLimit(): number {
    if (!this.dive) return 0;
    return this.scene && this.sceneFor === this.dot?.id ? this.dive.sEnd : this.dive.cfg.s1 - 1e-4;
  }

  /** Zoom su un corpo (pianeti 0..7, SUN_INDEX = Sole) o ritorno alla vista d'insieme (null). */
  focusBody(index: number | null): void {
    if (index === null) this.focusIndex = null;
    else { this.focusIndex = index; this.focusShown = index; }
    this.last = 0;
    this.emit();
  }

  /** Unica porta d'ingresso allo stato visibile. */
  setS(s: number, opts?: { force?: 'osd' | 'three' | null }): void {
    if (!this.dive) return;
    if (opts && 'force' in opts) this.forced = opts.force ?? null;
    this.s = Math.min(Math.max(s, this.dive.sStart), this.sLimit());
    this.applyS(this.s);
  }

  play(dir: -1 | 1 = 1): void { if (this.dive) { this.dir = dir; this.last = 0; this.focusIndex = null; this.emit(); } }
  pause(): void { this.dir = 0; this.emit(); }
  toggle(): void {
    if (!this.dive) return;
    if (this.dir !== 0) this.pause();
    else if (this.s >= this.dive.sEnd - 1e-6) {
      // a fine percorso «Rivedi» riporta alla prima tappa (inizio del capitolo dei pianeti), in pausa
      this.focusIndex = null;
      this.setS(this.dive.stops[0]?.s ?? this.dive.sStart);
    } else this.play(1);
  }
  /** «Torna alla foto»: riavvolge fino all'inquadratura di partenza. */
  rewind(): void { if (this.dive) this.play(-1); }

  private applyS(s: number): void {
    const d = this.dive;
    if (!d) return;
    const mode = this.forced ?? (s < d.cfg.s1 ? 'osd' : 'three');
    if (mode === 'three' && this.scene) {
      this.scene.render(d, s, this.focusK > 0 ? { index: this.focusShown, k: this.focusK } : null, this.yaw !== 0 || this.pitch !== 0 ? { yaw: this.yaw, pitch: this.pitch } : null);
      this.canvas.style.visibility = 'visible';
      this.osdEl.style.visibility = 'hidden';
    } else {
      const vp = d.viewportAt(Math.min(s, d.cfg.s1));
      const W = this.path.photo.width;
      const cw = this.viewer.viewport.getContainerSize().x;
      this.viewer.viewport.zoomTo((vp.zoom * W) / cw, undefined, true);
      this.viewer.viewport.panTo(new OpenSeadragon.Point(vp.cx / W, vp.cy / W), true);
      this.osdEl.style.visibility = 'visible';
      this.canvas.style.visibility = 'hidden';
    }
    this.emit();
  }

  private endDive(): void {
    this.dive = null; this.dot = null; this.dir = 0; this.forced = null;
    this.canvas.style.visibility = 'hidden';
    this.osdEl.style.visibility = 'visible';
    this.host.classList.remove('is-diving');
    this.viewer.setMouseNavEnabled(true);
    this.emit();
  }

  private loop(t: number): void {
    if (this.disposed) return;
    const d = this.dive;
    if (d) {
      const dt = this.last ? Math.min((t - this.last) / 1000, 0.1) : 0;
      this.last = t;
      // primo piano: avvicinamento e ritorno animati nel tempo reale (non fanno parte del percorso)
      const want = this.focusIndex === null ? 0 : 1;
      let moved = false;
      if (this.focusK !== want) {
        const step = dt / FOCUS_SECONDS;
        this.focusK = want > this.focusK ? Math.min(want, this.focusK + step) : Math.max(want, this.focusK - step);
        moved = true;
      }
      const orbitMoved = this.stepOrbit(dt);
      if (this.dir !== 0) {
        const stop = d.nextStop(this.s);
        const r = advance({ s: this.s, dir: this.dir }, dt, RATE * (this.dir < 0 ? REWIND : 1), { sStart: d.sStart, sEnd: d.sEnd, lim: Math.min(this.sLimit(), stop ? stop.s : Infinity) });
        this.dir = r.dir;
        if (r.ended) {
          // tornati all'inquadratura di partenza: si rimette l'origine e si restituisce il controllo
          const o = this.origin!;
          const W = this.path.photo.width;
          const cw = this.viewer.viewport.getContainerSize().x;
          this.viewer.viewport.zoomTo((o.zoom * W) / cw, undefined, true);
          this.viewer.viewport.panTo(new OpenSeadragon.Point(o.cx / W, o.cy / W), true);
          this.endDive();
        } else {
          this.s = r.s;
          // arrivati a una tappa: la riproduzione si ferma e aspetta un tocco
          if (this.dir > 0 && stop && r.s >= stop.s - 1e-9) this.dir = 0;
          this.applyS(r.s);
        }
      } else if (moved || orbitMoved) this.applyS(this.s);
    } else this.last = 0;
    this.raf = requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------------ rotazione col dito o col mouse
  /** Si può ruotare solo nel capitolo 2, a riproduzione ferma. */
  private canOrbit(): boolean {
    const d = this.dive;
    return !!d && !!this.scene && this.sceneFor === this.dot?.id && this.dir === 0 && d.phaseAt(this.s) === 'solar';
  }

  private pointerDown(e: PointerEvent): void {
    if (!e.isPrimary || e.button !== 0 || this.drag || !this.canOrbit()) return;
    const el = e.target as Element | null;
    if (!el || !(this.host.contains(el) || el.closest('.hit'))) return;
    this.swallowClick = false;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, moved: false };
    this.vYaw = this.vPitch = 0; this.easeBack = false;
  }

  private pointerMove(e: PointerEvent): void {
    const g = this.drag;
    if (!g || e.pointerId !== g.id) return;
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < TAP_SLOP) return;
      g.moved = true; this.swallowClick = true;
      // la cattura del puntatore solo dopo la soglia: un tocco semplice deve arrivare intatto al bottone sotto il dito
      try { this.root.setPointerCapture(e.pointerId); } catch { /* il puntatore può essere già sparito */ }
    }
    const v = this.host.getBoundingClientRect();
    const k = ORBIT_GAIN / Math.max(1, Math.min(v.width, v.height));
    const dYaw = (e.clientX - g.x) * k, dPitch = (e.clientY - g.y) * k;
    const dt = Math.max(1, e.timeStamp - g.t) / 1000;
    this.yaw += dYaw;
    this.pitch = clampPitch(this.pitch + dPitch);
    // velocità con filtro passa-basso: un singolo movimento non decide l'inerzia
    this.vYaw = 0.6 * this.vYaw + 0.4 * (dYaw / dt);
    this.vPitch = 0.6 * this.vPitch + 0.4 * (dPitch / dt);
    g.x = e.clientX; g.y = e.clientY; g.t = e.timeStamp;
    this.orbitDirty = true;
  }

  private pointerUp(e: PointerEvent): void {
    const g = this.drag;
    if (!g || e.pointerId !== g.id) return;
    this.drag = null;
    try { this.root.releasePointerCapture(e.pointerId); } catch { /* già rilasciato */ }
    if (!g.moved || e.timeStamp - g.t > FLING_MS) this.vYaw = this.vPitch = 0;
  }

  /** Avanza inerzia e ritorni di dt secondi. true se la vista è cambiata (o sta per cambiare). */
  private stepOrbit(dt: number): boolean {
    if (this.drag) { const c = this.orbitDirty; this.orbitDirty = false; return c; }   // il trascinamento ha già cambiato yaw/pitch
    if (this.yaw === 0 && this.pitch === 0) { this.vYaw = this.vPitch = 0; return false; }
    if (this.dir !== 0 || this.easeBack) {
      // riproduzione in corso o «Riporta la vista»: ritorno esponenziale all'inquadratura del percorso
      const f = Math.exp(-dt / (this.dir !== 0 ? PLAY_TAU : RESET_TAU));
      this.yaw *= f; this.pitch *= f; this.vYaw = this.vPitch = 0;
      if (Math.abs(this.yaw) < 1e-3 && Math.abs(this.pitch) < 1e-3) { this.yaw = this.pitch = 0; this.easeBack = false; }
      return true;
    }
    if (Math.abs(this.vYaw) < 1e-3 && Math.abs(this.vPitch) < 1e-3) { this.vYaw = this.vPitch = 0; return false; }
    this.yaw += this.vYaw * dt;
    const p = this.pitch + this.vPitch * dt;
    this.pitch = clampPitch(p);
    if (this.pitch !== p) this.vPitch = 0;                  // contro il limite l'inerzia verticale si ferma
    const f = Math.exp(-dt / SPIN_TAU);
    this.vYaw *= f; this.vPitch *= f;
    return true;
  }

  /** «Riporta la vista»: torna all'inquadratura del percorso, per la via più corta. */
  resetOrbit(): void {
    this.yaw = wrapAngle(this.yaw);
    this.vYaw = this.vPitch = 0;
    this.easeBack = true;
    this.last = 0;
  }

  private onResize(): void {
    if (!this.scene) return;
    const v = this.view();
    if (v.w === 0 || v.h === 0) return;
    this.scene.resize(v.w, v.h, Math.min(v.dpr, DPR_CAP[this.opts.tier]));
    if (this.dive && this.origin && this.dot) {
      this.dive = makeDive(this.dot.dive, this.origin, v);
      this.applyS(this.s);
    }
  }

  private emit(): void {
    const d = this.dive;
    const stopAt = d && this.dir === 0 ? d.stops.find((st) => Math.abs(st.s - this.s) < 1e-6) : undefined;
    this.opts.onFrame({
      s: this.s,
      sStart: d?.sStart ?? 0,
      sEnd: d?.sEnd ?? 0,
      phase: d ? d.phaseAt(this.s) : 'photo',
      label: d ? d.labelAt(this.s) : 'photo',
      years: d ? d.yearsAt(this.s) : 0,
      stage: d ? d.stageAt(this.s) : null,
      mode: !d ? 'explore' : (this.forced ?? (this.s < d.cfg.s1 ? 'osd' : 'three')),
      playing: this.dir !== 0,
      ready: this.ready,
      dotId: this.dot?.id ?? null,
      stopsS: d ? d.stops.map((st) => st.s) : [],
      atStop: stopAt ? { key: stopAt.key, years: stopAt.years, last: stopAt.s >= d!.sEnd - 1e-6 } : null,
      anchors: d && this.scene && d.phaseAt(this.s) === 'solar' && this.sceneFor === this.dot?.id ? this.scene.anchors(d, this.s) : [],
      focus: this.focusK > 0 || this.focusIndex !== null ? { index: this.focusShown, k: this.focusK, target: this.focusIndex !== null } : null,
      orbit: { enabled: this.canOrbit(), rotated: Math.abs(this.yaw) > 0.03 || Math.abs(this.pitch) > 0.03 },
    });
  }

  // ------------------------------------------------------------------ per i test
  /** true quando tutti i tasselli visibili di OpenSeadragon sono caricati e disegnati. */
  osdIdle(): boolean { return this.viewer?.world.getItemCount() > 0 && this.viewer.world.getItemAt(0).getFullyLoaded(); }
  sceneReady(): boolean { return !!this.scene && this.sceneFor === this.dot?.id; }
  get cells(): number { return this.scene?.cellCount ?? 0; }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.root.removeEventListener('pointerdown', this.onDown);
    this.root.removeEventListener('pointermove', this.onMove);
    this.root.removeEventListener('pointerup', this.onUp);
    this.root.removeEventListener('pointercancel', this.onUp);
    this.root.removeEventListener('click', this.onClickCapture, true);
    this.ro.disconnect();
    this.scene?.dispose();
    this.viewer?.destroy();
    this.osdEl.remove(); this.canvas.remove();
  }
}
