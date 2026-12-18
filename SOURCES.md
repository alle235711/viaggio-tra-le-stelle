# Fonti, crediti e onestà scientifica

Questo documento dice da dove viene ogni cosa che si vede e che cosa è **reale** e che cosa è **ricostruito**.
Se una cifra non è stata verificata su una fonte, qui è scritto.

## 1. Immagine

| | |
|---|---|
| Immagine | *Webb Takes a Stunning, Star-Filled Portrait of the Pillars of Creation (Full View)*, ESA/Webb **weic2216b** |
| Credito (obbligatorio, riportato nel pannello «i») | NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan (STScI) |
| Licenza | Creative Commons Attribution 4.0 (CC BY 4.0): ammessi uso e modifica, **a condizione di citare l'autore** |
| Pagina | <https://esawebb.org/images/weic2216b/> |
| Originale usato | `https://esawebb.org/media/archives/images/original/weic2216b.tif`, 8423 × 14589 px |
| SHA-256 dell'originale | `3a0b5a62fa7f27d292d7e87c483a9faea0e7aa70829e6de28b61229a12b509d8` (confrontato con quello pubblicato da ESA) |
| Oggetto | Nebulosa Aquila (M16), a circa 6500 anni luce (indicato nella pagina ESA) |
| Strumenti | NIRCam + MIRI (composito) |

**Modifiche fatte da noi** (`tools/make-tiles.mjs`): ricampionamento in piramide di tasselli DZI (livelli di
dimezzamento, tasselli 512 px, sovrapposizione 1 px) compressi in WebP qualità 74. I colori sono quelli del file
originale a meno della compressione con perdita. Nessun ritocco, nessuna aggiunta di stelle.

## 2. Che cosa è reale e che cosa no

La regola dell'interfaccia: **l'etichetta in alto cambia nello stesso istante in cui la foto prende volume**
(parametro di percorso `s = s1`, vedi `labelAt` in `src/core/dive.ts`, con test in `src/core/dive.test.ts`).

| Fase | Etichetta | Che cos'è |
|---|---|---|
| Foto intera e volo di avvicinamento | **Foto reale · James Webb** | I pixel di Webb, mostrati da OpenSeadragon. Lo zoom si ferma al limite di risoluzione (≈ 1,5 pixel del dispositivo per pixel dell'originale): oltre non c'è altro da vedere. |
| La foto «prende volume», attraversamento della nube | **Ricostruzione illustrativa** | Gli stessi pixel, ma disposti in uno spazio 3D **inventato**. |
| Collasso e fasi seguenti | **Simulazione illustrativa, non in scala** | Le stesse particelle, mosse da una regola analitica semplice. |

**La forma 3D non è un dato.** Una fotografia non contiene la profondità. Il rilievo è costruito così
(`tools/make_depth.py`, risultato in `public/depth/`):

1. maschera della colonna: soglia sul colore (la polvere è meno blu del cielo di fondo), pulizia morfologica,
   ritocchi a mano opzionali in `tools/masks/<id>.edits.json`; la maschera è versionata (`tools/masks/`);
2. trasformata delle distanze dal bordo della maschera → «gonfiaggio»: spessa al centro, sottile ai bordi
   (profilo `√(1−(1−min(D/R,1))²)`, R = 330 px dell'originale);
3. un piccolo dettaglio dalla luminosità (±10 % dello spessore) per non avere un cilindro liscio;
4. le stelle di fondo stanno su un piano lontano.

Spessore e distanza sono scelte di regia (`relief` e `zRest` in `src/data/pilastri.ts`): non sono misure.
I colori delle particelle sono quelli dei pixel Webb; che una particella stia «dentro» la colonna a una certa
profondità non è un'informazione astronomica.

**Il rosso è il getto, non la stella.** Il comunicato ESA/Webb (<https://esawebb.org/news/weic2216/>) dice che
le linee ondulate «che sembrano lava» sono espulsioni di stelle ancora in formazione dentro gas e polvere, che
i giovani astri sparano getti che urtano le nubi, e che il bagliore cremisi viene dall'idrogeno molecolare
energizzato da getti e urti. Le stelle nascoste sono dentro la polvere. Da qui la didascalia
«Qui dentro sta nascendo una stella: il rosso è il suo getto».

**Il puntino non è una misura.** La posizione `(7300, 4900)` (pixel dell'originale) è stata scelta a mano sulla
zona rossa della testa della colonna destra: indica un'area in cui ESA descrive getti, non la posizione esatta
di una protostella.

## 3. Tempi delle fasi

Principio: **l'ordine conta più della scala**. Il contatore del tempo e le didascalie non devono mai suggerire
«prima si accende la stella, poi nascono i pianeti»: i giganti gassosi devono formarsi mentre c'è ancora gas nel
disco, cioè entro pochi milioni di anni, molto prima che la stella sia sulla sequenza principale.

Stato di verifica: **V** = letto sull'abstract o sul testo della fonte durante lo sviluppo; **N** = non verificato.

| Fase | Valore | Stato | Fonte |
|---|---|---|---|
| Nucleo denso che collassa: protostella di Classe 0 | **0,10–0,16 milioni di anni** | V | Evans et al. 2009, *Spitzer c2d Legacy Results…*, ApJS 181, 321 — [arXiv:0811.1059](https://arxiv.org/abs/0811.1059) |
| Protostella di Classe I (disco + inviluppo) | 0,44–0,54 milioni di anni | V | stessa fonte |
| Disco: frazione di stelle con disco, decadimento esponenziale | tempo caratteristico ≈ 2,5 Myr (dimezzamento 1,7 Myr) | V | Mamajek 2009, *Initial Conditions of Planet Formation: Lifetimes of Primordial Disks* — [arXiv:0906.5011](https://arxiv.org/abs/0906.5011) |
| Disco: la metà delle stelle lo perde in meno di ≈ 3 Myr; vita complessiva ≈ 6 Myr | | V | Haisch, Lada & Lada 2001, ApJ 553, L153 — [arXiv:astro-ph/0104347](https://arxiv.org/abs/astro-ph/0104347) |
| Disco di gas del Sistema Solare: durata ≈ 5 Myr (limite superiore, almeno in alcune regioni); dischi di altre stelle si dissipano in «pochi Myr» | ≈ 5 Myr | V | Raymond & Morbidelli 2020, *Planet formation: key mechanisms and global models* — [arXiv:2002.05756](https://arxiv.org/abs/2002.05756) |
| I giganti gassosi devono accrescere il gas **mentre il disco c'è**: nei loro modelli i pianeti che non ne accumulano abbastanza prima della dispersione restano giganti di ghiaccio | durante la vita del gas (pochi Myr) | V | Raymond & Morbidelli 2020 (stesso testo, esempio di modello globale). Che il gas sia la condizione è la ragione fisica; la scala di tempo è quella del disco, sopra |
| Marte: formazione sostanzialmente conclusa | 5–10 Myr | V | Raymond & Morbidelli 2020 (misure Hf/W di meteoriti marziani) |
| Terra: ultimo grande impatto (Luna) e fine dell'accrescimento | ≈ 95 ± 32 Myr dopo i primi solidi; in letteratura da ≈ 30 a ≈ 100 Myr (dibattito aperto) | V | Jacobson et al. 2014, Nature 508, 84 — [arXiv:1504.01421](https://arxiv.org/abs/1504.01421); Raymond & Morbidelli 2020 (Hf/W ≈ 100 Myr, con incertezze) |
| Stella di tipo solare che arriva sulla sequenza principale (combustione stabile dell'idrogeno) | ≈ 40 Myr | V | Bouvier, Matt, Mohanty et al. 2014, *Angular momentum evolution of young low-mass stars…*, Protostars & Planets VI — [arXiv:1309.7851](https://arxiv.org/abs/1309.7851) («zero-age main sequence (at ∼40 Myr)») |

Come l'ordine si legge sul contatore: collasso (~10⁵ anni) → disco con gas (milioni di anni) → giganti gassosi
(entro la vita del gas, pochi Myr) → disco che si disperde → stella sulla sequenza principale (decine di Myr)
→ pianeti rocciosi interni che finiscono di crescere (decine fino a ~100 Myr).

**Nel prototipo attuale** il contatore compare solo nella fase di collasso e vale `collapseYears · τ` con
`collapseYears = 100 000` (`src/data/pilastri.ts`): è una scala illustrativa monotona del parametro, ancorata
all'ordine di grandezza della Classe 0 (10⁵ anni). Non è un modello dinamico.

## 4. Da fare

- Le didascalie delle fasi successive (disco, linea del ghiaccio, nascita dei pianeti) vanno scritte e rilette
  contro questa tabella; la linea del ghiaccio e la composizione roccia/ghiaccio **non sono ancora state
  verificate su una fonte** (N) e non compaiono nel prototipo.
- Aggiungere qui ogni immagine nuova (Orione, Granchio, ecc.) con credito e licenza prima di pubblicarla.
