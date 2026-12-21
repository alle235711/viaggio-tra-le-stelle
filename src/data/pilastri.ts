/**
 * Percorso «Pilastri della Creazione», definito come DATI. Altri percorsi (Orione, Granchio, buco nero)
 * si aggiungeranno come altri oggetti di questo tipo, senza toccare il motore.
 */
import type { DiveConfig } from '../core/dive';
import { solarConfig } from './solar';

export interface DotDef {
  id: string;
  /** posizione sull'immagine originale (px), sulla protostella/getto vero */
  x: number;
  y: number;
  /** chiave in i18n.dot */
  captionKey: 'testaPilastro';
  dive: DiveConfig;
  /** file prodotti da tools/make_depth.py */
  depthUrl: string;
  depthMetaUrl: string;
}

export interface PhotoDef {
  /** Descrittore DZI generato da tools/make-tiles.mjs (estensione .xml: alcuni hosting rifiutano .dzi) */
  dziUrl: string;
  width: number;
  height: number;
  /** inquadratura iniziale: il gruppo dei tre pilastri, come nel ritaglio classico */
  home: { x0: number; y0: number; x1: number; y1: number };
  credit: string;
}

export interface PathDef { id: string; photo: PhotoDef; dots: DotDef[] }

const base = import.meta.env.BASE_URL;

export const pilastri: PathDef = {
  id: 'pilastri',
  photo: {
    dziUrl: `${base}tiles/pilastri.xml`,
    width: 8423,
    height: 14589,
    home: { x0: 600, y0: 2300, x1: 8100, y1: 12200 },
    credit: 'NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan (STScI) — ESA/Webb weic2216b, CC BY 4.0',
  },
  dots: [
    {
      id: 'testa-pilastro',
      x: 7300,
      y: 4900,
      captionKey: 'testaPilastro',
      depthUrl: `${base}depth/testa-pilastro.png`,
      depthMetaUrl: `${base}depth/testa-pilastro.json`,
      dive: {
        dot: { x: 7300, y: 4900 },
        s1: 1.2,
        zoomSpeed: 3,
        easeIn: 0.3,
        limitPixelRatio: 1.5,
        d1: 1200,
        relief: { top: 300, back: 650, detail: 0.1 },
        zC: 0,
        zRest: 170,
        surfaceAtDot: 227,
        breakDist: [600, 270],
        lateral: { gain: 0.12, phi: 0.5, ramp: 0.4 },
        solar: {
          to: 12.3,
          years: 100_000_000,
          ramp: 1,
          config: solarConfig,
          // le tappe e le didascalie sono ancorate ai tempi della letteratura (SOURCES.md, sezione 5)
          stages: [
            { from: 650_000, key: 'settle' },
            { from: 1_200_000, key: 'ice' },
            { from: 2_600_000, key: 'giants' },
            { from: 4_000_000, key: 'gasgone' },
            { from: 6_000_000, key: 'rocky' },
            { from: 30_000_000, key: 'star' },
            { from: 80_000_000, key: 'final' },
          ],
          frame: [
            { s: 8.3, half: 4.6 },
            { s: 12.3, half: 4.6 },
          ],
        },
        // la riproduzione si ferma qui e aspetta un tocco; la prima (fine del collasso e del disco) chiude il capitolo 1
        stops: [
          { years: 600_000, key: 'planets' },
          { years: 2_000_000, key: 'ice' },
          { years: 5_000_000, key: 'gasgone' },
          { years: 40_000_000, key: 'star' },
          { years: 100_000_000, key: 'final' },
        ],
        morph: { from: 2.5, to: 3.3 },
        sim: {
          from: 3.3,
          to: 7.3,
          years: 600_000,
          // Nucleo denso a 10 K, 12 000 UA, rotazione lenta (β_rot = 0,003): vedi SOURCES.md, «Modello del collasso»
          core: { T: 10, mu: 2.33, R0: 12_000, betaRot: 0.003, rSink: 10, tauSettle: 5000 },
          coreRadius: 380,
          // semi estensione inquadrata (px del mondo) per tappa: il nucleo intero → l'involucro che cade → il disco (~3 px = 100 UA)
          frame: [
            { s: 3.3, half: 520 },
            { s: 4.1, half: 330 },
            { s: 4.9, half: 110 },
            { s: 5.7, half: 16 },
            { s: 6.5, half: 7 },
            { s: 7.3, half: 5 },
          ],
          stages: [
            { from: 0, key: 'infall' },
            { from: 160_000, key: 'spin' },
            { from: 360_000, key: 'disk' },
          ],
        },
      },
    },
  ],
};
