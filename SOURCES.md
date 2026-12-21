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
| Da t = 0 della simulazione, fino alla fine del collasso e del disco (600 000 anni) | **Simulazione illustrativa, non in scala** | Le stesse particelle, mosse da un modello fisico semplificato (sezione 4). L'etichetta passa a «simulazione» solo quando le particelle obbediscono a equazioni del moto. |
| Dopo i 600 000 anni: dal disco ai pianeti (capitolo 2) | **Modello schematico · distanze compresse** | Non è più una simulazione: i tempi seguono la letteratura, le orbite finali sono quelle vere, il resto è disegnato (sezione 5). Distanze in scala logaritmica. |
| Pannelli del Sole e dei pianeti | «Illustrazione d'artista, non una simulazione scientifica» | Filmati ESO (sezione 6): animazioni d'artista, non simulazioni. |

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

**Nel percorso** il contatore parte da 0 al passaggio alla simulazione e cresce linearmente con il parametro `s` fino a
600 000 anni (`sim.years` in `src/data/pilastri.ts`): copre tutto il collasso del modello (≈ 541 000 anni) e un poco di disco
assestato; il tempo è quello fisico del modello della sezione 4. **Dopo** (capitolo 2, sezione 5) il tempo è logaritmico in `s`
fino a 100 milioni di anni, con la velocità di ln t continua alla giunzione (nessuno scatto dell'orologio: test in
`src/core/dive.test.ts` e `e2e/continuity.test.ts`). Le tappe a tocco cadono a 0,6; 2; 5; 40 e 100 milioni di anni.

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

## 5. Dal disco ai pianeti (capitolo 2): modello schematico

Implementazione: `src/core/solar.ts` (riferimento in float64, test in `src/core/solar.test.ts`), `src/sim/solarGlsl.ts` (la stessa
matematica nello shader, confrontata da `e2e/solargpu.test.ts`: scarto massimo di posizione 7 × 10⁻⁴ del raggio), dati in
`src/data/solar.ts`. **Non è una simulazione fisica.** È una funzione esplicita del tempo, come il capitolo 1, che porta le
**stesse particelle** (e quindi gli stessi colori Webb di partenza) dal disco simulato al Sistema Solare di oggi.

**Che cosa fa il modello**

1. *Le particelle.* Quelle cadute sulla stella nel capitolo 1 restano la stella. Le altre (il disco, ≈ 35 %) sono per metà «gas»
   (alone che si disperde) e per metà «solidi» (polvere e ghiaccio). La metà è una scelta di regia (N).
2. *Ridistribuzione.* Il modello del capitolo 1 non ha disco interno (foro a 10 UA) e finisce a ≈ 110 UA, mentre il Sistema
   Solare va da 0,3 a ≈ 60 UA: fra 0,6 e 2 milioni di anni i raggi si portano, **in modo monotono** (l'ordine non cambia), su
   raggi di destinazione uniformi in ln r fra 0,3 e 60 UA. I granelli sono **marcatori, non massa**: un profilo di massa
   Σ ∝ r⁻³ᐟ² lascerebbe vuoto il Sistema Solare interno nel disegno logaritmico. Fisicamente la ridistribuzione rappresenta la
   deriva radiale di gas e granelli.
3. *Pianeti.* Ogni pianeta ha una zona di alimentazione (schematica) e una curva di crescita M(t)/M_finale. I solidi della zona
   si portano sull'orbita del pianeta e ne sono **assorbiti** al tempo t_acc, scelto in modo che la **frazione assorbita al tempo
   t coincida con M(t)/M_finale** (inversa della curva; verificato dal test su 400 000 particelle). Quello che si vede sparire
   dentro un pianeta è quindi quanto il pianeta cresce. Fuori dalle zone restano la fascia degli asteroidi e quella di Kuiper.
4. *Gas.* Si disperde fra 2 e 5 milioni di anni (uniforme in ln t). I getti seguono il gas e spariscono con lui.
5. *Linea del ghiaccio.* Anello a 3 UA; i solidi sono disegnati arancio (roccia) dentro e azzurri (ghiaccio) fuori. I colori sono
   **schematici**: i colori Webb restano solo nella modulazione di luminosità.
6. *La stella.* L'alone si restringe da 96 a 40 px fra 0,6 e 40 milioni di anni (andamento qualitativo, N) e resta fisso dopo:
   40 Myr = arrivo sulla sequenza principale.

**Stato di ogni numero**

| Grandezza | Valore nel modello | Stato | Fonte / nota |
|---|---|---|---|
| Linea del ghiaccio dell'acqua | 3 UA | V | ESO eso1626 (ALMA, V883 Orionis; Cieza et al., Nature 2016): l'acqua è gassosa fino a ≈ 3 UA da una stella giovane di tipo solare; dentro si formano pianeti rocciosi più piccoli, fuori «palle di neve» che crescono in fretta e danno i giganti gassosi |
| Dispersione del gas | 2–5 Myr | V | Mamajek 2009 (τ ≈ 2,5 Myr), Haisch+ 2001 (metà in < 3 Myr), Raymond & Morbidelli 2020 (≲ 5 Myr): sezione 3 |
| Planetesimi / nuclei | primi corpi entro 1 Myr dalle CAI | V | Raymond & Morbidelli 2020 (meteoriti di ferro) |
| Giove: nucleo | 10–20 M⊕ entro ≈ 1–1,5 Myr dalle CAI; poi il gas, prima che il disco sparisca (≲ 5 Myr) | V | stessa fonte. Nodi del modello: 5 % di 318 M⊕ ≈ 16 M⊕ a 2 Myr, 100 % a 4,5 Myr |
| Saturno, Urano, Nettuno: forma della curva | in `src/data/solar.ts` | **N** | nessuna fonte letta: solo il vincolo che i giganti gassosi finiscano con il gas |
| Marte | finito in 5–10 Myr | V | Raymond & Morbidelli 2020 (nel modello: 100 % a 8 Myr) |
| Terra | fino a ≈ 100 Myr | V (il termine) / N (la forma della curva) | Jacobson+ 2014 (95 ± 32 Myr), Raymond & Morbidelli 2020 |
| Venere, Mercurio | finestre fino a 90 e 30 Myr | **N** | nessuna fonte letta |
| Sole sulla sequenza principale | ≈ 40 Myr | V | Bouvier+ 2014 (sezione 3) |
| Semiassi e masse dei pianeti | tabella in `src/data/solar.ts` | **N** | valori standard, **non letti da una fonte durante lo sviluppo**: da verificare prima di mostrarli come dati (la scheda del pannello mostra solo il testo) |
| Offset fra «dalle CAI» e «dall'inizio del collasso» | trascurato (≲ 0,5 Myr) | N | le CAI si formano nel disco, dopo l'inizio del collasso; l'incertezza dei tempi di letteratura è più grande |
| Luminosità del Sole giovane (≈ 0,7 L☉ alla ZAMS) | non usata: l'alone è qualitativo | N | |

**Scelte e limiti dichiarati**

- **Scala logaritmica delle distanze:** ρ = ρ_max ln(1 + r/0,1 UA) / ln(1 + 60 UA/0,1 UA), con ρ_max = 3,6 unità; il passaggio dalla scala
  lineare del capitolo 1 alla logaritmica è graduale e finisce a 2 milioni di anni. L'etichetta lo dice («distanze compresse»).
- **I pianeti si formano dove sono oggi.** Migrazioni e instabilità dei giganti (Grand Tack, modello di Nizza) non sono modellate.
- **Rotazione mostrata, non fisica.** Parte alla velocità angolare del capitolo 1 (continuità, testata), è kepleriana (∝ r⁻³ᐟ²) per
  r ≫ 8 UA, satura all'interno e rallenta (parte al 100 % della velocità del capitolo 1 e scende al 4 % in ≈ 0,3 unità di ln t): serve solo a vedere il moto.
- **Tempo logaritmico in `s`**, con la velocità di ln t continua alla giunzione con il capitolo 1 e che sale dolcemente
  (rampa di 1 unità di `s`). Il contatore mostra sempre il tempo fisico.
- **Dimensioni dei pianeti nel disegno** logaritmiche nella massa (da Mercurio a Giove ≈ 4–12 px), non in scala.
- **Composizione e colori** (roccia arancio, ghiaccio azzurro) sono schematici.
- **Tappe a tocco**: la riproduzione si ferma a 0,6; 2; 5; 40 e 100 Myr (i primi quattro hanno il pulsante «Avanti»). Le didascalie di ogni
  tappa sono confrontate con la tabella della sezione 3 (test «didascalie» in `src/core/dive.test.ts`).
- **Mai scritto «prima si accende la stella, poi nascono i pianeti»**: nel modello i giganti finiscono (4,5–5 Myr) prima che la stella
  raggiunga la sequenza principale (40 Myr), come la tabella della sezione 3 richiede.

## 6. Filmati nei pannelli (Sole e pianeti)

Quattro filmati dall'archivio ESO, **animazioni o impressioni d'artista, non simulazioni scientifiche**: il pannello lo scrive su ogni filmato.
Uno dalla NASA, una **visualizzazione di una simulazione numerica** dell'impatto che forma la Luna: il pannello lo distingue («Visualizzazione di una
simulazione al computer, non una ripresa»). Per ESO la licenza è: ESO pubblica immagini, filmati e testi sotto **CC BY 4.0** salvo diversa indicazione
(<https://www.eso.org/public/outreach/copyright/>, letta durante lo sviluppo); i crediti vanno riportati con le parole esatte e i link
attivi (nel pannello: «Crediti: …» e «Originale (ESO)»); le modifiche vanno indicate.

| File (`public/media/`) | Titolo originale | Credito (testo esatto ESO) | Pagina | Durata | Dove compare |
|---|---|---|---|---|---|
| `eso1337a.mp4` | *The life cycle of a Sun-like star* | ESO/M. Kornmesser | <https://www.eso.org/public/videos/eso1337a/> | 32 s (testi in inglese nel filmato) | Sole |
| `eso1919c.mp4` | *Artist's animation of the Sun becoming a red giant* | ESA/Hubble (M. Kornmesser & L. L. Christensen) | <https://www.eso.org/public/videos/eso1919c/> | 40 s | Sole |
| `eso1626c.mp4` | *The protoplanetary disc around V883 Orionis (artist's impression)* | ALMA (ESO/NAOJ/NRAO)/L. Cieza/M. Kornmesser | <https://www.eso.org/public/videos/eso1626c/> | 30 s | tappa della linea del ghiaccio (2 Myr) |
| `cs0025e.mp4` | *Artist's impression of a planet forming* | ESO/M.Kornmesser | <https://www.eso.org/public/videos/cs0025e/> | 18 s | Terra (secondo filmato; non più su tutti i pianeti: sezione 7) |
| `moon-impact.mp4` | *Animation of visualization of the formation of the Moon* (testo alternativo della pagina; file `moon-formation-ames-visualization-for-homepage.mp4`, 1280 × 720, 13 s) | «NASA (Ames Research Center)» (nostra formulazione prudente: la pagina **non riporta** un credito per questo file) | <https://science.nasa.gov/moon/formation/> | 13 s | Terra (primo filmato) |

**Filmato NASA `moon-impact.mp4`: stato N (non verificato) su due punti, da chiudere prima di pubblicare.**
1. *Licenza e credito.* Il file è su `science.nasa.gov` (scaricato da `…/wp-content/uploads/2023/06/moon-formation-ames-visualization-for-homepage.mp4`,
   sha256 dell'originale `39ba0ca4…ef8ce`, 10,3 MB), ma la pagina lo usa come sfondo senza didascalia, credito o licenza. La politica d'uso dei
   media NASA sta su `www.nasa.gov/nasa-brand-center/`, host non consentito: **non letta**. Che la visualizzazione sia opera di NASA con la Durham
   University (J. Kegerreis) lo dice la stessa pagina per il filmato YouTube «New Supercomputer Simulation Sheds Light on Moon's Origin»
   («A new NASA and Durham University simulation… the Moon may have formed in a matter of hours») e una ricerca web lo associa al codice
   ARC-20221004-AAV3443 della libreria NASA; **che il file di sfondo sia lo stesso lavoro non è dimostrato**. Finché non lo è, il credito
   mostrato è solo «NASA (Ames Research Center)», senza licenza, e il materiale di terzi (Durham) potrebbe richiedere un'attribuzione diversa.
2. *Cosa mostra.* Un impatto fra un corpo e la Terra con grumi lanciati in orbita, uno cerchiato nell'ultimo tratto. La pagina NASA dice che
   le teorie sulla formazione della Luna sono diverse («There are several theories»): il pannello lo scrive («È una delle ipotesi») e non
   dichiara il parametro dell'impatto (massa, angolo, velocità), che la pagina non fornisce per questo file.

**Modifiche fatte da noi** (dichiarate nel pannello): ricodifica H.264 640 × 360, CRF 30, **audio rimosso** (la colonna sonora è un
materiale a parte con la propria attribuzione), nessun ritocco delle immagini. Peso totale ≈ 1,9 MB (1,6 MB ESO + 0,26 MB NASA), caricati solo quando
si apre il pannello (`preload="none"`); entrano nella cache offline solo con «Prepara per l'offline» (da fare, sezione 7).

**Non trovato / scartato.** Non esiste su ESO un filmato dell'impatto che forma la Luna né della formazione della Terra: per la Terra
il pannello mostra prima la visualizzazione NASA dell'impatto, poi il filmato generico ESO di un pianeta che si forma. Un filmato **basato su dati** (il disco protoplanetario
di Hubert Klahr, MPIA, in formato fulldome, <https://www.eso.org/public/videos/protoplanetary_klahr/>) pesa 133 MB, ha un credito di terzi
(LWL-Planetarium Münster/Northdocks/Hubert Klahr/MPIA) di cui non è stata verificata la licenza: **scartato**. Il video completo NASA/Durham
(YouTube, 1 min 51 s) e il file della libreria NASA (`images-assets.nasa.gov`, risponde AccessDenied senza la ricerca su `images-api.nasa.gov`,
host non consentito) non sono stati usati.

## 7. Fotografia e filmato di ciascun corpo

Richiesta: per ogni pianeta e per il Sole, quando si zooma si apre la **fotografia reale attuale** (James Webb dove possibile) e un **filmato proprio**,
non più il clip generico ESO. Nel pannello: strumento e data nell'etichetta, credito con le parole della fonte, licenza solo se la pagina la dichiara,
link all'originale, modifica dichiarata. Dati in `src/data/bodies.ts` (`photos`, `media`, `bodyMedia`), testi in `src/i18n/it.ts` (`photos`, `media`),
integrità in `src/data/bodies.test.ts`.

### 7.1 Perché non c'è una foto Webb di Mercurio, Venere e Terra

La pagina NASA «Exploring Our Solar System with Webb» (<https://science.nasa.gov/mission/webb/science-overview/science-explainers/exploring-our-solar-system-with-webb/>)
dice che Webb non può puntare verso il Sole e quindi non può osservare ciò che sta fra lui e il Sole: *«Mercury, Venus, Earth, or Earth's moon»*. **V** (letto sulla pagina).
Per quei tre (e per il Sole, che Webb non guarda) la fotografia viene da altre missioni, e il pannello lo dice. Dove l'immagine è vecchia lo dice anche l'etichetta
(Mercurio 2008, Venere 1974).

### 7.2 Fotografie (`public/photos/*.webp`, WebP ridimensionati; totale ≈ 0,7 MB, caricate solo aprendo il pannello)

| Corpo | Che cos'è | Strumento · data | Credito (parole della fonte) | Pagina | Licenza dichiarata | Modifiche nostre | Stato |
|---|---|---|---|---|---|---|---|
| Sole | PIA26681, immagine del Sole dal Solar Dynamics Observatory | SDO/AIA 171 Å (ultravioletto estremo) · 10 set 2025 15:55:22 UT (la data è scritta nell'immagine) | NASA/GSFC/Solar Dynamics Observatory | <https://science.nasa.gov/photojournal/image-of-sun-from-nasas-solar-dynamics-observatory/> | nessuna | ridimensionata a 1200 × 1200, WebP | **N** (politica NASA non letta) |
| Mercurio | mosaico del primo sorvolo MESSENGER, PIA13840 / SVS 30340 | MESSENGER · gennaio 2008 | «NASA · missione MESSENGER (mosaico PIA13840)» (formula nostra: la pagina SVS riporta solo *Project support: Marit Jentoft-Nilsen*; la riga «NASA/Johns Hopkins University Applied Physics Laboratory/Carnegie Institution of Washington» non è stata verificata sulla pagina) | <https://science.nasa.gov/svs/high-resolution-view-of-mercury-from-messenger-flyby-1/> | nessuna | ridimensionata | **N** (credito e politica) |
| Venere | PIA23791 «Venus from Mariner 10» | Mariner 10 · dati del 1974, rielaborati e pubblicati l'8 giugno 2020 | NASA/JPL-Caltech | <https://science.nasa.gov/photojournal/venus-from-mariner-10/> | nessuna | ridimensionata | **N** (politica NASA) |
| Terra | `art002e000192`, Terra intera ripresa dalla capsula Orion dopo l'accensione verso la Luna (Earth Observatory, 4 giu 2026) | equipaggio di Artemis II · 2 aprile 2026 | «NASA (equipaggio di Artemis II)» (formula nostra: la riga di credito esatta non è stata trovata sulla pagina) | <https://science.nasa.gov/earth/earth-observatory/a-moonlit-earth-as-seen-from-artemis-ii/> | nessuna | ridimensionata | **N** (credito e politica); il titolo della pagina parla di luce lunare e lunga esposizione: il pannello descrive solo «Terra intera ripresa da Orion in viaggio verso la Luna» |
| Marte | figura NASA/STScI (NIRCam, 5 set 2022): **ritaglio** delle due immagini Webb a destra (2,1 e 4,3 µm); scartato a sinistra il pannello «Simulated Mars image with base maps from NASA and MOLA data» (è una simulazione) | James Webb, NIRCam · 5 set 2022 | NASA, ESA, CSA, STScI, Mars JWST/GTO team | <https://science.nasa.gov/blogs/webb/2022/09/19/mars-is-mighty-in-first-webb-observations-of-red-planet/> | nessuna | ritagliata, ridimensionata; **scritte in inglese** nell'immagine (dichiarato) | **N** (politica NASA) |
| Giove | «Jupiter (NIRCam Image)», STScI-01HCX1B69H5ZEF6S18S0F6PM1V | James Webb, NIRCam · luglio 2022 | NASA, ESA, CSA, STScI, R. Hueso (UPV), I. de Pater (UC Berkeley), T. Fouchet (Observatory of Paris), L. Fletcher (University of Leicester), M.H. Wong (UC Berkeley), J. DePasquale (STScI) | <https://science.nasa.gov/mission/webb/science-overview/science-explainers/exploring-our-solar-system-with-webb/> | nessuna | ridimensionata | **N** (politica NASA). La nota «aurore ai poli in rosso, Macchia Rossa bianca» è una *nostra descrizione dell'immagine*, non una frase della fonte |
| Saturno | `weic2606c` (Webb, ritagliata e senza annotazioni) | James Webb · 29 nov 2024 (comunicato del 25 mar 2026) | NASA, ESA, CSA, STScI, A. Simon (NASA-GSFC), M. Wong (University of California); Image Processing: J. DePasquale (STScI) | <https://esawebb.org/images/weic2606c/> | CC BY 4.0 | ritagliata (testo in alto), ridimensionata | V |
| Urano | `weic2602a` «Uranus (January 2025)» | James Webb · gennaio 2025 (comunicato del 19 feb 2026) | ESA/Webb, NASA, CSA, STScI, P. Tiranti, H. Melin, M. Zamani (ESA/Webb) | <https://esawebb.org/images/weic2602a/> | CC BY 4.0 | ridimensionata | V |
| Nettuno | `weic2214c` (NIRCam) | James Webb · 12 lug 2022 | NASA, ESA, CSA, and STScI | <https://esawebb.org/images/weic2214c/> | CC BY 4.0 | ridimensionata (l'originale è 1680 × 1120) | V |

Licenza ESA/Webb: CC BY 4.0, credito completo e invariato, link attivi, ritagli e ridimensionamenti consentiti (<https://esawebb.org/copyright/>, letta). **V**.
Le immagini Webb sono in infrarosso: i colori li assegna chi le elabora (il pannello lo dice: «infrarosso, colori falsi»).
Mercurio (2008) e Venere (1974) non sono «attuali»: i volti di quei due pianeti non cambiano, ma l'etichetta dichiara data e missione.
Altre fotografie scartate: Venere da Akatsuki (JAXA, copyright dell'agenzia), una grafica multimissione su Venere, due pannelli annotati ESA/Webb di Giove
(`weic2419a`, `weic2510a`: composizioni con annotazioni) e l'autoscatto di BepiColombo su Mercurio (ESA/BepiColombo/MTM, CC BY-SA 3.0 IGO: è un'immagine
della sonda, non del pianeta).

### 7.3 Filmati (`public/media/`, H.264 larghezza 640 px, CRF 30–31, 24 fps, **audio rimosso**; totale dei nuovi ≈ 1,8 MB)

| File | Corpo | Titolo originale · tipo | Credito (parole della fonte) | Pagina | Licenza | Stato |
|---|---|---|---|---|---|---|
| `mercury-globe.mp4` (20 s) | Mercurio | «Global View of Mercury – Animation» (SVS 14110, 24 feb 2022) · *animazione costruita con immagini MESSENGER* | Animator: Dan Gallagher (KBR Wyle Services, LLC); Technical support: Aaron E. Lepsch (ADNET Systems, Inc.). Data provided by: NASA, the Johns Hopkins University Applied Physics Laboratory, Arizona State University, and the Carnegie Institution of Washington | <https://science.nasa.gov/svs/global-view-of-mercury-animation-2/> | nessuna | **N** |
| `venus-wispr.mp4` (4 s) | Venere | «NASA's New Views of Venus' Surface From Space» (SVS 14095, 9 feb 2022), `WISPR_4thflyby.mp4` · *immagini vere*, bianco e nero | Producer: Joy Ng (KBR Wyle Services, LLC); Writer: Mara Johnson-Groh (Wyle Information Systems); Animator: Steve Gribben (Johns Hopkins University/APL); Technical support: Aaron E. Lepsch (ADNET Systems, Inc.) | <https://science.nasa.gov/svs/nasas-new-views-of-venus-surface-from-space-2/> | nessuna | **N** (file `WISPR_4thflyby.mp4` della pagina SVS, 3,8 s; audio rimosso) |
| `mars-valles.mp4` (40 s) | Marte | «Valles Marineris Flyover (Short Version)» (SVS a001093, 2000) · *ricostruzione 3D: colori Viking + rilievo MOLA, senza esagerazione verticale* | Animator: Tom Bridgman, Stuart A. Snodgrass, Randall Jones (Global Science and Technology, Inc.); Scientist: David Smith (NASA/GSFC) | <https://science.nasa.gov/svs/valles-marineris-flyover-short-version/> | nessuna | **N** |
| `jupiter-grs.mp4` (30 s) | Giove | «Jupiter's Great Red Spot Shrinks and Grows» (SVS 12878, 13 mar 2018) · *animazione NASA da osservazioni* | Producer: David Ladd (USRA); Visualizer: Trent L. Schindler (USRA); Video editor: David Ladd (USRA); Scientist: Amy A. Simon (NASA/GSFC) | <https://science.nasa.gov/svs/jupiters-great-red-spot-shrinks-and-grows/> | nessuna | **N** (la pagina cita una colonna sonora di terzi, Killer Tracks: audio rimosso) |
| `saturn-webb.mp4` (30 s) | Saturno | «Saturn (2024 Hubble and Webb images, clean)» `weic2606a`, 25 mar 2026 · *immagini vere, confronto Hubble/Webb* | NASA, ESA, CSA, STScI, A. Simon (NASA-GSFC), M. Wong (University of California) J. DePasquale (STScI), N. Bartmann (ESA/Webb) | <https://esawebb.org/videos/weic2606a/> | CC BY 4.0 | V (scritte in inglese nel filmato, dichiarato; musica tolta) |
| `uranus-rotation.mp4` (20 s) | Urano | `weic2602c`, 19 feb 2026 · *rotazione costruita con dati Webb* | ESA/Webb, NASA, CSA, STScI, P. Tiranti, H. Melin, M. Zamani (ESA/Webb) | <https://esawebb.org/videos/weic2602c/> | CC BY 4.0 | V |
| `neptune-webb.mp4` (30 s) | Nettuno | `weic2214b`, 21 set 2022 · *panoramica sulle prime immagini Webb* | NASA, ESA, CSA, and STScI, N. Bartmann | <https://esawebb.org/videos/weic2214b/> | CC BY 4.0 | V (musica tolta) |

Etichetta onesta per tipo, sempre sul filmato: «Illustrazione d'artista, non una simulazione scientifica» (ESO), «Visualizzazione di una simulazione al computer, non una ripresa» (impatto lunare),
«Animazione costruita con immagini e misure vere, non una ripresa continua» (Mercurio, Marte, Giove, Urano), «Immagini vere, riprese da un telescopio o da una sonda» (Venere, Saturno, Nettuno).
La Terra mantiene due filmati: la visualizzazione NASA dell'impatto che forma la Luna (sezione 6) e il generico ESO «come nasce un pianeta» (`cs0025e`); gli altri corpi non lo usano più.

### 7.4 Che cosa resta da chiudere (stato N)

1. **Politica d'uso NASA** (`www.nasa.gov/nasa-brand-center/`, host non consentito, mai letta) per **tutto** ciò che è ospitato da NASA: foto di Sole, Mercurio, Venere, Terra, Marte, Giove e i quattro filmati NASA qui sopra, più il filmato dell'impatto lunare (sezione 6). Finché non è letta, il pannello non dichiara alcuna licenza per quei file (solo credito e link all'originale).
2. Riga di credito esatta di **Mercurio** (PIA13840) e della **Terra** (Artemis II): la forma «NASA · …» è nostra.
3. Le nostre descrizioni delle immagini (Giove, Saturno, Urano, Nettuno) sono scritte guardando l'immagine, non copiate dalla fonte; vanno rilette da chi conosce il soggetto.
4. Il tempo: Webb ha già osservato questi pianeti più volte dopo le date indicate; si usa l'immagine più recente reperita nei comunicati letti (Urano gen 2025, Saturno nov 2024, Marte/Giove/Nettuno 2022), non una ricerca esaustiva.

## 8. Da fare

- Verificare su una fonte semiassi e masse dei pianeti e le curve di Mercurio, Venere, Saturno, Urano e Nettuno (N sopra).
- Chiudere lo stato N del filmato NASA (sezione 6) e quelli della sezione 7.4: leggere la politica d'uso NASA, confermare credito e licenza (e l'attribuzione a Durham/J. Kegerreis); ciò che non si conferma si toglie da `photos`/`bodyMedia`.
- Se si trova una licenza adatta, un filmato basato su dati per il disco protoplanetario.
- «Prepara per l'offline»: precaricare nella cache anche i filmati.
- Aggiungere qui ogni immagine nuova (Orione, Granchio, ecc.) con credito e licenza prima di pubblicarla.
