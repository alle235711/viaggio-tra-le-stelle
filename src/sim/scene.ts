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
import { reliefZ, sampleRGB } from '../core/relief';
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
  private readonly shared: Record<string, { value: unknown }> & {
    uBreak: { value: number }; uMorph: { value: number }; uT: { value: number }; uAlpha: { value: number };
    uStar: { value: number }; uJet: { value: number }; uJetPhase: { value: number }; uInvF: { value: number };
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
    const stag = mulberry32(SEED + 3);
    for (let i = 0; i < n; i++) {
      const j = rank[i];
      aA.set([tracks.tRel[j], tracks.a[j], tracks.p[j] / tracks.r0[j], tracks.nMean[j]], i * 4);
      aB.set([tracks.tL[j], tracks.p[j], tracks.rc[j], tracks.omegaVis[j]], i * 4);
      aC.set([tracks.r0hat[3 * j], tracks.r0hat[3 * j + 1], tracks.r0hat[3 * j + 2], tracks.phiL[j]], i * 4);
      aD.set([tracks.g[j], tracks.accreted[j], tracks.r0[j], stag()], i * 4);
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

    // asse di rotazione inclinato di 62° rispetto alla linea di vista: il disco che nasce si legge come disco
    const view = new THREE.Vector3(...dive.viewDir);
    const nUp = new THREE.Vector3(0, 1, 0).addScaledVector(view, -view.y).normalize();   // «su» dello schermo ⟂ vista
    const nRt = new THREE.Vector3().crossVectors(nUp, view).normalize();                 // «destra» dello schermo
    const axis = view.clone().multiplyScalar(Math.cos(INCLINATION))
      .addScaledVector(nUp, Math.sin(INCLINATION) * Math.cos(SCREEN_TILT))
      .addScaledVector(nRt, Math.sin(INCLINATION) * Math.sin(SCREEN_TILT)).normalize();
    const e1 = new THREE.Vector3(0, 0, 1).cross(axis).normalize(), e2 = axis.clone().cross(e1);
    const rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeBasis(e1, e2, axis));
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
    bgMesh.frustumCulled = colMesh.frustumCulled = glowMesh.frustumCulled = jetMesh.frustumCulled = false;
    bgMesh.renderOrder = 0; colMesh.renderOrder = 1; jetMesh.renderOrder = 2; glowMesh.renderOrder = 3;
    this.scene.add(bgMesh, colMesh, jetMesh, glowMesh);
    this.shared = shared;
  }

  resize(w: number, h: number, pixelRatio: number): void {
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
  }

  /** Disegna il fotogramma per il parametro s. Nessuno stato nascosto. */
  render(dive: Dive, s: number): void {
    const cam = dive.cameraAt(s);
    this.camera.fov = cam.fovY;
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(...cam.pos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(cam.target[0], cam.target[1], cam.target[2]);
    this.camera.updateMatrixWorld(true);
    const sh = this.shared;
    const years = dive.yearsAt(s), morph = dive.morphAt(s);
    sh.uBreak.value = dive.breakAt(s);
    sh.uMorph.value = morph;
    sh.uT.value = years;
    sh.uAlpha.value = 0.24 + (ALPHA_SIM - 0.24) * morph;
    sh.uInvF.value = (2 * Math.tan((cam.fovY * Math.PI) / 360)) / this.h;
    const m = starMassAt(this.tracks, years);
    sh.uStar.value = clamp(m / STAR_REF);
    // getti: ~10 % del tasso di accrescimento (Frank et al. 2014); intensità normalizzata al tasso di Shu
    const rate = accretionRateAt(this.tracks, years, 3e4) / this.tracks.core.mdot;
    sh.uJet.value = years > 0 ? (JET_FLOOR + (1 - JET_FLOOR) * clamp(rate)) * smoothstep(0, 0.03, m) : 0;
    sh.uJetPhase.value = s * JET_CYCLES;
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.renderer.dispose();
  }
}
