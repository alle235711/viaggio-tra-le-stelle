/** Tutti i testi visibili, in italiano. Per l'inglese: stessa forma in `en.ts` e selezione in `index.ts`. */
export const it = {
  appTitle: 'Viaggio tra le stelle',
  labels: {
    photo: 'Foto reale · James Webb',
    reconstruction: 'Ricostruzione illustrativa',
    simulation: 'Simulazione illustrativa, non in scala',
  },
  captions: {
    photo: 'Le tre colonne di gas e polvere della Nebulosa Aquila. Tocca un puntino luminoso.',
    volume: 'Dalla foto non si ricava la profondità: la forma 3D è disegnata a mano, per farti entrare.',
    crossing: 'Stai entrando nella nube: ogni granello conserva il colore del pixel che il telescopio ha visto.',
    morph: 'Ora vedi la nube da fuori, come una sfera di gas freddo: è una ricostruzione. Da qui le particelle obbediscono alla fisica.',
    // una frase per tappa fisica della simulazione (src/data/pilastri.ts, sim.stages)
    infall: 'Tutto attira tutto: è la stessa forza che vi tiene seduti sulla sabbia. Il gas cade verso il centro, partendo da dentro.',
    spin: 'Cadendo, il gas gira sempre più veloce, come una pattinatrice che chiude le braccia: attorno al centro nasce un disco.',
    disk: 'Attorno alla stella che nasce resta un disco: da lì verranno i pianeti. Il rosso è il getto, disegnato in modo schematico.',
  },
  dot: {
    // il rosso è il getto di una stella appena nata, non la stella: la stella è nascosta dentro la polvere
    testaPilastro: 'Qui dentro sta nascendo una stella: il rosso è il suo getto',
  },
  ui: {
    play: 'Avvia',
    pause: 'Pausa',
    back: 'Torna alla foto',
    scrub: 'Posizione nel viaggio',
    elapsed: 'Tempo trascorso',
    start: 'Prima del collasso',
    info: 'Informazioni e crediti',
    close: 'Chiudi',
  },
  credits: {
    title: 'Crediti',
    photo: 'Foto: NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan (STScI). Immagine ESA/Webb weic2216b, licenza CC BY 4.0.',
    shape: 'La forma 3D, il volume e la transizione sono ricostruzioni illustrative: la foto non contiene informazione di profondità.',
    sim: 'La simulazione segue un modello fisico semplificato (collasso di un nucleo in rotazione, orbite kepleriane di caduta, disco). I tempi sono quelli del modello; le distanze sono compresse; i getti sono schematici. Equazioni, parametri e limiti sono in SOURCES.md.',
  },
} as const;
export type Strings = typeof it;
