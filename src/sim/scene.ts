/**
 * Scena Three.js dell'immersione: un solo InstancedBufferGeometry (le cellule del ritaglio) disegnato con
 * gli shader di shaders.ts. Tutto lo stato visibile è funzione di (Dive, s): render(dive, s) è puro rispetto a s.
 */
import * as THREE from 'three';
import { buildBand, touchesBand } from '../core/band';
import { buildCells, mulberry32, TIERS, type TierName } from '../core/cells';
import type { Dive, DiveConfig } from '../core/dive';
import { accretionRateAt, buildTracks, makeCore, rankByValue, sampleIc, starMassAt, type Tracks } from '../core/infall';
import { clamp, smoothstep } from '../core/math';
import { orbitView, type V3 } from '../core/orbit';
import { reliefZ, sampleRGB } from '../core/relief';
import { buildSchematic, gasLeft, glowPx, iceLineVis, makeGrowth, planetState, redistributionAt, displayRadius, type Growth, type SchemAttrs } from '../core/solar';
import type { DepthMap } from './depth';
import { fragmentShader, vertexShader } from './shaders';

export interface SceneInit {
  /** il percorso: dà la direzione di vista per inclinare il disco */
  dive: Dive;
  canvas: HTMLCanvasElement;
  photo: HTMLCanvasElement;           // ritaglio della foto, 1 texel = 1 px immagine
  depth: DepthMap;
  cfg: DiveConfig;
  tier: TierName;
}

/** Stessa nuvola e stesso nucleo a ogni caricamento (data del rilascio di weic2216). */
const SEED = 20221019;
/** Luce additiva delle particelle in simulazione (la ricostruzione usa 0,24). */
const ALPHA_SIM = 0.85;
/** Inclinazione dell'asse di rotazione rispetto alla linea di vista (0 = disco di fronte, 90° = di taglio) e rotazione sullo schermo. */
const INCLINATION = (62 * Math.PI) / 180;
const SCREEN_TILT = 0.55;
/** Intensità minima dei getti: l'accrescimento dal disco continua anche a involucro esaurito (non modellato). */
const JET_FLOOR = 0.3;
/** Massa della protostella (M☉) a cui il bagliore raggiunge la piena intensità. */
const STAR_REF = 0.6;
/** Cicli di flusso dei getti per unità di s. */
const JET_CYCLES = 1.2;
const JETS: Record<TierName, number> = { low: 1500, mid: 3000, high: 6000 };
/** Punti dell'anello della linea del ghiaccio. */
const RING_POINTS = 320;
/** Indice del Sole fra i corpi cliccabili (i pianeti sono 0..7, nell'ordine di solarConfig.planets). */
export const SUN_INDEX = 8;
/** Distanza della camera (rispetto alla vista d'insieme) a primo piano completo. */
const FOCUS_DISTANCE = 0.16;

/** Un corpo (o la linea del ghiaccio) proiettato sullo schermo, in px CSS rispetto all'angolo alto-sinistro. */
export interface Anchor { id: string; index: number; x: number; y: number; /** diametro disegnato, px CSS */ px: number; alpha: number }
/** Primo piano su un corpo: index = pianeta 0..7 o SUN_INDEX; k = quanto, 0 → 1. */
export interface Focus { index: number; k: number }
/** Rotazione della vista decisa dall'utente (src/core/orbit.ts): yaw attorno alla normale del disco, pitch = rialzo della camera. */
export interface OrbitState { yaw: number; pitch: number }

export class DiveScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly cellCount: number;
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.5, 30000);
  private readonly scene = new THREE.Scene();
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly geometries: THREE.InstancedBufferGeometry[] = [];
  private readonly textures: THREE.Texture[] = [];
  /** traiettorie fisiche delle particelle (la stessa matematica gira nello shader) */
  readonly tracks: Tracks;
  private readonly growth: Growth[];
  private readonly uC: THREE.Vector3;
  private readonly rotBasis: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  private readonly planetU: THREE.Vector4[] = Array.from({ length: 8 }, () => new THREE.Vector4());
  private readonly planetCol: THREE.Vector3[] = Array.from({ length: 8 }, () => new THREE.Vector3(1, 1, 1));
  private uiScale = 1;
  private readonly shared: Record<string, { value: unknown }> & {
    uBreak: { value: number }; uMorph: { value: number }; uT: { value: number }; uAlpha: { value: number };
    uStar: { value: number }; uJet: { value: number }; uJetPhase: { value: number }; uInvF: { value: number };
    uGlow: { value: number }; uIceVis: { value: number }; uIceLam: { value: number }; uFocus: { value: THREE.Vector2 };
  };
  private w = 1;
  private h = 1;

  constructor(init: SceneInit) {
    const { canvas, photo, depth, cfg, tier, dive } = init;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 1);
    // i colori sono quelli della foto così come sono: niente conversioni, per coincidere con OpenSeadragon
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    const photoTex = new THREE.CanvasTexture(photo);
    photoTex.flipY = false;
    photoTex.colorSpace = THREE.NoColorSpace;
    photoTex.generateMipmaps = true;
    photoTex.minFilter = THREE.LinearMipmapLinearFilter;
    photoTex.magFilter = THREE.LinearFilter;
    photoTex.wrapS = photoTex.wrapT = THREE.ClampToEdgeWrapping;
    photoTex.needsUpdate = true;

    const depthTex = new THREE.DataTexture(new Uint8Array(depth.rgba.buffer.slice(0)), depth.size, depth.size, THREE.RGBAFormat, THREE.UnsignedByteType);
    depthTex.flipY = false;
    depthTex.generateMipmaps = false;
    depthTex.minFilter = THREE.LinearFilter;
    depthTex.magFilter = THREE.LinearFilter;
    depthTex.wrapS = depthTex.wrapT = THREE.ClampToEdgeWrapping;
    depthTex.needsUpdate = true;
    this.textures.push(photoTex, depthTex);

    // ---- cellule: quadtree fitto vicino al puntino e lungo il bordo della colonna
    const { meta } = depth;
    const dotLocalX = cfg.dot.x - meta.cropX0, dotLocalY = cfg.dot.y - meta.cropY0;
    const band = buildBand(depth.rgba, depth.size, 4, meta.cropSize / depth.size);
    const cells = buildCells(meta.cropSize, dotLocalX, dotLocalY, TIERS[tier], (x, y, sz) => touchesBand(band, x, y, sz));
    const relief = cfg.relief;
    const colCells: { x: number; y: number; size: number; z: number }[] = [];
    for (const c of cells) {
      const [p, m, d] = sampleRGB(depth.rgba, depth.size, 4, (c.x + c.size / 2) / meta.cropSize, (c.y + c.size / 2) / meta.cropSize);
      if (m >= 0.15) colCells.push({ ...c, z: reliefZ(p, 1, d, relief) }); // quota della colonna, senza il salto allo sfondo
    }
    colCells.sort((a, b) => a.z - b.z); // dalla più lontana alla più vicina (ordine di disegno)
    const n = colCells.length;
    const aQ = new Float32Array(n * 2), aSize = new Float32Array(n), aRnd = new Float32Array(n * 4);
    const rnd = mulberry32(20221019); // data del rilascio di weic2216: stessa nuvola a ogni caricamento
    colCells.forEach((c, i) => {
      aQ[i * 2] = c.x + c.size / 2; aQ[i * 2 + 1] = c.y + c.size / 2; aSize[i] = c.size;
      for (let k = 0; k < 4; k++) aRnd[i * 4 + k] = rnd();
    });
    this.cellCount = n;

    // ---- nucleo che collassa: a ogni cellula (a rottura completa) tocca il guscio di pari rango per distanza dalla protostella
    const core = makeCore(cfg.sim.core);
    const tracks = buildTracks(core, sampleIc(core, n, mulberry32(SEED + 1)), mulberry32(SEED + 2));
    const dist = new Float64Array(n);
    colCells.forEach((c, i) => { // stessa formula dello shader: posizione «vol» della cellula
      const t = (cfg.d1 - c.z) / cfg.d1;
      const wx = meta.cropX0 - cfg.dot.x + c.x + c.size / 2, wy = cfg.dot.y - meta.cropY0 - (c.y + c.size / 2);
      const vx = wx * t + (aRnd[i * 4 + 2] - 0.5) * c.size * 6, vy = wy * t + (aRnd[i * 4 + 3] - 0.5) * c.size * 6;
      const vz = c.z * (1 - 2 * aRnd[i * 4]);
      dist[i] = Math.hypot(vx, vy, vz - cfg.zC);
    });
    const rank = rankByValue(dist);
    const aA = new Float32Array(n * 4), aB = new Float32Array(n * 4), aC = new Float32Array(n * 4), aD = new Float32Array(n * 4);
    const aE = new Float32Array(n * 4), aKind = new Float32Array(n);
    const sol = cfg.solar;
    // capitolo 2: assegnazione (gas/solido, raggio di destinazione, pianeta) per particella, nello stesso ordine delle tracce
    const schem: SchemAttrs | null = sol ? buildSchematic(sol.config, tracks.rc, tracks.accreted, mulberry32(SEED + 5)) : null;
    this.growth = sol ? sol.config.planets.map(makeGrowth) : [];
    const stag = mulberry32(SEED + 3);
    for (let i = 0; i < n; i++) {
      const j = rank[i];
      aA.set([tracks.tRel[j], tracks.a[j], tracks.p[j] / tracks.r0[j], tracks.nMean[j]], i * 4);
      aB.set([tracks.tL[j], tracks.p[j], tracks.rc[j], tracks.omegaVis[j]], i * 4);
      aC.set([tracks.r0hat[3 * j], tracks.r0hat[3 * j + 1], tracks.r0hat[3 * j + 2], tracks.phiL[j]], i * 4);
      aD.set([tracks.g[j], tracks.accreted[j], tracks.r0[j], stag()], i * 4);
      if (schem) {
        aE.set([schem.lnRT[j], schem.lnA[j], schem.lnT0[j], schem.lnTe[j]], i * 4);
        aKind[i] = schem.kind[j];
      } else aKind[i] = -1;
    }
    this.tracks = tracks;

    const quad = (): THREE.InstancedBufferGeometry => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      this.geometries.push(g);
      return g;
    };
    const colG = quad();
    colG.setAttribute('aQ', new THREE.InstancedBufferAttribute(aQ, 2));
    colG.setAttribute('aSize', new THREE.InstancedBufferAttribute(aSize, 1));
    colG.setAttribute('aRnd', new THREE.InstancedBufferAttribute(aRnd, 4));
    colG.setAttribute('aA', new THREE.InstancedBufferAttribute(aA, 4));
    colG.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 4));
    colG.setAttribute('aC', new THREE.InstancedBufferAttribute(aC, 4));
    colG.setAttribute('aD', new THREE.InstancedBufferAttribute(aD, 4));
    colG.setAttribute('aE', new THREE.InstancedBufferAttribute(aE, 4));
    colG.setAttribute('aKind', new THREE.InstancedBufferAttribute(aKind, 1));
    colG.instanceCount = n;
    // fondale: un solo quadrato grande come il ritaglio
    const bgG = quad();
    bgG.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array([meta.cropSize / 2, meta.cropSize / 2]), 2));
    bgG.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array([meta.cropSize]), 1));
    bgG.setAttribute('aRnd', new THREE.InstancedBufferAttribute(new Float32Array(4).fill(0.5), 4));
    bgG.instanceCount = 1;
    // getti: particelle casuali, la posizione la calcola lo shader (funzione di s)
    const nJ = JETS[tier];
    const jetRnd = new Float32Array(nJ * 4), jr = mulberry32(SEED + 4);
    for (let i = 0; i < jetRnd.length; i++) jetRnd[i] = jr();
    const jetG = quad();
    jetG.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(nJ * 2), 2));
    jetG.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(nJ).fill(1), 1));
    jetG.setAttribute('aRnd', new THREE.InstancedBufferAttribute(jetRnd, 4));
    jetG.instanceCount = nJ;

    // pianeti e linea del ghiaccio: istanze indicizzate da aSize (la posizione la dà lo shader o la CPU)
    const indexed = (count: number): THREE.InstancedBufferGeometry => {
      const g = quad();
      g.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2));
      g.setAttribute('aSize', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, k) => k), 1));
      g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(new Float32Array(count * 4).fill(0.5), 4));
      g.instanceCount = count;
      return g;
    };
    const planetG = indexed(sol ? sol.config.planets.length : 0);
    const ringG = indexed(sol ? RING_POINTS : 0);
    sol?.config.planets.forEach((p, k) => this.planetCol[k].set(...p.color));

    // asse di rotazione inclinato di 62° rispetto alla linea di vista: il disco che nasce si legge come disco
    const view = new THREE.Vector3(...dive.viewDir);
    const nUp = new THREE.Vector3(0, 1, 0).addScaledVector(view, -view.y).normalize();   // «su» dello schermo ⟂ vista
    const nRt = new THREE.Vector3().crossVectors(nUp, view).normalize();                 // «destra» dello schermo
    const axis = view.clone().multiplyScalar(Math.cos(INCLINATION))
      .addScaledVector(nUp, Math.sin(INCLINATION) * Math.cos(SCREEN_TILT))
      .addScaledVector(nRt, Math.sin(INCLINATION) * Math.sin(SCREEN_TILT)).normalize();
    const e1 = new THREE.Vector3(0, 0, 1).cross(axis).normalize(), e2 = axis.clone().cross(e1);
    const rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeBasis(e1, e2, axis));
    this.uC = new THREE.Vector3(0, 0, cfg.zC);
    this.rotBasis = [e1, e2, axis];
    const sc = sol?.config;
    const shared = {
      uPhoto: { value: photoTex },
      uDepth: { value: depthTex },
      uW0: { value: new THREE.Vector2(meta.cropX0 - cfg.dot.x, cfg.dot.y - meta.cropY0) },
      uCrop: { value: meta.cropSize },
      uO: { value: new THREE.Vector3(0, 0, cfg.d1) },
      uRelief: { value: new THREE.Vector3(relief.top, relief.back, relief.detail) },
      uBreak: { value: 0 },
      uMorph: { value: 0 },
      uT: { value: 0 },
      uC: { value: new THREE.Vector3(0, 0, cfg.zC) },
      uRot: { value: rot },
      uPxAU: { value: cfg.sim.coreRadius / cfg.sim.core.R0 },
      uTauSettle: { value: cfg.sim.core.tauSettle },
      uBig: { value: 1.5 },
      uAlpha: { value: 0.24 },
      uInvF: { value: 1 },
      uSprite: { value: 2.4 },
      uStar: { value: 0 },
      uJet: { value: 0 },
      uJetLen: { value: 0.25 * cfg.sim.coreRadius },
      uJetPhase: { value: 0 },
      // capitolo 2 (solarGlsl.ts)
      uT1: { value: cfg.sim.years },
      uRedis: { value: sc?.redistribution ?? 1 },
      uRhoMax: { value: sc?.display.rhoMax ?? 1 },
      uRho0: { value: sc?.display.r0 ?? 1 },
      uRMax: { value: sc?.rMax ?? 1 },
      uIce: { value: sc?.iceLine ?? 3 },
      uKappa: { value: sc?.spin.kappa ?? 0 },
      uRs: { value: sc?.spin.rs ?? 1 },
      uSpinFloor: { value: sc?.spin.floor ?? 0 },
      uSpinTau: { value: sc?.spin.tau ?? 1 },
      uGlow: { value: 1 },
      uPlanet: { value: this.planetU },
      uPlanetCol: { value: this.planetCol },
      uIceVis: { value: 0 },
      uIceLam: { value: 0 },
      uFocus: { value: new THREE.Vector2(-1, 0) },
    };
    const mk = (role: number, opaque: boolean): THREE.ShaderMaterial => {
      const m = new THREE.ShaderMaterial({
        vertexShader, fragmentShader,
        uniforms: { ...shared, uRole: { value: role } },
        transparent: !opaque,
        premultipliedAlpha: true,
        blending: opaque ? THREE.NoBlending : THREE.NormalBlending,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.materials.push(m);
      return m;
    };
    const bgMesh = new THREE.Mesh(bgG, mk(0, true));
    const colMesh = new THREE.Mesh(colG, mk(1, false));
    const glowMesh = new THREE.Mesh(bgG, mk(2, false)); // un'istanza, scalata dallo shader
    const jetMesh = new THREE.Mesh(jetG, mk(3, false));
    const planetMesh = new THREE.Mesh(planetG, mk(4, false));
    const ringMesh = new THREE.Mesh(ringG, mk(5, false));
    for (const m of [bgMesh, colMesh, glowMesh, jetMesh, planetMesh, ringMesh]) m.frustumCulled = false;
    bgMesh.renderOrder = 0; colMesh.renderOrder = 1; jetMesh.renderOrder = 2; glowMesh.renderOrder = 3; ringMesh.renderOrder = 4; planetMesh.renderOrder = 5;
    this.scene.add(bgMesh, colMesh, jetMesh, glowMesh, ringMesh, planetMesh);
    this.shared = shared;
  }

  resize(w: number, h: number, pixelRatio: number): void {
    this.w = w; this.h = h;
    this.uiScale = clamp(Math.min(w, h) / 500, 1, 1.8); // sui proiettori i pianeti sono un po' più grandi
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
  }

  /** Posizione nel mondo del corpo `index` (pianeti 0..7, Sole = SUN_INDEX) al tempo fisico `years`. */
  bodyWorld(dive: Dive, index: number, years: number, out = new THREE.Vector3()): THREE.Vector3 {
    const sol = dive.cfg.solar;
    if (!sol || index === SUN_INDEX || index < 0) return out.copy(this.uC);
    const st = planetState(sol.config, sol.config.planets[index], this.growth[index], dive.cfg.sim.years, years, this.pxPerAU(dive));
    return this.diskToWorld(st.rho * Math.cos(st.phi), st.rho * Math.sin(st.phi), 0, out);
  }

  private pxPerAU(dive: Dive): number { return dive.cfg.sim.coreRadius / dive.cfg.sim.core.R0; }

  private diskToWorld(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const [e1, e2, ax] = this.rotBasis;
    return out.copy(this.uC).addScaledVector(e1, x).addScaledVector(e2, y).addScaledVector(ax, z);
  }

  /** Disegna il fotogramma per il parametro s. `focus` è un primo piano su un corpo (interazione, non fa parte del percorso). */
  render(dive: Dive, s: number, focus: Focus | null = null, orbit: OrbitState | null = null): void {
    const cam = dive.cameraAt(s);
    const years = dive.yearsAt(s), morph = dive.morphAt(s);
    const sol = dive.cfg.solar;
    const t1 = dive.cfg.sim.years;
    const pxAU = this.pxPerAU(dive);
    // primo piano: la camera si avvicina al corpo e lo guarda (ln della distanza interpolato: avvicinamento esponenziale)
    let pos = new THREE.Vector3(...cam.pos), tgt = new THREE.Vector3(...cam.target);
    const sh = this.shared;
    if (focus && focus.k > 0 && sol) {
      const k = focus.k * focus.k * (3 - 2 * focus.k);
      const body = this.bodyWorld(dive, focus.index, years);
      const rel = pos.clone().sub(tgt);
      const tgt2 = tgt.clone().lerp(body, k);
      pos = tgt2.clone().add(rel.multiplyScalar(Math.exp(Math.log(FOCUS_DISTANCE) * k)));
      tgt = tgt2;
      sh.uFocus.value.set(focus.index, k);
    } else sh.uFocus.value.set(-1, 0);
    // rotazione dell'utente attorno al centro inquadrato (il Sole o il corpo in primo piano), introdotta gradualmente
    // dopo la fine del capitolo 1 (peso 0 fino a sim.to: la giunzione con il percorso resta invariata)
    let camUp: V3 = [0, 1, 0];
    if (orbit && sol && (orbit.yaw !== 0 || orbit.pitch !== 0)) {
      const rel = pos.clone().sub(tgt);
      // asse orientato verso l'alto dello schermo, deciso sulla vista NON ruotata: il segno non cambia durante il trascinamento
      const r = rel.clone().normalize();
      const upPerp = new THREE.Vector3(0, 1, 0).addScaledVector(r, -r.y);
      const ax = this.rotBasis[2];
      const axis: V3 = ax.dot(upPerp) >= 0 ? [ax.x, ax.y, ax.z] : [-ax.x, -ax.y, -ax.z];
      const o = orbitView([rel.x, rel.y, rel.z], camUp, axis, orbit.yaw, orbit.pitch, smoothstep(dive.cfg.sim.to, dive.cfg.sim.to + 0.25, s));
      pos = tgt.clone().add(new THREE.Vector3(...o.rel));
      camUp = o.up;
    }
    this.camera.fov = cam.fovY;
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    // in primo piano il corpo si sposta dalla parte opposta al pannello (a destra se orizzontale, in basso se verticale)
    const fk = focus && sol ? focus.k * focus.k * (3 - 2 * focus.k) : 0;
    if (fk > 0) {
      const wide = this.w / this.h >= 1.2;
      this.camera.setViewOffset(this.w, this.h, wide ? 0.17 * this.w * fk : 0, wide ? 0 : 0.2 * this.h * fk, this.w, this.h);
    } else this.camera.clearViewOffset();
    this.camera.position.copy(pos);
    this.camera.up.set(camUp[0], camUp[1], camUp[2]);
    this.camera.lookAt(tgt);
    this.camera.updateMatrixWorld(true);
    sh.uBreak.value = dive.breakAt(s);
    sh.uMorph.value = morph;
    sh.uT.value = years;
    sh.uAlpha.value = 0.24 + (ALPHA_SIM - 0.24) * morph;
    sh.uInvF.value = (2 * Math.tan((cam.fovY * Math.PI) / 360)) / this.h;
    const m = starMassAt(this.tracks, years);
    sh.uStar.value = clamp(m / STAR_REF);
    // getti: ~10 % del tasso di accrescimento (Frank et al. 2014); intensità normalizzata al tasso di Shu.
    // Nel capitolo 2 seguono il gas: spariscono con il disco gassoso (SOURCES.md)
    const rate = accretionRateAt(this.tracks, years, 3e4) / this.tracks.core.mdot;
    const gas = sol ? gasLeft(sol.config, years) : 1;
    sh.uJet.value = years > 0 ? (JET_FLOOR + (1 - JET_FLOOR) * clamp(rate)) * smoothstep(0, 0.03, m) * gas : 0;
    sh.uJetPhase.value = s * JET_CYCLES;
    if (sol) {
      const c = sol.config;
      sh.uGlow.value = glowPx(c, years) / c.glow.from;
      sh.uIceVis.value = iceLineVis(c, t1, years);
      sh.uIceLam.value = redistributionAt(c, t1, years);
      c.planets.forEach((p, k) => {
        const st = planetState(c, p, this.growth[k], t1, years, pxAU);
        this.planetU[k].set(st.rho, st.phi, st.px * this.uiScale, st.alpha);
      });
    }
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Corpi proiettati sullo schermo (px CSS) per l'ultimo fotogramma disegnato: servono ai bottoni invisibili che
   * rendono cliccabili il Sole e i pianeti e alla scritta della linea del ghiaccio.
   */
  anchors(dive: Dive, s: number): Anchor[] {
    const sol = dive.cfg.solar;
    if (!sol) return [];
    const years = dive.yearsAt(s), t1 = dive.cfg.sim.years;
    const c = sol.config, pxAU = this.pxPerAU(dive);
    const v = new THREE.Vector3();
    const proj = (id: string, index: number, w: THREE.Vector3, px: number, alpha: number): Anchor => {
      v.copy(w).project(this.camera);
      return { id, index, x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, px, alpha };
    };
    const out: Anchor[] = [];
    c.planets.forEach((p, k) => {
      const st = planetState(c, p, this.growth[k], t1, years, pxAU);
      out.push(proj(p.id, k, this.diskToWorld(st.rho * Math.cos(st.phi), st.rho * Math.sin(st.phi), 0, new THREE.Vector3()), st.px * this.uiScale, st.alpha));
    });
    const glow = glowPx(c, years);
    out.push(proj('sun', SUN_INDEX, this.uC, glow * 0.5, 1));
    // segnaposto della linea del ghiaccio: sul punto dell'anello più a sinistra sullo schermo (lontano dal testo sotto e dal Sole)
    const rhoIce = displayRadius(c, c.iceLine, redistributionAt(c, t1, years), pxAU);
    let best: { x: number; y: number } | null = null;
    for (let k = 0; k < 48; k++) {
      const th = (k / 48) * 2 * Math.PI;
      v.copy(this.diskToWorld(rhoIce * Math.cos(th), rhoIce * Math.sin(th), 0, new THREE.Vector3())).project(this.camera);
      const x = (v.x * 0.5 + 0.5) * this.w, y = (-v.y * 0.5 + 0.5) * this.h;
      if (!best || x < best.x) best = { x, y };
    }
    out.push({ id: 'ice', index: -1, x: best!.x, y: best!.y, px: 0, alpha: iceLineVis(c, t1, years) });
    return out;
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.renderer.dispose();
  }
}
