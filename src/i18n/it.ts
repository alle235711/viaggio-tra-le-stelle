/** Tutti i testi visibili, in italiano. Per l'inglese: stessa forma in `en.ts` e selezione in `index.ts`. */
export const it = {
  appTitle: 'Viaggio tra le stelle',
  labels: {
    photo: 'Foto reale · James Webb',
    reconstruction: 'Ricostruzione illustrativa',
    simulation: 'Simulazione illustrativa, non in scala',
    schematic: 'Modello schematico · distanze compresse',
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
    // capitolo 2 (modello schematico): una frase per tappa fisica (src/data/pilastri.ts, solar.stages)
    settle: 'Ora le distanze sono compresse, per farci stare tutto. Nel disco la polvere si urta e si incolla, come la neve quando fai una palla.',
    ice: 'Oltre circa 3 volte la distanza Terra–Sole l’acqua è ghiaccio: più materia solida, e nuclei che crescono in fretta. Più dentro c’è solo roccia.',
    giants: 'Giove e Saturno crescono dentro il gas del disco, ma il gas dura pochi milioni di anni: devono far presto.',
    gasgone: 'Il gas del disco è sparito. Giove e Saturno ormai sono formati; i pianeti rocciosi continuano a crescere.',
    rocky: 'I pianeti rocciosi crescono a colpi di scontri tra corpi sempre più grandi. Marte finisce in pochi milioni di anni; Terra e Venere ci mettono molto di più.',
    star: 'Dopo circa 40 milioni di anni il Sole smette di contrarsi e comincia a fondere idrogeno: da qui brillerà stabile per miliardi di anni.',
    final: 'Intorno a 100 milioni di anni, con molta incertezza: l’ultimo grande impatto della Terra è quello che forma la Luna. Tocca il Sole o un pianeta.',
  },
  // tappe a tocco: la riproduzione si ferma e aspetta (src/data/pilastri.ts, stops)
  stops: {
    planets: { cta: 'Avanti: nascono i pianeti' },
    ice: { cta: 'Avanti: i pianeti giganti', media: 'Guarda un disco vero' },
    gasgone: { cta: 'Avanti: i pianeti rocciosi' },
    star: { cta: 'Avanti: il sistema finito' },
    final: { hint: 'Tocca il Sole o un pianeta' },
  },
  iceLine: 'linea del ghiaccio, circa 3 UA',
  dot: {
    // il rosso è il getto di una stella appena nata, non la stella: la stella è nascosta dentro la polvere
    testaPilastro: 'Qui dentro sta nascendo una stella: il rosso è il suo getto',
  },
  ui: {
    play: 'Avvia',
    pause: 'Pausa',
    replay: 'Rivedi',
    back: 'Torna alla foto',
    scrub: 'Posizione nel viaggio',
    elapsed: 'Tempo trascorso',
    start: 'Prima del collasso',
    info: 'Informazioni e crediti',
    close: 'Chiudi',
    toSystem: 'Torna al sistema',
    video: 'Filmato',
    artist: 'Illustrazione d’artista, non una simulazione scientifica',
    simulation: 'Visualizzazione di una simulazione al computer, non una ripresa',
    textEn: 'I testi nel filmato sono in inglese',
    source: 'Originale',
    recoded: 'Filmato ricodificato da noi: compresso, senza audio.',
    credit: 'Crediti',
  },
  credits: {
    title: 'Crediti',
    photo: 'Foto: NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan (STScI). Immagine ESA/Webb weic2216b, licenza CC BY 4.0.',
    shape: 'La forma 3D, il volume e la transizione sono ricostruzioni illustrative: la foto non contiene informazione di profondità.',
    solar: 'Il capitolo dei pianeti è un modello schematico, non una simulazione: i tempi seguono la letteratura scientifica, le orbite finali sono quelle vere, le distanze sono in scala logaritmica e il percorso dei granelli verso i pianeti è disegnato. Pianeti e tempi sono elencati in SOURCES.md con lo stato di verifica di ciascun numero. I filmati sono illustrazioni d’artista dell’ESO (CC BY 4.0).',
    sim: 'La simulazione segue un modello fisico semplificato (collasso di un nucleo in rotazione, orbite kepleriane di caduta, disco). I tempi sono quelli del modello; le distanze sono compresse; i getti sono schematici. Equazioni, parametri e limiti sono in SOURCES.md.',
  },
  // pannello dei corpi cliccabili (Sole e pianeti); i nomi in alto, i testi sotto
  bodies: {
    sun: {
      name: 'Il Sole',
      text: 'Nasce al centro del disco: si contrae e, dopo circa 40 milioni di anni, comincia a fondere idrogeno. Da allora brilla stabile per miliardi di anni; molto più avanti si gonfierà in una gigante rossa.',
    },
    mercury: { name: 'Mercurio', text: 'Il più vicino al Sole e il più piccolo: un pianeta roccioso, nato da scontri tra corpi solidi vicinissimi alla stella.' },
    venus: { name: 'Venere', text: 'Quasi un gemello della Terra per dimensioni. Come Terra e Marte nasce dentro la linea del ghiaccio, da corpi rocciosi che si scontrano nel corso di decine di milioni di anni.' },
    earth: { name: 'La Terra', text: 'Cresce per scontri tra corpi rocciosi sempre più grandi, per decine di milioni di anni. L’ultimo grande impatto, intorno a 100 milioni di anni (con molta incertezza), è quello che forma la Luna.' },
    mars: { name: 'Marte', text: 'Finisce di formarsi in circa 5–10 milioni di anni: molto prima della Terra.' },
    jupiter: { name: 'Giove', text: 'Il primo a crescere: un nucleo solido di 10–20 masse terrestri in circa un milione di anni, poi il gas del disco. Doveva far presto: il gas dura pochi milioni di anni.' },
    saturn: { name: 'Saturno', text: 'Come Giove è un gigante gassoso: ha dovuto catturare il suo gas prima che il disco si svuotasse.' },
    uranus: { name: 'Urano', text: 'Un «gigante di ghiaccio»: ricco di acqua, ammoniaca e metano, con un involucro di gas più piccolo di quello di Giove.' },
    neptune: { name: 'Nettuno', text: 'Il più lontano dei pianeti. Come Urano, è un gigante di ghiaccio.' },
  },
  media: {
    eso1337a: { title: 'La vita di una stella come il Sole', text: 'Dalla nascita alla fine: l’animazione mostra l’età in miliardi di anni.' },
    eso1919c: { title: 'Il Sole diventa una gigante rossa', text: 'Fra qualche miliardo di anni il Sole si gonfierà. Un’animazione d’artista.' },
    eso1626c: { title: 'Un disco vero con la linea della neve', text: 'Il disco attorno a V883 Orionis, una stella giovane in cui ALMA ha osservato la linea della neve dell’acqua: oltre quel confine l’acqua è ghiaccio.' },
    moonImpact: { title: 'Un impatto gigante, al computer', text: 'Un corpo grande come Marte che colpisce la giovane Terra: i frammenti lanciati in orbita possono dare origine alla Luna. È una delle ipotesi; nel filmato viene cerchiato un grumo di materiale in orbita.' },
    cs0025e: { title: 'Come nasce un pianeta', text: 'Un’impressione d’artista di un pianeta che si forma nel disco di una stella giovane.' },
  },
} as const;
export type Strings = typeof it;
