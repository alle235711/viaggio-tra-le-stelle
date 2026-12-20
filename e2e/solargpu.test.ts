/**
 * Capitolo 2, la stessa matematica due volte: src/core/solar.ts (CPU, float64) e src/sim/solarGlsl.ts (GPU, float32).
 * Si valuta `solarPos` dello shader, con gli stessi attributi che scrive DiveScene, e si confronta con `schemState`.
 * Come per il capitolo 1 (simgpu.test.ts): programma di prova minimo che scrive in una texture RGBA32F e readPixels.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright-core';
import { mulberry32 } from '../src/core/cells';
import { buildTracks, makeCore, sampleIc, stateAt, type State } from '../src/core/infall';
import { KIND, buildSchematic, schemState, type SchemState } from '../src/core/solar';
import { pilastri } from '../src/data/pilastri';
import { simGlsl } from '../src/sim/simGlsl';
import { solarGlsl } from '../src/sim/solarGlsl';
import { findChromium, GL_ARGS } from './support';

const chromePath = findChromium();
let browser: Browser | null = null;
beforeAll(async () => { if (chromePath) browser = await chromium.launch({ executablePath: chromePath, args: GL_ARGS }); });
afterAll(async () => { await browser?.close(); });

interface Probe {
  glsl: string; n: number; times: number[];
  A: number[]; B: number[]; C: number[]; D: number[]; E: number[]; K: number[];
  uniforms: Record<string, number>;
}

/** Eseguita nel browser. Per ogni tempo e particella: pixel 2i = (x, y, z, vis), pixel 2i+1 = (comp, r, 0, 0). */
function runOnGpu(p: Probe): { ok: true; out: number[][] } | { ok: false; why: string } {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');
  if (!gl) return { ok: false, why: 'niente WebGL2' };
  if (!gl.getExtension('EXT_color_buffer_float')) return { ok: false, why: 'niente EXT_color_buffer_float' };
  const compile = (type: number, src: string): WebGLShader => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
    return sh;
  };
  const vs = `#version 300 es
precision highp float;
in vec4 aA; in vec4 aB; in vec4 aC; in vec4 aD; in vec4 aE; in float aKind;
uniform float uT; uniform float uN; uniform float uPxAU;
flat out vec4 vOut;
${p.glsl}
void main() {
  float heat; vec3 local = simLocal(min(uT, uT1), aA, aB, aC, aD, heat);
  float vis, comp, r;
  vec3 q = solarPos(uT, local, aD.x, aE, aKind, vis, comp, r);
  vOut = (gl_VertexID % 2 == 0) ? vec4(q, vis) : vec4(comp, r, 0.0, 0.0);
  gl_Position = vec4((float(gl_VertexID) + 0.5) / (2.0 * uN) * 2.0 - 1.0, 0.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}`;
  const fs = `#version 300 es
precision highp float;
flat in vec4 vOut; out vec4 o;
void main() { o = vOut; }`;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
  gl.useProgram(prog);
  // un attributo per istanza: si disegnano 2n punti e ogni coppia legge lo stesso valore (divisor 2)
  const attr = (name: string, data: number[], size: number): void => {
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(loc, 0);
  };
  // dati duplicati per coppia (semplice e senza istanze)
  const dup = (a: number[], size: number): number[] => {
    const o: number[] = [];
    for (let i = 0; i < a.length / size; i++) { const v = a.slice(i * size, i * size + size); o.push(...v, ...v); }
    return o;
  };
  attr('aA', dup(p.A, 4), 4); attr('aB', dup(p.B, 4), 4); attr('aC', dup(p.C, 4), 4); attr('aD', dup(p.D, 4), 4); attr('aE', dup(p.E, 4), 4); attr('aKind', dup(p.K, 1), 1);
  const u = (name: string, v: number): void => { gl.uniform1f(gl.getUniformLocation(prog, name), v); };
  u('uN', p.n);
  for (const [k, v] of Object.entries(p.uniforms)) u(k, v);
  const w = 2 * p.n;
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, 1, 0, gl.RGBA, gl.FLOAT, null);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return { ok: false, why: 'framebuffer float incompleto' };
  gl.viewport(0, 0, w, 1);
  const out: number[][] = [];
  for (const t of p.times) {
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    u('uT', t);
    gl.drawArrays(gl.POINTS, 0, w);
    const px = new Float32Array(w * 4);
    gl.readPixels(0, 0, w, 1, gl.RGBA, gl.FLOAT, px);
    out.push(Array.from(px));
  }
  return { ok: true, out };
}

describe.skipIf(!chromePath)('capitolo 2: GPU (float32) contro CPU (float64)', () => {
  const dive = pilastri.dots[0].dive;
  const sol = dive.solar!;
  const cfg = sol.config;
  const core = makeCore(dive.sim.core);
  const N = 3000;
  const tr = buildTracks(core, sampleIc(core, N, mulberry32(11)), mulberry32(12));
  const A = buildSchematic(cfg, tr.rc, tr.accreted, mulberry32(13));
  const T1 = dive.sim.years;
  const pxAU = dive.sim.coreRadius / dive.sim.core.R0;
  const times = [T1 * 1.0001, 7e5, 1.0e6, 1.5e6, 2e6, 3e6, 4.5e6, 7e6, 2e7, 4e7, 1e8];

  it('stessa posizione, stessa visibilità e stessa composizione, a ogni tempo, per ogni tipo di particella', async () => {
    const Ar: number[] = [], B: number[] = [], C: number[] = [], D: number[] = [], E: number[] = [], K: number[] = [];
    for (let j = 0; j < N; j++) { // stessi attributi che scrive DiveScene
      Ar.push(tr.tRel[j], tr.a[j], tr.p[j] / tr.r0[j], tr.nMean[j]);
      B.push(tr.tL[j], tr.p[j], tr.rc[j], tr.omegaVis[j]);
      C.push(tr.r0hat[3 * j], tr.r0hat[3 * j + 1], tr.r0hat[3 * j + 2], tr.phiL[j]);
      D.push(tr.g[j], tr.accreted[j], tr.r0[j], 0);
      E.push(A.lnRT[j], A.lnA[j], A.lnT0[j], A.lnTe[j]);
      K.push(A.kind[j]);
    }
    const uniforms = {
      uTauSettle: core.tauSettle, uPxAU: pxAU, uT1: T1, uRedis: cfg.redistribution, uRhoMax: cfg.display.rhoMax, uRho0: cfg.display.r0,
      uRMax: cfg.rMax, uIce: cfg.iceLine, uKappa: cfg.spin.kappa, uRs: cfg.spin.rs, uSpinFloor: cfg.spin.floor, uSpinTau: cfg.spin.tau,
    };
    const page = await browser!.newPage();
    const res = await page.evaluate(runOnGpu, { glsl: `${simGlsl}\n${solarGlsl}`, n: N, times, A: Ar, B, C, D, E, K, uniforms });
    await page.close();
    if (!res.ok) throw new Error(res.why);

    const st: State = { x: 0, y: 0, z: 0, heat: 0 };
    const sc: SchemState = { rho: 0, phi: 0, z: 0, vis: 0, comp: 0, r: 0 };
    const worst = { pos: 0, vis: 0, comp: 0, rr: 0 };
    const count = { gas: 0, stay: 0, planet: 0 };
    times.forEach((t, k) => {
      for (let j = 0; j < N; j++) {
        if (A.kind[j] === KIND.star) continue;
        // r1, φ1 dal capitolo 1 a t1, come fa lo shader con simLocal(t1)
        stateAt(tr, j, T1, st);
        schemState(cfg, A, j, Math.hypot(st.x, st.y), Math.atan2(st.y, st.x), tr.g[j], T1, t, pxAU, sc);
        const o = res.out[k], b = 8 * j;
        const gx = o[b], gy = o[b + 1], gz = o[b + 2], gvis = o[b + 3], gcomp = o[b + 4], gr = o[b + 5];
        const cx = sc.rho * Math.cos(sc.phi), cy = sc.rho * Math.sin(sc.phi);
        // errore di posizione relativo al raggio disegnato (px del mondo)
        const pos = Math.hypot(gx - cx, gy - cy, gz - sc.z) / Math.max(sc.rho, 0.1);
        worst.pos = Math.max(worst.pos, pos);
        worst.vis = Math.max(worst.vis, Math.abs(gvis - sc.vis));
        worst.comp = Math.max(worst.comp, Math.abs(gcomp - sc.comp));
        worst.rr = Math.max(worst.rr, Math.abs(Math.log(gr / sc.r)));
        if (A.kind[j] === KIND.gas) count.gas++; else if (A.kind[j] === KIND.solidStay) count.stay++; else count.planet++;
      }
    });
    expect(count.gas).toBeGreaterThan(500); expect(count.stay).toBeGreaterThan(100); expect(count.planet).toBeGreaterThan(300);
    console.info(`errori massimi GPU/CPU: posizione ${worst.pos.toExponential(2)} del raggio, visibilità ${worst.vis.toExponential(2)}, composizione ${worst.comp.toExponential(2)}, ln r ${worst.rr.toExponential(2)}; campione: ${count.gas} gas, ${count.stay} solidi fermi, ${count.planet} solidi dei pianeti (per tempo, somma su ${times.length} tempi)`);
    // la posizione eredita l'errore di sin/cos (≤ 2⁻¹¹ per specifica) già visto nel capitolo 1, più ln/exp/pow in float32; scarti di formula sarebbero ≫ 10⁻²
    expect(worst.pos).toBeLessThan(2e-3);
    expect(worst.vis).toBeLessThan(5e-3);
    expect(worst.comp).toBeLessThan(5e-3);
    expect(worst.rr).toBeLessThan(2e-3);
  });
});
