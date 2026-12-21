/**
 * Il Sistema Solare come DATI (capitolo 2). I pianeti e i tempi non dipendono dal percorso fotografico: un altro percorso
 * (Orione, Granchio) potrà usare la stessa tabella o un'altra. Stato di ogni numero: SOURCES.md, sezione 5.
 *
 *  a, mass       valori standard, NON ancora verificati su una fonte recuperata in questa sessione (marcati N)
 *  knots         crescita (frazione della massa finale) ai tempi dati, anni dall'inizio del collasso:
 *                – Giove: nucleo ~10–20 M⊕ entro ~1–1,5 Myr dalle CAI, poi il gas, prima che il disco sparisca (≤ 5 Myr): Raymond & Morbidelli 2020 (V)
 *                – Marte: formazione sostanzialmente conclusa in 5–10 Myr: Raymond & Morbidelli 2020 (V)
 *                – Terra, Venere: crescita fino a ~100 Myr (impatto che forma la Luna: Jacobson+2014, 95 ± 32 Myr) (V per il termine; la curva fra i nodi è N)
 *                – Mercurio, Saturno, Urano, Nettuno: forma della curva N (nessuna fonte letta)
 *  zone          zona di alimentazione schematica (UA); fuori da tutte restano la fascia degli asteroidi e la fascia di Kuiper
 */
import type { SolarConfig } from '../core/solar';

export const solarConfig: SolarConfig = {
  planets: [
    { id: 'mercury', a: 0.387, mass: 0.0553, knots: [[1e6, 0], [5e6, 0.4], [3e7, 1]], zone: [0.3, 0.5], kind: 'rocky', phi0: 0.6, color: [0.66, 0.6, 0.55] },
    { id: 'venus', a: 0.723, mass: 0.815, knots: [[1e6, 0], [5e6, 0.2], [2e7, 0.65], [9e7, 1]], zone: [0.5, 0.9], kind: 'rocky', phi0: 2.4, color: [0.95, 0.8, 0.52] },
    { id: 'earth', a: 1.0, mass: 1.0, knots: [[1e6, 0], [5e6, 0.15], [2e7, 0.6], [1e8, 1]], zone: [0.9, 1.25], kind: 'rocky', phi0: 4.1, color: [0.4, 0.65, 1.0] },
    { id: 'mars', a: 1.524, mass: 0.107, knots: [[1e6, 0], [3e6, 0.45], [8e6, 1]], zone: [1.25, 1.9], kind: 'rocky', phi0: 5.7, color: [0.9, 0.42, 0.27] },
    { id: 'jupiter', a: 5.204, mass: 317.8, knots: [[6e5, 0], [2e6, 0.05], [3e6, 0.4], [4.5e6, 1]], zone: [3.4, 7.5], kind: 'giant', phi0: 1.3, color: [0.93, 0.78, 0.58] },
    { id: 'saturn', a: 9.583, mass: 95.2, knots: [[1e6, 0], [2.5e6, 0.1], [3.5e6, 0.45], [5e6, 1]], zone: [7.5, 13], kind: 'giant', phi0: 3.6, color: [0.93, 0.85, 0.62] },
    { id: 'uranus', a: 19.19, mass: 14.5, knots: [[1e6, 0], [5e6, 0.7], [1.5e7, 1]], zone: [13, 25], kind: 'ice', phi0: 5.0, color: [0.62, 0.88, 0.92] },
    { id: 'neptune', a: 30.07, mass: 17.1, knots: [[1e6, 0], [6e6, 0.7], [2e7, 1]], zone: [25, 38], kind: 'ice', phi0: 2.0, color: [0.4, 0.55, 1.0] },
  ],
  iceLine: 3,
  rMin: 0.3,
  rMax: 60,
  gas: { from: 2e6, to: 5e6 },
  gasFraction: 0.5,
  redistribution: 2e6,
  display: { rhoMax: 3.6, r0: 0.1 },
  spin: { kappa: 1150, rs: 8, floor: 0.04, tau: 0.3 },
  glow: { from: 96, to: 40, t0: 6e5, t1: 4e7 },
};
