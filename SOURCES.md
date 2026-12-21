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
| Transizione: la nube diventa una sfera | **Ricostruzione illustrativa** | Le stesse particelle (stesso colore Webb) si dispongono nella sfera del nucleo che sta per collassare. La disposizione è inventata. |
| Da t = 0 della simulazione | **Simulazione illustrativa, non in scala** | Le stesse particelle, mosse da un modello fisico semplificato (sezione 4). L'etichetta passa a «simulazione» solo quando le particelle obbediscono a equazioni del moto. |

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

**Nella simulazione attuale** il contatore parte da 0 al passaggio alla simulazione e cresce linearmente
con il parametro `s` fino a 600 000 anni (`sim.years` in `src/data/pilastri.ts`): copre tutto il collasso del
modello (≈ 541 000 anni) e un poco di disco assestato. Il tempo del contatore è il tempo fisico del modello
della sezione 4, non una scala inventata. Le fasi successive (disco con linea del ghiaccio, pianeti, stella
sulla sequenza principale) non ci sono ancora.

## 4. Modello del collasso (simulazione, modulo 1)

Implementazione: `src/core/infall.ts` (riferimento in float64, con test in `src/core/infall.test.ts`) e
`src/sim/simGlsl.ts` (la stessa matematica nello shader, in float32, confrontata con la prima da
`e2e/simgpu.test.ts`). Ogni posizione è una **funzione esplicita del tempo fisico**: nessuno snapshot, nessuno stato.

**Equazioni.** Unità: UA, anni, M☉; G = 4π² UA³ M☉⁻¹ anno⁻².

1. *Nucleo.* Sfera isoterma singolare, ρ = c_s² / (2πG r²), T = 10 K, μ = 2,33 (c_s = 0,19 km/s), raggio
   R0 = 12 000 UA, massa M(<r) = 2c_s² r / G (M0 ≈ 0,96 M☉). Con particelle di massa uguale i raggi iniziali sono
   uniformi in r. Rotazione rigida Ω0 con β_rot = 0,003, Ω0² = 3β_rot G M0 / R0³.
2. *Collasso da dentro a fuori* (Shu 1977): il guscio di raggio r0 viene rilasciato al tempo t_rel = r0 / c_s
   (onda di espansione r = c_s t) e cade in caduta libera.
3. *Orbita di caduta* (approssimazione balistica di Ulrich 1976 / Cassen & Moosman 1981): ogni guscio cade sulla
   massa che ha dentro, M_i = 2c_s² r0 / G, **conservata**, con la sua velocità tangenziale Ω0 r0 sinθ0. È un'orbita
   kepleriana con apoastro r0, semilato retto p = r0 · Ω0² r0² sin²θ0 / (2c_s²) ed eccentricità e = 1 − p/r0; si risolve
   in forma chiusa con l'equazione di Keplero, E − e sinE = π + n (t − t_rel). Il tempo di caduta libera vale
   (π/4) r0 / c_s: i test lo verificano.
4. *Atterraggio nel disco.* L'orbita attraversa il piano equatoriale a distanza p e si scontra con la sua immagine
   speculare. Da lì la particella conserva il momento angolare assiale j_z = Ω0 r0² sin²θ0 e rilassa, in un tempo
   scelto τ = 5000 anni, verso l'orbita circolare r_c = j_z² / (G M_c), con M_c la massa già caduta al centro. Se
   r_c < 10 UA è accresciuta sulla stella.

**Verificato contro la letteratura** (test in `src/core/infall.test.ts`; fonti lette durante lo sviluppo, stato V):

| Relazione | Valore del modello | Fonte |
|---|---|---|
| Tasso di caduta ṁ = 0,975 c_s³ / G | 1,54 × 10⁻⁶ M☉/anno a 10 K | McKee & Ostriker 2007, *Theory of Star Formation*, ARA&A 45, 565, eq. 44 — [arXiv:0707.3514](https://arxiv.org/abs/0707.3514) |
| Raggio massimo del disco R_d = 3 β_rot ϖ0 | esatto nel modello | stessa fonte, eq. 45 |
| Crescita del disco R_d ∝ t³ (nucleo rigido, senza campo magnetico) | pendenza log–log 2,9–3,1 | Cassen & Moosman 1981; McKee & Ostriker 2007 |
| Massa accresciuta rispetto a Shu | rapporto 0,95–1,3 (le due masse non coincidono: il modello balistico non è Shu esatto) | test |
| β_rot tipico dei nuclei | mediana ≃ 0,03 (tipicamente ~0,02) | Goodman et al. 1993, citato da McKee & Ostriker 2007 |
| Getti: portata di massa ≈ 10 % del tasso di accrescimento; velocità 100–1000 km/s; flussi molecolari 1–30 km/s | | Frank et al. 2014, PPVI — [arXiv:1402.3553](https://arxiv.org/abs/1402.3553) |

**Scelte e limiti dichiarati** (nessuno è nascosto: sono parametri in `src/data/pilastri.ts` o costanti con commento):

- **β_rot = 0,003, non 0,03.** Con la mediana osservata (0,03) il disco del modello nascerebbe grande ≈ 1000 UA, troppo
  per essere leggibile; con 0,003 è ≈ 100 UA. È una scelta di regia, non una misura.
- **Nessun campo magnetico** (con i campi il disco cresce circa linearmente col tempo, non come t³), nessuna pressione né
  autogravità fra le particelle, nessun incrocio di gusci, disco senza viscosità (non si allarga e non drena sulla stella).
- **La frazione di massa nel disco è sopravvalutata**: ≈ 35 % della massa del nucleo, contro valori molto più bassi nei dischi
  maturi (cifra non verificata su una fonte: N), perché manca l'accrescimento viscoso dal disco alla stella. Il limite r_sink = 10 UA è un parametro numerico:
  produce un **foro** al centro del disco, riempito nell'immagine dal bagliore della protostella.
- **Il tempo di rilassamento τ = 5000 anni è scelto**, non calcolato.
- **La rotazione del disco è rallentata di un fattore 3000** (`ROT_SLOWDOWN`), altrimenti il disco compirebbe centinaia di giri
  per fotogramma. Il tempo del contatore resta quello del modello; la velocità angolare mostrata no.
- **Scala e inquadratura.** Il nucleo (12 000 UA) è disegnato di 380 unità e il disco (≈ 100 UA) di ≈ 3: la scala fisica è
  fissa (31,6 UA per unità) e la camera si avvicina di un fattore ~100 durante la simulazione (fotogrammi chiave `sim.frame`).
- **I getti sono schematici**: due flussi collimati lungo l'asse di rotazione, con un flusso animato in funzione di `s` (le
  velocità vere, 21–210 UA/anno, non si possono mostrare). L'intensità segue il tasso di accrescimento del modello con un
  minimo del 30 %, perché a involucro esaurito l'accrescimento dal disco continua ma non è modellato.
- **Il «calore»** (colore arancio del gas) è un indicatore qualitativo: si accende all'atterraggio e decade in 4 × 10⁴ anni verso
  un valore che dipende dal raggio. Non è una temperatura calcolata.
- **L'inclinazione** (62° fra asse di rotazione e linea di vista) e la direzione dell'asse sullo schermo sono scelte di regia.
- **Precisione GPU.** Lo shader usa float32; `sin`/`cos` in GLSL hanno errore assoluto fino a 2⁻¹¹ per specifica. Il confronto con
  la CPU resta sotto 2 × 10⁻⁴ del raggio su SwiftShader (soglia del test: 6 × 10⁻⁴), meno di un quinto di pixel sul disco.

## 5. Da fare

- I moduli successivi (disco con polvere e **linea del ghiaccio**, nascita dei pianeti, stella che si stabilizza) vanno scritti
  e verificati contro la tabella della sezione 3; la linea del ghiaccio e la composizione roccia/ghiaccio **non sono ancora state
  verificate su una fonte** (N) e non compaiono.
- Aggiungere qui ogni immagine nuova (Orione, Granchio, ecc.) con credito e licenza prima di pubblicarla.
