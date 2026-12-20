/**
 * Capitolo 2 in GLSL: la stessa matematica di src/core/solar.ts (`schemState`), valutata in float32 per ogni vertice.
 * Il confronto CPU float64 / GPU float32 è e2e/solargpu.test.ts. Da includere DOPO simGlsl e con `uniform float uPxAU` già dichiarata.
 *
 * Attributi per particella (oltre a quelli del capitolo 1):
 *   E = (ln r_T, ln a_pianeta, ln t_inizio, ln t_fine)   destinazione, orbita del pianeta, finestra di assorbimento (gas: t_fine = dispersione)
 *   kind = −1 stella · 0 gas · 1 solido che resta · 2 solido di un pianeta
 */
export const solarGlsl = /* glsl */ `
uniform float uT1;         // fine del capitolo 1, anni
uniform float uRedis;      // data in cui i raggi hanno raggiunto la destinazione, anni
uniform float uRhoMax;     // raggio disegnato di rMax, px del mondo
uniform float uRho0;       // r0 della scala logaritmica, UA
uniform float uRMax;       // UA
uniform float uIce;        // linea del ghiaccio, UA
uniform float uKappa;      // rotazione mostrata
uniform float uRs;
uniform float uSpinFloor;
uniform float uSpinTau;

float solarLam(float t) { return smoothstep(0.0, log(uRedis / uT1), log(max(t, uT1) / uT1)); }
float solarRho(float r, float lam) {
  float lin = r * uPxAU;
  float lg = uRhoMax * log(1.0 + r / uRho0) / log(1.0 + uRMax / uRho0);
  return mix(lin, lg, lam);
}
float solarSpinPhase(float lt) { return uSpinFloor * lt + (1.0 - uSpinFloor) * uSpinTau * (1.0 - exp(-lt / uSpinTau)); }
float solarSpinRate(float r) { return uKappa * pow(r * r + uRs * uRs, -0.75); }

// posizione nel sistema del disco (px del mondo) di una particella del disco al tempo t > uT1.
// local = simLocal(uT1, ...) in UA; g = numero gaussiano di spessore (D.x)
vec3 solarPos(float t, vec3 local, float g, vec4 E, float kind, out float vis, out float comp, out float rOut) {
  float lt = log(t / uT1), lnT = log(t);
  float lam = solarLam(t);
  float r1 = max(length(local.xy), 1e-4);
  float phi1 = atan(local.y, local.x);
  float lnr = log(r1) + (E.x - log(r1)) * lam;
  vis = 1.0;
  if (kind > 1.5) {
    float psi = E.w > E.z ? smoothstep(E.z, E.w, lnT) : 1.0;
    lnr += (E.y - lnr) * psi;
    vis = 1.0 - smoothstep(E.w - 0.12, E.w, lnT);
  } else if (kind < 0.5) {
    vis = 1.0 - smoothstep(E.w - 0.35, E.w, lnT);
  }
  float r = exp(lnr);
  rOut = r;
  float rho = solarRho(r, lam);
  float phi = phi1 + solarSpinRate(r) * solarSpinPhase(lt);
  phi -= 2.0 * SIM_PI * floor((phi + SIM_PI) / (2.0 * SIM_PI));
  float thin = kind < 0.5 ? 1.0 : 1.0 - 0.85 * smoothstep(log(1.0e6), log(5.0e6), lnT);
  float z = 0.05 * rho * pow(r / 100.0, 0.25) * g * thin;
  comp = smoothstep(uIce * 0.85, uIce * 1.15, exp(E.x)) * lam;
  return vec3(rho * cos(phi), rho * sin(phi), z);
}
`;
