/**
 * Scena Three.js dell'immersione: un solo InstancedBufferGeometry (le cellule del ritaglio) disegnato con
 * gli shader di shaders.ts. Tutto lo stato visibile è funzione di (Dive, s): render(dive, s) è puro rispetto a s.
 */
import * as THREE from 'three';
import { buildBand, touchesBand } from '../core/band';
import { buildCells, mulberry32, TIERS, type TierName } from '../core/cells';
import type { Dive, DiveConfig } from '../core/dive';
import { reliefZ, sampleRGB } from '../core/relief';
import type { DepthMap } from './depth';
import { fragmentShader, vertexShader } from './shaders';

export interface SceneInit {
  canvas: HTMLCanvasElement;
  photo: HTMLCanvasElement;           // ritaglio della foto, 1 texel = 1 px immagine
  depth: DepthMap;
  cfg: DiveConfig;
  tier: TierName;
}

export class DiveScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly cellCount: number;
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.5, 30000);
  private readonly scene = new THREE.Scene();
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly geometries: THREE.InstancedBufferGeometry[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly shared: { uBreak: { value: number }; uTau: { value: number } };
  private w = 1;
  private h = 1;

  constructor(init: SceneInit) {
    const { canvas, photo, depth, cfg, tier } = init;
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
    colG.instanceCount = n;
    // fondale: un solo quadrato grande come il ritaglio
    const bgG = quad();
    bgG.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array([meta.cropSize / 2, meta.cropSize / 2]), 2));
    bgG.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array([meta.cropSize]), 1));
    bgG.setAttribute('aRnd', new THREE.InstancedBufferAttribute(new Float32Array(4).fill(0.5), 4));
    bgG.instanceCount = 1;

    // asse di rotazione inclinato di ~55° rispetto alla vista: il disco che nasce si legge come disco
    const axis = new THREE.Vector3(0.8, 0.15, 0.58).normalize();
    const shared = {
      uPhoto: { value: photoTex },
      uDepth: { value: depthTex },
      uW0: { value: new THREE.Vector2(meta.cropX0 - cfg.dot.x, cfg.dot.y - meta.cropY0) },
      uCrop: { value: meta.cropSize },
      uO: { value: new THREE.Vector3(0, 0, cfg.d1) },
      uRelief: { value: new THREE.Vector3(relief.top, relief.back, relief.detail) },
      uBreak: { value: 0 },
      uTau: { value: 0 },
      uC: { value: new THREE.Vector3(0, 0, cfg.zC) },
      uCore: { value: 380 },
      uAxis: { value: axis },
      uBig: { value: 1.5 },
      uAlpha: { value: 0.24 },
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
    bgMesh.frustumCulled = colMesh.frustumCulled = glowMesh.frustumCulled = false;
    bgMesh.renderOrder = 0; colMesh.renderOrder = 1; glowMesh.renderOrder = 2;
    this.scene.add(bgMesh, colMesh, glowMesh);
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
    this.shared.uBreak.value = dive.breakAt(s);
    this.shared.uTau.value = dive.tauAt(s);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.renderer.dispose();
  }
}
