/**
 * I corpi cliccabili a fine percorso (Sole e pianeti) e i filmati collegati, come DATI.
 * I testi (nome, descrizione) stanno in src/i18n; qui solo gli identificatori e i crediti, che vanno riportati
 * con le parole esatte della fonte (ESO: «full credit … wording unaltered»).
 *
 * Quattro tipi di filmato, e l'interfaccia li distingue sempre:
 *  - 'artist': impressioni/animazioni d'artista (ESO), NON simulazioni scientifiche;
 *  - 'simulation': visualizzazione di una simulazione numerica al computer (NASA, impatto che forma la Luna);
 *  - 'data': animazione costruita con immagini e misure vere di una sonda o di un telescopio (non una ripresa continua);
 *  - 'observation': fotogrammi veri ripresi da un telescopio o da una sonda.
 * File: ricodificati (H.264, larghezza 640 px, CRF 30–31, senza audio) in public/media/; la modifica è dichiarata nel pannello.
 *
 * Ogni corpo ha anche una FOTOGRAFIA (`photos`), mostrata a tutto schermo quando ci si avvicina: James Webb per
 * Marte…Nettuno; per Mercurio, Venere e Terra Webb non può osservare (non può puntare vicino al Sole), e per il Sole
 * serve un'altra missione. L'interfaccia dice sempre quale strumento ha ripreso l'immagine e quando.
 */
const base = import.meta.env.BASE_URL;

export interface MediaDef {
  id: string;
  src: string;
  poster: string;
  seconds: number;
  kind: 'artist' | 'simulation' | 'data' | 'observation';
  /** chi ha pubblicato l'originale (etichetta del link «Originale (…)») */
  provider: 'ESO' | 'NASA' | 'ESA/Webb';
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

/** Filmati NASA (SVS e altre pagine di science.nasa.gov): nessuna licenza dichiarata sulla pagina → `licence` assente (stato N). */
const nasa = (id: string, file: string, seconds: number, kind: MediaDef['kind'], credit: string, page: string, extra: Partial<MediaDef> = {}): MediaDef => ({
  id, seconds, credit, kind, provider: 'NASA', src: `${base}media/${file}.mp4`, poster: `${base}media/${file}.jpg`, page, ...extra,
});
/** Filmati ESA/Webb (esawebb.org/videos/…): licenza CC BY 4.0 (esawebb.org/copyright/), credito con le parole della pagina. */
const webb = (id: string, file: string, seconds: number, kind: MediaDef['kind'], credit: string, vid: string, extra: Partial<MediaDef> = {}): MediaDef => ({
  id, seconds, credit, kind, provider: 'ESA/Webb', licence: 'CC BY 4.0',
  src: `${base}media/${file}.mp4`, poster: `${base}media/${file}.jpg`, page: `https://esawebb.org/videos/${vid}/`, ...extra,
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
  // ---- un filmato per pianeta (SVS = NASA Scientific Visualization Studio; pagine e crediti in SOURCES.md, sezione 7)
  mercuryGlobe: nasa('mercuryGlobe', 'mercury-globe', 20, 'data', 'Animator: Dan Gallagher (KBR Wyle Services, LLC); Technical support: Aaron E. Lepsch (ADNET Systems, Inc.). Data provided by: NASA, the Johns Hopkins University Applied Physics Laboratory, Arizona State University, and the Carnegie Institution of Washington', 'https://science.nasa.gov/svs/global-view-of-mercury-animation-2/'),
  venusWispr: nasa('venusWispr', 'venus-wispr', 4, 'observation', 'Producer: Joy Ng (KBR Wyle Services, LLC); Writer: Mara Johnson-Groh (Wyle Information Systems); Animator: Steve Gribben (Johns Hopkins University/APL); Technical support: Aaron E. Lepsch (ADNET Systems, Inc.)', 'https://science.nasa.gov/svs/nasas-new-views-of-venus-surface-from-space-2/'),
  marsValles: nasa('marsValles', 'mars-valles', 40, 'data', 'Animator: Tom Bridgman, Stuart A. Snodgrass, Randall Jones (Global Science and Technology, Inc.); Scientist: David Smith (NASA/GSFC)', 'https://science.nasa.gov/svs/valles-marineris-flyover-short-version/'),
  jupiterGrs: nasa('jupiterGrs', 'jupiter-grs', 30, 'data', 'Producer: David Ladd (USRA); Visualizer: Trent L. Schindler (USRA); Video editor: David Ladd (USRA); Scientist: Amy A. Simon (NASA/GSFC)', 'https://science.nasa.gov/svs/jupiters-great-red-spot-shrinks-and-grows/'),
  saturnWebb: webb('saturnWebb', 'saturn-webb', 30, 'observation', 'NASA, ESA, CSA, STScI, A. Simon (NASA-GSFC), M. Wong (University of California) J. DePasquale (STScI), N. Bartmann (ESA/Webb)', 'weic2606a', { textEn: true }),
  uranusRotation: webb('uranusRotation', 'uranus-rotation', 20, 'data', 'ESA/Webb, NASA, CSA, STScI, P. Tiranti, H. Melin, M. Zamani (ESA/Webb)', 'weic2602c'),
  neptuneWebb: webb('neptuneWebb', 'neptune-webb', 30, 'observation', 'NASA, ESA, CSA, and STScI, N. Bartmann', 'weic2214b'),
} as const satisfies Record<string, MediaDef>;
export type MediaId = keyof typeof media;

export type BodyId = 'sun' | 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';

/**
 * Fotografia di ciascun corpo. Webb non può puntare vicino al Sole, quindi non osserva Mercurio, Venere e la Terra
 * (NASA: «Webb cannot point toward the Sun … Mercury, Venus, Earth, or Earth's moon»): per quei tre e per il Sole
 * si usa un'altra missione, e l'interfaccia lo dice. Le immagini sono WebP ridimensionati (SOURCES.md, sezione 7).
 */
export interface PhotoDef {
  id: BodyId;
  src: string;
  width: number;
  height: number;
  /** 'webb': James Webb (infrarosso, colori falsi); 'other': altra missione/strumento */
  kind: 'webb' | 'other';
  /** credito, con le parole della fonte */
  credit: string;
  /** licenza dichiarata dalla fonte sulla pagina; assente se non dichiarata */
  licence?: 'CC BY 4.0';
  /** pagina originale */
  page: string;
  /** l'immagine contiene testi in inglese */
  textEn?: boolean;
  /** ritagliata da noi (oltre al ridimensionamento) */
  cropped?: boolean;
}

const ph = (id: BodyId, width: number, height: number, kind: PhotoDef['kind'], credit: string, page: string, extra: Partial<PhotoDef> = {}): PhotoDef =>
  ({ id, width, height, kind, credit, page, src: `${base}photos/${id}.webp`, ...extra });

export const photos: Record<BodyId, PhotoDef> = {
  sun: ph('sun', 1200, 1200, 'other', 'NASA/GSFC/Solar Dynamics Observatory', 'https://science.nasa.gov/photojournal/image-of-sun-from-nasas-solar-dynamics-observatory/'),
  mercury: ph('mercury', 1024, 1024, 'other', 'NASA · missione MESSENGER (mosaico PIA13840)', 'https://science.nasa.gov/svs/high-resolution-view-of-mercury-from-messenger-flyby-1/'),
  venus: ph('venus', 1024, 802, 'other', 'NASA/JPL-Caltech', 'https://science.nasa.gov/photojournal/venus-from-mariner-10/'),
  earth: ph('earth', 1440, 960, 'other', 'NASA (equipaggio di Artemis II)', 'https://science.nasa.gov/earth/earth-observatory/a-moonlit-earth-as-seen-from-artemis-ii/'),
  mars: ph('mars', 485, 805, 'webb', 'NASA, ESA, CSA, STScI, Mars JWST/GTO team', 'https://science.nasa.gov/blogs/webb/2022/09/19/mars-is-mighty-in-first-webb-observations-of-red-planet/', { textEn: true, cropped: true }),
  jupiter: ph('jupiter', 1200, 1208, 'webb', 'NASA, ESA, CSA, STScI, R. Hueso (UPV), I. de Pater (UC Berkeley), T. Fouchet (Observatory of Paris), L. Fletcher (University of Leicester), M.H. Wong (UC Berkeley), J. DePasquale (STScI)', 'https://science.nasa.gov/mission/webb/science-overview/science-explainers/exploring-our-solar-system-with-webb/'),
  saturn: ph('saturn', 1312, 1100, 'webb', 'NASA, ESA, CSA, STScI, A. Simon (NASA-GSFC), M. Wong (University of California); Image Processing: J. DePasquale (STScI)', 'https://esawebb.org/images/weic2606c/', { licence: 'CC BY 4.0', cropped: true }),
  uranus: ph('uranus', 1400, 1300, 'webb', 'ESA/Webb, NASA, CSA, STScI, P. Tiranti, H. Melin, M. Zamani (ESA/Webb)', 'https://esawebb.org/images/weic2602a/', { licence: 'CC BY 4.0' }),
  neptune: ph('neptune', 1200, 800, 'webb', 'NASA, ESA, CSA, and STScI', 'https://esawebb.org/images/weic2214c/', { licence: 'CC BY 4.0' }),
};

/** Filmati per corpo, nell'ordine in cui compaiono nel pannello. */
export const bodyMedia: Record<BodyId, readonly MediaId[]> = {
  sun: ['eso1337a', 'eso1919c'],
  mercury: ['mercuryGlobe'],
  venus: ['venusWispr'],
  earth: ['moonImpact', 'cs0025e'],
  mars: ['marsValles'],
  jupiter: ['jupiterGrs'],
  saturn: ['saturnWebb'],
  uranus: ['uranusRotation'],
  neptune: ['neptuneWebb'],
};

/** Filmati collegati a una tappa (pulsante accanto a «Avanti»). */
export const stopMedia: Partial<Record<'planets' | 'ice' | 'gasgone' | 'star' | 'final', MediaId>> = {
  ice: 'eso1626c',
};
