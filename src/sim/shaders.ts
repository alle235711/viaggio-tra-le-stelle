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
 *  τ > 0   le stesse particelle collassano: stringono verso la protostella, si appiattiscono, ruotano
 *          sempre più veloci e si scaldano. Posizione = funzione analitica di (particella, b, τ).
 *
 * Unità: pixel dell'immagine originale. La quota segue src/core/relief.ts.
 */
export const vertexShader = /* glsl */ `
precision highp float;
precision highp sampler2D;

attribute vec2 aQ;       // centro della cellula, px del ritaglio (y verso il basso)
attribute float aSize;   // lato della cellula, px
attribute vec4 aRnd;     // quattro numeri casuali stabili per particella

uniform sampler2D uDepth;
uniform float uRole;     // 0 fondale, 1 colonna, 2 bagliore della protostella
uniform vec2 uW0;        // mondo = (uW0.x + q.x, uW0.y - q.y)
uniform float uCrop;     // lato del ritaglio, px
uniform vec3 uO;         // camera del passaggio (mondo)
uniform vec3 uRelief;    // cima, sfondo, dettaglio
uniform float uBreak;    // rottura 0..1
uniform float uTau;      // evoluzione 0..1
uniform vec3 uC;         // protostella (mondo)
uniform float uCore;     // raggio del nucleo che collassa, px
uniform vec3 uAxis;      // asse di rotazione
uniform float uBig;      // fattore di ingrandimento delle particelle

varying vec2 vLocal;
varying vec2 vUV;
varying float vB;
varying float vFade;
varying float vHeat;
varying float vLod;

float colZ(vec3 d) { return uRelief.x * (d.r + uRelief.z * (d.b - 0.5)); }
vec3 depthAt(vec2 q) { return texture2D(uDepth, q / uCrop).rgb; }
vec3 rayProject(vec2 q, float h) {
  vec2 w = vec2(uW0.x + q.x, uW0.y - q.y);
  float t = (uO.z - h) / uO.z;
  return vec3(uO.xy + (w - uO.xy) * t, h);
}

vec3 collapsePos(vec3 P, out float heat, out float sgOut) {
  heat = 0.0; sgOut = 0.0;
  if (uTau <= 0.0) return P;
  vec3 q = P - uC;
  float r = length(q);
  float rho = r / uCore;
  float core = 1.0 - smoothstep(0.55, 1.0, rho);
  // dentro-fuori: i gusci interni partono prima
  float sig = smoothstep(0.0, 1.0, uTau * 1.6 - rho * 1.1);
  float sg = sig * core;
  float qa = dot(q, uAxis);
  vec3 qp = q - qa * uAxis;
  float rc = length(qp);
  float fa = 1.0 - 0.9 * sg;           // lungo l'asse si schiaccia
  float fp = 1.0 - 0.55 * sg;          // di lato si stringe meno: nasce il disco
  float omega = 4.0 * uTau * (0.3 + 1.2 * sg / (0.3 + rc * fp / uCore)); // più stretto, più veloce
  float cs = cos(omega), sn = sin(omega);
  vec3 qpr = qp * cs + cross(uAxis, qp) * sn;
  vec3 q2 = uAxis * (qa * fa) + qpr * fp;
  q2 *= 1.0 - 0.2 * uTau * (1.0 - core);             // l'inviluppo cade più lentamente
  heat = sg * (1.0 - smoothstep(0.0, 0.7, length(q2) / uCore));
  sgOut = sg;
  return uC + q2;
}

void main() {
  vec2 qc = aQ + position.xy * aSize;
  vLocal = position.xy + 0.5;
  vUV = qc / uCrop;

  if (uRole > 1.5) {
    // bagliore della protostella: un cartellone additivo che cresce con τ
    vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float sz = mix(40.0, 300.0, smoothstep(0.0, 1.0, uTau));
    vB = 0.0; vFade = 1.0; vHeat = 0.0; vLod = 0.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(uC + (r * position.x + u * position.y) * sz, 1.0);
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
  float heat, sg;
  Pc = collapsePos(Pc, heat, sg);

  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  // le cellule crescono subito un poco (coprono le fessure), poi diventano particelle morbide
  float grow = mix(1.0, 1.6, smoothstep(0.0, 0.2, bs));
  float big = mix(grow, uBig * (0.45 + 1.1 * aRnd.w * aRnd.w + 0.25), smoothstep(0.2, 1.0, bs));
  float sizeW = aSize * tC * big * (1.0 - 0.45 * sg);
  vec3 ob = (right * position.x + up * position.y) * sizeW;
  vec3 P = Pc + mix((Pk - S) * grow, ob, smoothstep(0.1, 0.8, bs));

  vec4 mv = viewMatrix * vec4(P, 1.0);
  vFade = mix(1.0, smoothstep(30.0, 150.0, -mv.z), bs); // attorno alla camera resta una bolla vuota: le particelle vicine svaniscono
  vB = bs;
  vHeat = heat;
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
uniform float uTau;

varying vec2 vLocal;
varying vec2 vUV;
varying float vB;
varying float vFade;
varying float vHeat;
varying float vLod;

void main() {
  if (uRole > 1.5) {
    float r2 = dot(vLocal * 2.0 - 1.0, vLocal * 2.0 - 1.0);
    float g = exp(-r2 * 7.0);
    vec3 c = mix(vec3(1.0, 0.5, 0.18), vec3(1.0, 0.93, 0.8), g * g);
    gl_FragColor = vec4(c * g * 1.1 * smoothstep(0.03, 0.55, uTau), 0.0);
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
  float opaque = 1.0 - smoothstep(0.0, 0.55, vB);
  float add = smoothstep(0.05, 0.7, vB) * uAlpha * (1.0 + 1.4 * vHeat);
  float k = soft * vFade * edge;
  // premoltiplicato: la copertura segue la morbidezza (gli angoli lasciano vedere ciò che sta dietro, non il nero)
  gl_FragColor = vec4(col * k * (opaque + add), opaque * k);
}
`;
