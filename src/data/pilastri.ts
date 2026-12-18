/**
 * Percorso «Pilastri della Creazione», definito come DATI. Altri percorsi (Orione, Granchio, buco nero)
 * si aggiungeranno come altri oggetti di questo tipo, senza toccare il motore.
 */
import type { DiveConfig } from '../core/dive';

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
        pull: { from: 2.6, to: 4.6, extra: 820 },
        collapse: { from: 2.5, to: 4.7 },
        collapseYears: 100_000,
      },
    },
  ],
};
