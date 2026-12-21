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
    collapse: 'Tutto attira tutto: è la stessa forza che vi tiene seduti sulla sabbia.',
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
    shape: 'La forma 3D, il volume e la simulazione sono ricostruzioni illustrative: la foto non contiene informazione di profondità.',
  },
} as const;
export type Strings = typeof it;
