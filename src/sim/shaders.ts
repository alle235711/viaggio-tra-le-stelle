import { simGlsl } from './simGlsl';
import { solarGlsl } from './solarGlsl';

/**
 * Shader della ricostruzione. Due ruoli, stessa foto e stessa camera del passaggio:
 *
 *  FONDALE (uRole 0)   un piano lontano (z = −back) con la foto intera: le stelle di sfondo. Sotto la colonna
 *                      viene scurito: dietro la nube non c'è nulla da vedere.
 *  COLONNA (uRole 1)   le cellule del ritaglio dove c'è la colonna, spostate in profondità («gonfiate»).
 *
 * Gli angoli di ogni cellula stanno sulle semirette che escono dalla camera del passaggio: da lì il
 * fotogramma è IDENTICO alla foto per qualunque rilievo; il volume emerge solo quando la camera si muove.
 *
 *  b = 0   la cellula è un tassello opaco della mesh (la foto con volume).
 *  b → 1   si stacca dalla superficie, si rimpicciolisce in una particella morbida che conserva il colore
 *          dei pixel Webb e cade dentro la colonna. Premoltiplicato: alpha = 1−b e luce additiva ∝ b:
 *          nessuna dissolvenza tra due immagini diverse, è la stessa cellula che cambia forma.
 *  m > 0   transizione: le stesse particelle (stesso colore Webb) si dispongono nella sfera del nucleo denso,
 *          ciascuna al suo posto per distanza dalla protostella.
 *  t > 0   simulazione: ogni particella segue la sua traiettoria kepleriana di caduta e poi il disco
 *          (src/sim/simGlsl.ts, stessa matematica di src/core/infall.ts). Posizione = funzione esplicita di (particella, b, m, t).
 *
 *  t > t1  capitolo 2 (src/sim/solarGlsl.ts): i raggi si ridistribuiscono sul profilo del Sistema Solare (disegnati in scala
 *          logaritmica), i solidi vengono assorbiti dai pianeti, il gas si disperde; i pianeti sono sprite con dimensioni
 *          calcolate dalla CPU (src/core/solar.ts).
 *
 *  Ruoli: 0 fondale · 1 cellule/particelle · 2 bagliore della protostella · 3 getti (schematici) · 4 pianeti · 5 linea del ghiaccio.
 *
 * Unità: pixel dell'immagine originale. La quota segue src/core/relief.ts.
 */
export const vertexShader = /* glsl */ `
precision highp float;
precision highp sampler2D;

attribute vec2 aQ;       // centro della cellula, px del ritaglio (y verso il basso)
attribute float aSize;   // lato della cellula, px
attribute vec4 aRnd;     // quattro numeri casuali stabili per particella
attribute vec4 aA;       // traiettoria: vedi simGlsl.ts
attribute vec4 aB;
attribute vec4 aC;
attribute vec4 aD;
attribute vec4 aE;       // capitolo 2: vedi solarGlsl.ts
attribute float aKind;   // capitolo 2: −1 stella, 0 gas, 1 solido che resta, 2 solido di un pianeta

uniform sampler2D uDepth;
uniform float uRole;     // 0 fondale, 1 colonna/particelle, 2 bagliore, 3 getti, 4 pianeti, 5 linea del ghiaccio
uniform vec2 uW0;        // mondo = (uW0.x + q.x, uW0.y - q.y)
uniform float uCrop;     // lato del ritaglio, px
uniform vec3 uO;         // camera del passaggio (mondo)
uniform vec3 uRelief;    // cima, sfondo, dettaglio
uniform float uBreak;    // rottura 0..1
uniform float uMorph;    // transizione nube → nucleo 0..1
uniform float uT;        // tempo fisico, anni (negativo prima di t = 0)
uniform vec3 uC;         // protostella (mondo)
uniform mat3 uRot;       // sistema della simulazione (z = asse di rotazione) → mondo
uniform float uPxAU;     // px del mondo per UA
uniform float uBig;      // fattore di ingrandimento delle particelle
uniform float uInvF;     // 1 / lunghezza focale in px CSS: dimensione mondo di 1 px CSS a distanza 1
uniform float uSprite;   // lato base delle particelle in simulazione, px CSS
uniform float uStar;     // massa della protostella, 0..1 (rispetto a 0,6 M☉)
uniform float uJet;      // intensità dei getti 0..1
uniform float uJetLen;   // lunghezza dei getti, px del mondo
uniform float uJetPhase; // fase del flusso dei getti (funzione di s)
uniform float uGlow;     // fattore di scala dell'alone della protostella (contrazione verso la sequenza principale)
uniform vec4 uPlanet[8]; // pianeti (CPU): raggio disegnato (px mondo), azimut, diametro (px CSS), opacità
uniform vec3 uPlanetCol[8];
uniform float uIceVis;   // visibilità della linea del ghiaccio
uniform float uIceLam;   // ridistribuzione 0..1 (raggio della linea)
uniform vec2 uFocus;     // x = corpo in primo piano (0..7 pianeti, 8 Sole, −1 nessuno), y = grado 0..1

varying vec2 vLocal;
varying vec2 vUV;
varying float vB;
varying float vFade;
varying float vHeat;
varying float vLod;
varying float vAux;
varying float vComp;   // capitolo 2: 0 roccia … 1 ghiaccio
varying float vKind;   // capitolo 2: 0 gas, 1 solido
varying float vPh2;    // capitolo 2: quanto i colori Webb lasciano posto ai colori schematici
varying vec3 vCol;     // capitolo 2: colore del pianeta
varying vec3 vLight;   // capitolo 2: direzione della stella vista dal pianeta (spazio vista)

${simGlsl}
${solarGlsl}

float colZ(vec3 d) { return uRelief.x * (d.r + uRelief.z * (d.b - 0.5)); }
vec3 depthAt(vec2 q) { return texture2D(uDepth, q / uCrop).rgb; }
vec3 rayProject(vec2 q, float h) {
  vec2 w = vec2(uW0.x + q.x, uW0.y - q.y);
  float t = (uO.z - h) / uO.z;
  return vec3(uO.xy + (w - uO.xy) * t, h);
}

void billboard(vec3 center, float sizeWorld, out vec4 clip) {
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  clip = projectionMatrix * viewMatrix * vec4(center + (r * position.x + u * position.y) * sizeWorld, 1.0);
}

void main() {
  vec2 qc = aQ + position.xy * aSize;
  vLocal = position.xy + 0.5;
  vUV = qc / uCrop;
  vAux = 0.0; vComp = 0.0; vKind = 1.0; vPh2 = 0.0; vCol = vec3(1.0);

  if (uRole > 4.5) {
    // linea del ghiaccio: anello tratteggiato di punti nel piano del disco, raggio = 3 UA disegnati
    float N = 320.0;
    float i = aSize;
    float th = 6.2831853 * i / N;
    float rho = solarRho(uIce, uIceLam);
    vec3 P = uC + uRot * vec3(rho * cos(th), rho * sin(th), 0.0);
    vec4 mvC = viewMatrix * vec4(P, 1.0);
    float dash = step(fract(i / 10.0), 0.5);
    vB = 1.0; vHeat = 0.0; vLod = 0.0;
    vFade = uIceVis * dash;
    vec4 clip; billboard(P, 3.2 * uInvF * max(-mvC.z, 0.01), clip);
    gl_Position = clip;
    return;
  }

  if (uRole > 3.5) {
    // pianeti: dischi di dimensione fissa sullo schermo, posizione e dimensione dalla CPU (src/core/solar.ts)
    int k = int(aSize + 0.5);
    vec4 pl = uPlanet[k];
    vec3 P = uC + uRot * vec3(pl.x * cos(pl.y), pl.x * sin(pl.y), 0.0);
    vec4 mvC = viewMatrix * vec4(P, 1.0);
    float foc = (abs(uFocus.x - float(k)) < 0.5) ? uFocus.y : 0.0;
    vec4 clip; billboard(P, pl.z * (1.0 + 8.0 * foc) * uInvF * max(-mvC.z, 0.01), clip);
    vB = 1.0; vHeat = 0.0; vLod = 0.0;
    vFade = pl.w;
    vCol = uPlanetCol[k];
    vLight = normalize((viewMatrix * vec4(uC, 1.0)).xyz - mvC.xyz);
    gl_Position = clip;
    return;
  }

  if (uRole > 2.5) {
    // getti: flusso schematico lungo l'asse di rotazione (le velocità vere, 100–1000 km/s, non si possono animare)
    float side = aRnd.y < 0.5 ? -1.0 : 1.0;
    float u = fract(aRnd.x + uJetPhase * (0.7 + 0.6 * aRnd.z));
    float l = uJetLen * pow(u, 1.6);
    float psi = 6.2831853 * fract(aRnd.w * 91.7);
    float rho = l * 0.07 * sqrt(fract(aRnd.w * 37.3));
    vec3 P = uC + uRot * vec3(rho * cos(psi), rho * sin(psi), side * l);
    vec4 mvC = viewMatrix * vec4(P, 1.0);
    float px = (2.2 + 2.6 * aRnd.z) * (1.0 - 0.45 * u);
    vec4 clip; billboard(P, px * uInvF * max(-mvC.z, 0.01), clip);
    vB = 1.0; vHeat = 0.0; vLod = 0.0;
    vFade = uJet * smoothstep(0.0, 0.04, u) * pow(1.0 - u, 1.3) * smoothstep(0.4, 4.0, -mvC.z);
    vAux = u;
    gl_Position = clip;
    return;
  }

  if (uRole > 1.5) {
    // bagliore della protostella: cartellone additivo di dimensione fissa sullo schermo, cresce con la massa
    vec4 mvC = viewMatrix * vec4(uC, 1.0);
    float px = mix(6.0, 96.0, sqrt(clamp(uStar, 0.0, 1.0))) * uGlow * (1.0 + 3.5 * (abs(uFocus.x - 8.0) < 0.5 ? uFocus.y : 0.0));
    vB = 0.0; vFade = 1.0; vHeat = 0.0; vLod = 0.0;
    vec4 clip; billboard(uC, px * uInvF * max(-mvC.z, 0.01), clip);
    gl_Position = clip;
    return;
  }

  if (uRole < 0.5) {
    // fondale: piano lontano, stessa semiretta del fotogramma del passaggio
    vec3 Pb = rayProject(qc, -uRelief.y);
    vB = 0.0; vFade = 1.0; vHeat = 0.0; vLod = 0.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(Pb, 1.0);
    return;
  }

  vec3 dC = depthAt(aQ);
  float hC = colZ(dC);
  vec3 S = rayProject(aQ, hC);
  float tC = (uO.z - hC) / uO.z;
  vec3 Pk = rayProject(qc, colZ(depthAt(qc)));        // vertice esatto della superficie

  float b = uBreak;
  float bs = smoothstep(aRnd.y * 0.45, aRnd.y * 0.45 + 0.55, b); // rottura sfalsata fra le particelle

  float zVol = hC * (1.0 - 2.0 * aRnd.x);             // profondità nella colonna: [-h, +h]
  vec3 vol = vec3(S.xy + (aRnd.zw - 0.5) * aSize * 6.0 * smoothstep(0.3, 1.0, bs), zVol);
  float be = bs * bs * (3.0 - 2.0 * bs);               // il distacco parte piano: nessuna fessura iniziale
  vec3 Pc = mix(S, vol, be);

  // transizione: dalla nube ricostruita alla posizione della simulazione (al suo t, = sfera del nucleo per t ≤ 0)
  float heat;
  vec3 local = simLocal(clamp(uT, 0.0, uT1), aA, aB, aC, aD, heat);
  vec3 Psim = uC + uRot * (local * uPxAU);
  float vis2 = 1.0, lt2 = 0.0;
  if (uT > uT1) {
    // capitolo 2: stessa particella, ora sul profilo del Sistema Solare (la stella e il calore del capitolo 1 restano com'erano)
    float rr, comp;
    Psim = uC + uRot * solarPos(uT, local, aD.x, aE, aKind, vis2, comp, rr);
    lt2 = log(uT / uT1);
    vComp = comp;
    if (heat > -0.5) heat = 0.0;
  }
  vKind = aKind > 0.5 ? 1.0 : 0.0;
  vPh2 = smoothstep(0.0, 0.6, lt2);
  float ms = smoothstep(aD.w * 0.35, aD.w * 0.35 + 0.65, uMorph); // sfalsata fra le particelle; = 1 per m = 1
  float me = ms * ms * (3.0 - 2.0 * ms);
  Pc = mix(Pc, Psim, me);

  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec4 mvC = viewMatrix * vec4(Pc, 1.0);
  // le cellule crescono subito un poco (coprono le fessure), poi diventano particelle morbide
  float grow = mix(1.0, 1.6, smoothstep(0.0, 0.2, bs));
  float big = mix(grow, uBig * (0.45 + 1.1 * aRnd.w * aRnd.w + 0.25), smoothstep(0.2, 1.0, bs));
  float sizeW = aSize * tC * big;
  // in simulazione le particelle hanno dimensione fissa sullo schermo (px CSS), non in unità del mondo
  float sizeS = uSprite * (0.6 + 1.0 * aRnd.w * aRnd.w) * (1.0 + 0.6 * (1.0 - vKind) * vPh2) * uInvF * max(-mvC.z, 0.01);
  sizeW = mix(sizeW, sizeS, me);
  vec3 ob = (right * position.x + up * position.y) * sizeW;
  vec3 P = Pc + mix((Pk - S) * grow, ob, smoothstep(0.1, 0.8, bs));

  vec4 mv = viewMatrix * vec4(P, 1.0);
  // attorno alla camera resta una bolla vuota: le particelle vicine svaniscono (in simulazione la camera è vicina al disco: bolla minima)
  float near0 = mix(30.0, 0.4, me), near1 = mix(150.0, 2.5, me);
  float fadeNear = smoothstep(near0, near1, -mv.z);
  float alive = heat < -0.5 ? 0.0 : 1.0;                // già caduta sulla stella: la sua luce è nel bagliore
  vFade = mix(1.0, fadeNear, bs) * alive * vis2;
  vB = bs;
  vHeat = max(heat, 0.0) * me;
  vLod = bs * log2(aSize);
  gl_Position = projectionMatrix * mv;
}
`;

export const fragmentShader = /* glsl */ `
precision highp float;
precision highp sampler2D;

uniform sampler2D uPhoto;
uniform sampler2D uDepth;
uniform float uRole;
uniform float uAlpha;     // peso della luce additiva delle particelle
uniform float uBreak;
uniform float uMorph;
uniform float uStar;

varying vec2 vLocal;
varying vec2 vUV;
varying float vB;
varying float vFade;
varying float vHeat;
varying float vLod;
varying float vAux;
varying float vComp;
varying float vKind;
varying float vPh2;
varying vec3 vCol;
varying vec3 vLight;

void main() {
  if (uRole > 4.5) {
    // linea del ghiaccio: punti azzurri
    float d2 = dot(vLocal * 2.0 - 1.0, vLocal * 2.0 - 1.0);
    gl_FragColor = vec4(vec3(0.55, 0.78, 1.0) * exp(-d2 * 2.2) * vFade * 1.6, 0.0);
    return;
  }
  if (uRole > 3.5) {
    // pianeta: disco con ombreggiatura da sfera e un alone tenue (premoltiplicato, sopra le particelle)
    vec2 p = vLocal * 2.0 - 1.0;
    float d = length(p);
    float disc = 1.0 - smoothstep(0.8, 1.0, d);
    // ombreggiatura da sfera illuminata dalla stella (fasi): la normale è (x, y, z) dello schermo, la luce viene dal centro del sistema
    vec3 n = vec3(p.x, p.y, sqrt(max(0.0, 1.0 - d * d)));
    float shade = 0.3 + 0.95 * max(0.0, dot(n, normalize(vLight)));
    float halo = exp(-d * d * 2.2) * 0.2;
    gl_FragColor = vec4((vCol * shade * disc + vCol * halo * (1.0 - disc)) * vFade, clamp(disc + halo, 0.0, 1.0) * vFade);
    return;
  }
  if (uRole > 2.5) {
    float d2 = dot(vLocal * 2.0 - 1.0, vLocal * 2.0 - 1.0);
    float g = exp(-d2 * 4.0);
    vec3 c = mix(vec3(1.0, 0.16, 0.10), vec3(1.0, 0.55, 0.38), (1.0 - vAux) * 0.5);
    gl_FragColor = vec4(c * g * vFade * 1.5, 0.0);
    return;
  }
  if (uRole > 1.5) {
    float r2 = dot(vLocal * 2.0 - 1.0, vLocal * 2.0 - 1.0);
    // nucleo caldo + alone largo (il disco interno, che qui non si risolve, brilla attorno alla stella); bordo del cartellone spento
    float g = (0.75 * exp(-r2 * 14.0) + 0.45 * exp(-r2 * 3.2)) * (1.0 - smoothstep(0.55, 1.0, sqrt(r2)));
    vec3 c = mix(vec3(1.0, 0.52, 0.2), vec3(1.0, 0.95, 0.85), clamp(g * g * 1.6, 0.0, 1.0));
    gl_FragColor = vec4(c * g * 1.25 * smoothstep(0.0, 0.25, uStar), 0.0);
    return;
  }
  float m = texture2D(uDepth, vUV).g;               // maschera morbida della colonna
  if (uRole < 0.5) {
    vec3 c = texture2D(uPhoto, vUV).rgb;
    // sotto la colonna c'è lo stesso pixel della foto, lontano: quando le cellule si staccano si vede
    // questo «fondo» (non il nero); man mano che si entra nella nube diventa buio
    c *= 1.0 - 0.8 * smoothstep(0.75, 1.0, m) * smoothstep(0.3, 0.95, uBreak);
    // il cielo dietro si vede attraverso la polvere: più scuro
    c *= 1.0 - 0.72 * smoothstep(0.2, 1.0, uBreak);
    // il nucleo che collassa è un oggetto buio nello spazio: lo sfondo si spegne (luce, non dissolvenza tra immagini)
    c *= 1.0 - 0.94 * smoothstep(0.0, 0.8, uMorph);
    gl_FragColor = vec4(c, 1.0);
    return;
  }
  vec3 col = textureLod(uPhoto, vUV, vLod).rgb;
  float edge = smoothstep(0.38, 0.62, m);           // silhouette della colonna
  float d = length(vLocal * 2.0 - 1.0);
  float soft = mix(1.0, smoothstep(1.0, 0.25, d), smoothstep(0.02, 0.3, vB));
  // polvere fredda → gas caldo vicino alla protostella
  vec3 warm = vec3(1.0, 0.56, 0.24);
  col = mix(col, warm * (0.4 + 0.9 * vHeat), clamp(vHeat * 1.2, 0.0, 1.0));
  col *= 1.0 + 1.3 * uMorph;                        // in simulazione i granelli sono più luminosi (restano dello stesso colore)
  // capitolo 2: colore schematico per composizione (roccia dentro la linea del ghiaccio, ghiaccio fuori); il colore Webb resta nella modulazione
  vec3 tint = mix(vec3(0.95, 0.56, 0.28), vec3(0.45, 0.70, 1.0), vComp);
  col = mix(col, tint * (0.32 + 0.75 * dot(col, vec3(0.3, 0.6, 0.1))), vPh2 * mix(0.4, 0.88, vKind));
  float opaque = 1.0 - smoothstep(0.0, 0.55, vB);
  float add = smoothstep(0.05, 0.7, vB) * uAlpha * (1.0 + 1.4 * vHeat) * mix(1.0, mix(0.5, 0.75, vKind), vPh2);
  float k = soft * vFade * edge;
  // premoltiplicato: la copertura segue la morbidezza (gli angoli lasciano vedere ciò che sta dietro, non il nero)
  gl_FragColor = vec4(col * k * (opaque + add), opaque * k);
}
`;
