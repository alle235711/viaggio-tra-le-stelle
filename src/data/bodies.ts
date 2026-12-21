/**
 * I corpi cliccabili a fine percorso (Sole e pianeti) e i filmati collegati, come DATI.
 * I testi (nome, descrizione) stanno in src/i18n; qui solo gli identificatori e i crediti, che vanno riportati
 * con le parole esatte della fonte (ESO: «full credit … wording unaltered»).
 *
 * Due tipi di filmato, e l'interfaccia li distingue sempre:
 *  - 'artist': impressioni/animazioni d'artista (ESO), NON simulazioni scientifiche;
 *  - 'simulation': visualizzazione di una simulazione numerica al computer (NASA, impatto che forma la Luna).
 * File: ricodificati (H.264, 640×360, CRF 30, senza audio) in public/media/; la modifica è dichiarata nel pannello.
 */
const base = import.meta.env.BASE_URL;

export interface MediaDef {
  id: string;
  src: string;
  poster: string;
  seconds: number;
  kind: 'artist' | 'simulation';
  /** chi ha pubblicato l'originale (etichetta del link «Originale (…)») */
  provider: 'ESO' | 'NASA';
  /** credito, con le parole della fonte */
  credit: string;
  /** licenza dichiarata dalla fonte per questo filmato; assente se la fonte non la dichiara sulla pagina */
  licence?: 'CC BY 4.0';
  /** pagina originale */
  page: string;
  /** il filmato contiene testi in inglese */
  textEn?: boolean;
}

const eso = (id: string, seconds: number, credit: string, extra: Partial<MediaDef> = {}): MediaDef => ({
  id, seconds, credit, kind: 'artist', provider: 'ESO', licence: 'CC BY 4.0',
  src: `${base}media/${id}.mp4`, poster: `${base}media/${id}.jpg`, page: `https://www.eso.org/public/videos/${id}/`, ...extra,
});

export const media = {
  eso1337a: eso('eso1337a', 32, 'ESO/M. Kornmesser', { textEn: true }),
  eso1919c: eso('eso1919c', 40, 'ESA/Hubble (M. Kornmesser & L. L. Christensen)'),
  eso1626c: eso('eso1626c', 30, 'ALMA (ESO/NAOJ/NRAO)/L. Cieza/M. Kornmesser'),
  cs0025e: eso('cs0025e', 18, 'ESO/M.Kornmesser'),
  /**
   * NASA, «Moon Formation» (science.nasa.gov/moon/formation/): filmato di sfondo «moon-formation-ames-visualization-for-homepage.mp4»,
   * 13 s. La pagina non riporta un credito né una licenza per questo file (SOURCES.md, sezione 6, stato N).
   */
  moonImpact: {
    id: 'moonImpact', seconds: 13, kind: 'simulation', provider: 'NASA',
    credit: 'NASA (Ames Research Center)',
    src: `${base}media/moon-impact.mp4`, poster: `${base}media/moon-impact.jpg`,
    page: 'https://science.nasa.gov/moon/formation/',
  },
} as const satisfies Record<string, MediaDef>;
export type MediaId = keyof typeof media;

export type BodyId = 'sun' | 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';

/** Filmati per corpo, nell'ordine in cui compaiono nel pannello. */
export const bodyMedia: Record<BodyId, readonly MediaId[]> = {
  sun: ['eso1337a', 'eso1919c'],
  mercury: ['cs0025e'],
  venus: ['cs0025e'],
  earth: ['moonImpact', 'cs0025e'],
  mars: ['cs0025e'],
  jupiter: ['cs0025e'],
  saturn: ['cs0025e'],
  uranus: ['cs0025e'],
  neptune: ['cs0025e'],
};

/** Filmati collegati a una tappa (pulsante accanto a «Avanti»). */
export const stopMedia: Partial<Record<'planets' | 'ice' | 'gasgone' | 'star' | 'final', MediaId>> = {
  ice: 'eso1626c',
};
