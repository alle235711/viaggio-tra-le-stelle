/**
 * La stessa matematica due volte: src/core/infall.ts (CPU, float64, il riferimento verificato contro la letteratura)
 * e src/sim/simGlsl.ts (GPU, float32, quella che disegna). Si valuta `simLocal` dello shader per un campione di
 * particelle a tempi diversi e si confronta con `stateAt`. Se divergono, ciò che si vede non è la fisica che si è testata.
 *
 * Il programma di prova è minimo e indipendente dall'app: un vertex shader che chiama simLocal e scrive il
 * risultato in una texture RGBA32F, un pixel per particella, poi readPixels.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright-core';
import { mulberry32 } from '../src/core/cells';
import { buildTracks, makeCore, sampleIc, stateAt, type State } from '../src/core/infall';
import { pilastri } from '../src/data/pilastri';
import { simGlsl } from '../src/sim/simGlsl';
import { findChromium, GL_ARGS } from './support';

const chromePath = findChromium();
let browser: Browser | null = null;
beforeAll(async () => { if (chromePath) browser = await chromium.launch({ executablePath: chromePath, args: GL_ARGS }); });
afterAll(async () => { await browser?.close(); });

interface Probe { glsl: string; tauSettle: number; n: number; A: number[]; B: number[]; C: number[]; D: number[]; times: number[] }

/** Eseguita nel browser. Restituisce, per ogni tempo, n × (x, y, z, heat) in float32. */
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
in vec4 aA; in vec4 aB; in vec4 aC; in vec4 aD;
uniform float uT; uniform float uN;
flat out vec4 vOut;
${p.glsl}
void main() {
  float heat; vec3 q = simLocal(uT, aA, aB, aC, aD, heat);
  vOut = vec4(q, heat);
  gl_Position = vec4((float(gl_VertexID) + 0.5) / uN * 2.0 - 1.0, 0.0, 0.0, 1.0);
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
  const attr = (name: string, data: number[]): void => {
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
  };
  attr('aA', p.A); attr('aB', p.B); attr('aC', p.C); attr('aD', p.D);
  gl.uniform1f(gl.getUniformLocation(prog, 'uN'), p.n);
  gl.uniform1f(gl.getUniformLocation(prog, 'uTauSettle'), p.tauSettle);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, p.n, 1, 0, gl.RGBA, gl.FLOAT, null);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return { ok: false, why: 'framebuffer float incompleto' };
  gl.viewport(0, 0, p.n, 1);
  const out: number[][] = [];
  for (const t of p.times) {
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(gl.getUniformLocation(prog, 'uT'), t);
    gl.drawArrays(gl.POINTS, 0, p.n);
    const px = new Float32Array(p.n * 4);
    gl.readPixels(0, 0, p.n, 1, gl.RGBA, gl.FLOAT, px);
    out.push(Array.from(px));
  }
  return { ok: true, out };
}

describe.skipIf(!chromePath)('simulazione: GPU (float32) contro CPU (float64)', () => {
  const cfg = pilastri.dots[0].dive.sim;
  const core = makeCore(cfg.core);
  const N = 3000;
  const tr = buildTracks(core, sampleIc(core, N, mulberry32(11)), mulberry32(12));
  const times = [0, 2e3, 3e4, 1e5, 2e5, 3.5e5, 4.5e5, 6e5];

  it('stesse posizioni e stesso calore, a ogni tempo, per ogni tipo di particella', async () => {
    const A: number[] = [], B: number[] = [], C: number[] = [], D: number[] = [];
    for (let j = 0; j < N; j++) { // stessi attributi che scrive DiveScene
      A.push(tr.tRel[j], tr.a[j], tr.p[j] / tr.r0[j], tr.nMean[j]);
      B.push(tr.tL[j], tr.p[j], tr.rc[j], tr.omegaVis[j]);
      C.push(tr.r0hat[3 * j], tr.r0hat[3 * j + 1], tr.r0hat[3 * j + 2], tr.phiL[j]);
      D.push(tr.g[j], tr.accreted[j], tr.r0[j], 0);
    }
    const page = await browser!.newPage();
    const res = await page.evaluate(runOnGpu, { glsl: simGlsl, tauSettle: core.tauSettle, n: N, A, B, C, D, times });
    await page.close();
    if (!res.ok) throw new Error(res.why);

    const st: State = { x: 0, y: 0, z: 0, heat: 0 };
    let worst = { err: 0, t: 0, j: 0, kind: '' };
    let nFall = 0, nDisk = 0, nAcc = 0, nRest = 0;
    times.forEach((t, k) => {
      for (let j = 0; j < N; j++) {
        stateAt(tr, j, t, st);
        const g = res.out[k].slice(4 * j, 4 * j + 4);
        const kind = t <= tr.tRel[j] ? 'riposo' : t < tr.tL[j] ? 'caduta' : tr.accreted[j] ? 'stella' : 'disco';
        if (kind === 'stella') { nAcc++; expect(g[3]).toBe(-1); expect(st.heat).toBe(-1); continue; }
        if (kind === 'caduta') nFall++; else if (kind === 'disco') nDisk++; else nRest++;
        // errore relativo alla scala della particella: il raggio iniziale in caduta, il raggio nel disco dopo
        const scale = kind === 'disco' ? Math.max(tr.rc[j], tr.p[j]) : tr.r0[j];
        const err = Math.hypot(g[0] - st.x, g[1] - st.y, g[2] - st.z) / scale;
        if (err > worst.err) worst = { err, t, j, kind };
        expect(Math.abs(g[3] - st.heat)).toBeLessThan(2e-3);
      }
    });
    // il campione copre tutti i regimi
    expect(nRest).toBeGreaterThan(100); expect(nFall).toBeGreaterThan(100); expect(nDisk).toBeGreaterThan(100); expect(nAcc).toBeGreaterThan(100);
    console.info(`errore massimo relativo GPU/CPU: ${worst.err.toExponential(2)} (${worst.kind}, t = ${worst.t}, particella ${worst.j}); campione: ${nRest} a riposo, ${nFall} in caduta, ${nDisk} nel disco, ${nAcc} sulla stella`);
    // sin/cos in GLSL hanno errore assoluto ≤ 2⁻¹¹ ≈ 4,9·10⁻⁴ in [−π, π] per specifica (SwiftShader ne usa ~2·10⁻⁴; le GPU
    // desktop sono molto più precise): a 6·10⁻⁴ del raggio, cioè meno di un quinto di pixel su un disco di 300 px, il
    // confronto resta comunque abbastanza stretto da vedere qualunque errore di formula (che darebbe scarti ≫ 10⁻²).
    expect(worst.err).toBeLessThan(6e-4);
  });
});
