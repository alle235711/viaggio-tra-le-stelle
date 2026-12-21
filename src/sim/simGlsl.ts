/**
 * Evoluzione analitica di una particella del nucleo che collassa, in GLSL: la stessa matematica di
 * src/core/infall.ts (`stateAt`), valutata in float32 per ogni vertice. Nessuno snapshot: la posizione è una
 * funzione esplicita del tempo fisico, quindi scorrere avanti e indietro è esatto.
 * Le due implementazioni sono confrontate da e2e/simgpu.test.ts (CPU float64 contro GPU float32).
 *
 * Attributi per particella, tutti in UA e anni, sistema in cui z è l'asse di rotazione:
 *   A = (tRel, a, q, n)        rilascio, semiasse, q = p/r0 = 1 − e, moto medio
 *   B = (tL, p, rc, ωvis)      atterraggio, semilato retto, raggio circolare, velocità angolare mostrata
 *   C = (r̂0.x, r̂0.y, r̂0.z, φL) direzione dell'apoastro, azimut all'atterraggio
 *   D = (g, accresciuta, r0, casuale)
 * Si usa q e non e = 1 − q perché per i gusci polari q ≪ 1 e in float32 1 − q si arrotonda a 1.
 */
export const simGlsl = /* glsl */ `
#define SIM_PI 3.14159265358979
uniform float uTauSettle;   // anni

float simKepler(float M, float e) {
  float lo = SIM_PI, hi = 2.0 * SIM_PI, E = clamp(M, lo, hi);
  for (int k = 0; k < 32; k++) {
    float f = E - e * sin(E) - M;
    if (f > 0.0) hi = E; else lo = E;
    float En = E - f / (1.0 - e * cos(E));
    if (!(En > lo && En < hi)) En = 0.5 * (lo + hi);
    E = En;
  }
  return E;
}

float simDiskScale(float r) { return 0.05 * r * pow(max(r, 1e-3) / 100.0, 0.25); }

// posizione (UA) e calore: heat = −1 se la particella è già sulla stella
vec3 simLocal(float t, vec4 A, vec4 B, vec4 C, vec4 D, out float heat) {
  float tRel = A.x, a = A.y, q = A.z, n = A.w;
  float e = 1.0 - q;
  heat = 0.0;
  vec3 rh = C.xyz;
  if (t <= tRel) return rh * D.z;
  if (t < B.x) {
    float E = simKepler(SIM_PI + n * (t - tRel), e);
    float s = length(rh.xy);
    vec2 th = s > 1e-6 ? vec2(-rh.y, rh.x) / s : vec2(0.0, 1.0);
    float Aa = a * (e - cos(E));
    float Bb = -a * sqrt(max(0.0, q * (2.0 - q))) * sin(E);
    return vec3(Aa * rh.xy + Bb * th, Aa * rh.z);
  }
  float dt = t - B.x;
  if (D.y > 0.5) { heat = -1.0; return vec3(0.0); }
  float k = exp(-dt / uTauSettle);
  float r = B.z + (B.y - B.z) * k;
  float phi = C.w + B.w * dt;
  // sin/cos di argomenti grandi sono imprecisi su molte GPU: si riduce l'angolo a [−π, π) prima (esatto in float32)
  phi -= 2.0 * SIM_PI * floor((phi + SIM_PI) / (2.0 * SIM_PI));
  float fl = 0.28 * (1.0 - smoothstep(1.0, 2.5, log(B.z) / 2.302585093));
  heat = fl + (0.9 - fl) * exp(-dt / 4.0e4);
  return vec3(r * cos(phi), r * sin(phi), simDiskScale(r) * D.x * (1.0 - k));
}
`;
