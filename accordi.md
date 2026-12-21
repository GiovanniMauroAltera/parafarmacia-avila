# Accordi tra gli agenti

Questo file è il "contratto" comune. Ogni agente scrive **solo i suoi file** e usa i nomi, le tabelle e le funzioni scritti qui.
Se manca qualcosa, l'agente lo dice nel suo resoconto finale, senza inventare nomi che toccano gli altri.

Il piano completo, con il perché delle scelte, sta in `C:\Users\giova\.claude\plans\ancient-enchanting-marshmallow-of-817c77df-619e-47ea-9e6b-b9ad873acd27.md`.

## 0. L'app in breve
È un'app web per una parafarmacia. La usa **una sola persona, la proprietaria**, sia dal PC sia dal telefono.
- **Ordini.** Segna le ordinazioni dei clienti. Quando il prodotto arriva, avvisa il cliente su WhatsApp con un messaggio scelto da lei: il link apre la chat con il testo già scritto, e lei preme Invio.
- **Avvisi.** Manda offerte e chiusure come chat personali, un cliente alla volta, con la coda "Invia al prossimo".
- **Immagini.** Si possono attaccare ai messaggi: l'app copia l'immagine negli appunti e lei la incolla nella chat.
- **Dati.** Stanno in Supabase, con l'accesso protetto da email, password e codice dell'app Authenticator.
- **Hosting.** Sito statico su GitHub Pages. Niente build e niente framework: HTML, CSS e JavaScript classico (niente moduli ES).

## 1. Regole per tutti
- **Codice semplice.** La persona che lo mantiene sa programmare a livello base.
  - Si scrivono funzioni con un nome (`function nome() {}`) e cicli `for` e `if` normali.
  - **Non si usano**: funzioni freccia `=>`, `.map`, `.filter`, `.reduce`, `.forEach`, `.find`, `.some`, `.every`, l'operatore ternario `a ? b : c`, il destructuring, lo spread `...`, le classi JS, le comprehension Python, `lambda`, `yield`, i decoratori, i nomi che iniziano con `_`.
  - Si possono usare `async`/`await`, `var` o `let`/`const`, i template literal solo se servono davvero (meglio `+`).
  - In Python valgono le stesse regole: niente comprehension, lambda, `any()`, `all()`, `map()` o `next()`.
- **Commenti e nomi in italiano**, scritti in modo semplice, come li scriverebbe uno studente.
- **Mai `confirm`, `alert` o `prompt`.** Per confermare si usa `confermaConDoppioTocco` (vedi §6).
- **Mai `innerHTML`, `outerHTML`, `insertAdjacentHTML` o `document.write`** con dati che vengono da fuori (clienti, ordini, messaggi, prodotti, impostazioni, nomi di file). Si costruisce tutto con `crea()` e `textContent`. `innerHTML` è vietato anche con testo fisso: così il controllo automatico resta semplice.
- **Niente stili scritti dentro l'HTML** (`style="..."`) e **niente script scritti dentro l'HTML** (`<script>` senza `src`, `onclick=`): la CSP li blocca. Gli eventi si collegano con `addEventListener`. Da JS si può usare `elemento.style.x`, ma meglio le classi.
- **Colori sempre chiari**: `color-scheme: light only`, nessuna modalità scura.
- **Cache.** Ogni `<script src>` e `<link href>` dei nostri file porta `?v=1`. Chi cambia un file alza il numero in `index.html` (in questa prima fase non serve).
- **Lingua dell'interfaccia**: italiano, con il "lei" verso i clienti nei messaggi e il "tu" verso la proprietaria nell'app ("Scegli il messaggio", "Hai mandato 12 avvisi oggi").
- **Nomi globali.** Tutti gli script condividono lo stesso spazio di nomi.
  - Le funzioni "pubbliche" sono quelle elencate in questo file.
  - Le funzioni e variabili interne di un file **devono iniziare con il nome del file**: `ordiniCreaCarta`, `clientiFiltra`, `avvisiProssimo`, `messaggiDisegnaModello`, `immaginiRidimensiona`, `impostazioniSalva`, `accessoMostraCodice`, `prodottiNormalizza`. In `comune.js` si usano solo i nomi pubblici elencati qui.
- **Ogni agente tocca solo i suoi file.** Non si crea `package.json` nella cartella principale: gli strumenti di prova stanno in `prove/` o nello scratchpad.
- **Errori**: niente schermate bianche. Ogni chiamata al database controlla l'errore e mostra un messaggio comprensibile (vedi `controllaErrore`).

## 2. File e ordine di caricamento
```
parafarmacia/
  index.html            agente 2  (la pagina dell'app)
  stile.css             agente 2
  manifest.json         agente 2
  icona.svg, icona-192.png, icona-512.png, icona-maskable-512.png, favicon.ico   agente 2
  configurazione.js     agente 3  (indirizzo e chiave pubblica di Supabase)
  comune.js             agente 3  (funzioni comuni, navigazione)
  accesso.js            agente 3  (accesso, codice a 6 cifre, avvio dell'app)
  ricerca_prodotti.js   agente 8
  immagini.js           agente 6
  messaggi.js           agente 6
  ordini.js             agente 4
  clienti.js            agente 4
  avvisi.js             agente 5
  giornate.js           aggiunto il 21/12 (scheda Giornate: giornate speciali e prenotazioni)
  impostazioni.js       agente 6
  cartello.html, privacy.html, qr.js, LEGGIMI.md      agente 7 (cartello.js e privacy.js se servono)
  prodotti/             agente 8 (farmaci.json, dispositivi.json, info.json)
  prepara_elenco_prodotti.py, .github/workflows/aggiorna-prodotti.yml   agente 8
  database.sql, prove/  agente 1 (prove/prove_database.js, prove/base_supabase.sql, prove/package.json)
  .github/workflows/sveglia-supabase.yml   agente 1
```
Ordine degli script in fondo a `index.html` (agente 2), tutti con `?v=1`:
1. supabase-js 2.120.0, copiata nel sito (`supabase-2.120.0.js`, aggiunta nella Fase 2 al posto di jsDelivr), con l'impronta:
   `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js" integrity="sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV" crossorigin="anonymous"></script>`
2. `configurazione.js`
3. `comune.js`
4. `ricerca_prodotti.js`
5. `immagini.js`
6. `messaggi.js`
7. `ordini.js`
8. `clienti.js`
9. `avvisi.js`
10. `impostazioni.js`
11. `accesso.js`, per ultimo: alla fine del file registra `document.addEventListener("DOMContentLoaded", avviaApp);`

## 3. Struttura di `index.html` (gli id che gli altri usano)
```html
<body class="non-verificato">            <!-- accesso.js toglie la classe se la pagina non è dentro un iframe -->
  <div id="schermata-accesso" hidden>
    <div class="accesso-scatola">
      <img src="icona.svg" alt="" class="accesso-logo">
      <h1 class="accesso-titolo">Avvisi parafarmacia</h1>
      <div id="accesso-contenuto"></div>   <!-- accesso.js disegna qui i moduli -->
    </div>
  </div>
  <div id="app" hidden>
    <header class="testata">
      <div class="testata-nome" id="testata-nome-negozio"></div>
      <nav class="schede-pc"> <!-- 4 bottoni --> </nav>
    </header>
    <main class="contenuto">
      <section id="scheda-ordini" class="scheda" hidden></section>
      <section id="scheda-clienti" class="scheda" hidden></section>
      <section id="scheda-avvisi" class="scheda" hidden></section>
      <section id="scheda-impostazioni" class="scheda" hidden></section>
    </main>
    <nav class="schede-telefono"> <!-- gli stessi 4 bottoni, con l'icona sopra --> </nav>
  </div>
  <div id="finestra-sfondo" class="finestra-sfondo" hidden>
    <div class="finestra" role="dialog" aria-modal="true" aria-labelledby="finestra-titolo">
      <div class="finestra-testata">
        <h2 id="finestra-titolo"></h2>
        <button type="button" id="finestra-chiudi" class="finestra-chiudi" aria-label="Chiudi">✕</button>
      </div>
      <div id="finestra-corpo" class="finestra-corpo"></div>
    </div>
  </div>
  <div id="messaggi-app" class="messaggi-app" aria-live="polite"></div>
  ... script ...
</body>
```
- I bottoni delle schede sono `<button type="button" class="bottone-scheda" data-scheda="ordini">`, e così via per `clienti`, `avvisi` e `impostazioni`. Le etichette sono Ordini, Clienti, Avvisi, Impostazioni, con le icone 📦 👥 📣 ⚙️ (sul telefono sopra la scritta).
- `comune.js` collega i click ai bottoni con `mostraScheda(nome)`. La scheda attiva ha la classe `attivo`.
- Ogni scheda disegna da sola il suo contenuto dentro la sua `<section>`.

## 4. Colori, caratteri e classi CSS (agente 2 le definisce, gli altri le usano)
Variabili in `:root`:
- `--verde: #2E7D32` (bottoni principali, testo bianco sopra)
- `--verde-scuro: #1B5E20` (hover, titoli)
- `--verde-vivo: #4CAF50` (dettagli, bordi attivi)
- `--verde-chiaro: #EAF6E6` (sfondi di carte e schede)
- `--verde-chiarissimo: #F5FBF3`
- `--bianco: #FFFFFF`
- `--testo: #1F2A1F`
- `--testo-leggero: #5B6B5B`
- `--bordo: #D5E8D0`
- `--rosso: #C62828` (pericolo)
- `--rosso-chiaro: #FDECEA`
- `--giallo: #8A6D00` (attenzione, testo)
- `--giallo-chiaro: #FFF6D6`
- `--raggio: 12px`
- `--ombra: 0 1px 3px rgba(0,0,0,.08), 0 4px 12px rgba(46,125,50,.08)`

Caratteri: solo quelli di sistema (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`), niente font esterni.
Sul telefono i campi hanno almeno 16px, altrimenti l'iPhone ingrandisce la pagina.

Classi (i nomi sono questi, lo stile lo decide l'agente 2):
| Classe | Uso |
|---|---|
| `bottone` | ogni bottone (`<button type="button" class="bottone ...">`) |
| `bottone-principale` | verde pieno, testo bianco |
| `bottone-secondario` | bianco con bordo verde |
| `bottone-pericolo` | rosso (eliminare) |
| `bottone-piccolo` | più piccolo, dentro le righe |
| `bottone-whatsapp` | il bottone che apre WhatsApp (verde, con 💬 davanti) |
| `da-confermare` | aggiunta da `confermaConDoppioTocco` al primo tocco (rosso, "Tocca ancora...") |
| `barra-strumenti` | riga in cima a una scheda: titolo, ricerca, bottoni |
| `titolo-scheda` | h2 della scheda |
| `campo-cerca` | input di ricerca |
| `filtri` / `filtro` / `filtro attivo` | pillole per filtrare (In attesa, Arrivati, ...) |
| `elenco` | contenitore di carte |
| `carta` | riquadro bianco con bordo e ombra |
| `carta-titolo`, `carta-sotto`, `carta-azioni` | parti della carta |
| `etichetta-stato` + `stato-in_attesa` / `stato-arrivato` / `stato-ritirato` / `stato-annullato` | pillola dello stato dell'ordine |
| `pillola` | piccola etichetta generica (per esempio "Avvisi: sì") |
| `vuoto` | messaggio quando non c'è niente ("Nessun ordine in attesa") |
| `modulo` | contenitore di campi |
| `campo` | `<label class="campo"><span class="campo-etichetta">Nome</span><input ...></label>` |
| `campo-aiuto` | piccola spiegazione sotto un campo |
| `campo-errore` | messaggio di errore sotto un campo |
| `riga-bottoni` | bottoni affiancati in fondo a un modulo |
| `casella` | `<label class="casella"><input type="checkbox"> testo</label>` |
| `suggerimenti` / `suggerimento` / `suggerimento attivo` | tendina dei suggerimenti sotto un campo (prodotti, clienti) |
| `anteprima-messaggio` | fumetto stile chat (verde chiaro come WhatsApp) con l'immagine sopra e il testo sotto |
| `anteprima-immagine` | immagine dentro l'anteprima |
| `riquadro-info` / `riquadro-attenzione` / `riquadro-errore` | box colorati con una spiegazione |
| `contatore` | numeri grandi (per esempio "3 / 25") |
| `barra-avanzamento` con dentro `barra-avanzamento-pieno` | avanzamento della coda |
| `sezione` + `sezione-titolo` | blocchi dentro Impostazioni |
| `nascosto-telefono` / `nascosto-pc` | per mostrare una cosa solo sul PC o solo sul telefono |
| `messaggio-app` + `messaggio-ok` / `messaggio-errore` / `messaggio-info` | i "toast" dentro `#messaggi-app` |

Layout: sul PC (>= 900px) la testata sta in alto con i bottoni delle schede a destra e il contenuto al centro, largo al massimo 1000px. Sul telefono le schede stanno in basso, fisse, come in un'app, con lo spazio per la barra dell'iPhone (`env(safe-area-inset-bottom)`). La finestra è centrata sul PC e occupa quasi tutto lo schermo sul telefono.

## 5. Database (agente 1 lo crea, gli altri lo usano così)
Postgres di Supabase, schema `public`. Tutti gli `id` sono `uuid default gen_random_uuid()`, tranne `impostazioni.id` (sempre 1) e `registro.id` (bigint). Le date sono `timestamptz`.

### Tabelle
**staff**: chi può usare l'app
- `user_id uuid primary key` (riferimento a auth.users, `on delete cascade`)
- `nome text`
- `creato`

**impostazioni**: una sola riga, `id = 1`
- `nome_negozio text` default `'Parafarmacia'` (1–80)
- `numero_whatsapp text` default `''` (solo cifre, con il prefisso: `'393331234567'`, oppure vuoto)
- `orari text` default `''` (≤ 200, per esempio `"lun–sab 9–13 e 16–20"`)
- `mesi_conservazione int` default 24 (tra 6 e 120)
- `whatsapp_pc text` default `'web'` (`'web'` o `'desktop'`)
- `frase_salva_numero text` default `'Salvi questo numero in rubrica per ricevere i nostri avvisi.'` (≤ 300)
- `frase_salva_attiva boolean` default true
- `frase_stop text` default `'Per non ricevere più questi messaggi risponda STOP.'` (≤ 300)
- `limite_giornaliero int` default 40 (tra 5 e 500)
- `ultima_copia timestamptz` (quando è stata scaricata l'ultima copia di sicurezza)
- `aggiornato`

**clienti**
- `id`
- `nome text not null` (1–80): è il nome usato nei messaggi, "Maria"
- `cognome text` default `''` (≤ 80)
- `telefono text not null`: solo cifre con il prefisso internazionale, 8–15 cifre (`'393331234567'`). Due clienti possono avere lo stesso numero (mamma e figlia): l'app avvisa ma lo permette.
- `consenso boolean` default false: vuole ricevere avvisi e offerte
- `consenso_data timestamptz`: quando ha detto sì o no l'ultima volta
- `invitato_a_salvare boolean` default false: ha già ricevuto la frase "salvi questo numero"
- `note text` default `''` (≤ 500)
- `ultimo_ordine timestamptz`: aggiornato da solo quando si crea un ordine
- `creato`, `aggiornato`

**ordini**
- `id`
- `cliente_id uuid not null`, riferimento a clienti, `on delete cascade`
- `prodotto text not null` (1–200): come lo vede lei
- `prodotto_codice text`: codice dell'elenco (`'AIC:012745016'` o `'DM:123456'`) oppure null se scritto a mano (≤ 40)
- `quantita int` default 1 (tra 1 e 999)
- `note text` default `''` (≤ 500)
- `stato text` default `'in_attesa'`: uno tra `'in_attesa'`, `'arrivato'`, `'ritirato'`, `'annullato'`
- `avvisato_il timestamptz`, `ritirato_il timestamptz`
- `creato`, `aggiornato`

**tipi_messaggio**
- `id`
- `nome text not null unique` (1–60)
- `chiave text unique`: `'ordine_arrivato'`, `'offerta'`, `'giornata'` (aggiunta il 21/12), `'chiusura'` o `'altro'` per i tipi di base, null per quelli creati da lei
- `di_base boolean` default false: i tipi di base **non si cancellano**, e `chiave`/`di_base` non si possono cambiare
- `destinatari text not null` default `'consenso'`: uno tra
  - `'singolo'`: solo il tipo `ordine_arrivato`, un cliente alla volta dalla scheda Ordini
  - `'consenso'`: solo chi ha detto sì
  - `'consenso_e_ordini'`: chi ha detto sì più chi ha un ordine in attesa o arrivato
  - `'scelta'`: scelti a mano, ma sempre tra chi ha detto sì
- `ordine int` default 100 (posizione negli elenchi)
- `creato`

**modelli**: i testi salvati dalla proprietaria
- `id`
- `tipo_id uuid not null`, riferimento a tipi_messaggio, `on delete cascade`
- `nome text not null` (1–60)
- `testo text not null` (1–2000), con i pezzi automatici (§7)
- `immagine text`: percorso nello spazio `immagini`, per esempio `'modelli/3f2a....jpg'`, oppure null (≤ 200)
- `preferito boolean` default false: al massimo uno per tipo (lo garantisce il database: se ne segni uno, gli altri dello stesso tipo tornano false)
- `creato`, `aggiornato`

**miei_prodotti**: prodotti scritti a mano o scelti spesso
- `id`
- `nome text not null` (1–200), unico senza distinguere maiuscole e minuscole
- `codice text` (≤ 40)
- `a_mano boolean` default true: true se non viene dall'elenco
- `volte int` default 1
- `ultimo_uso timestamptz` default now()
- `creato`

**avvisi**: una "coda" di invii
- `id`
- `tipo_id uuid`, riferimento a tipi_messaggio, `on delete set null`
- `tipo_nome text` (copia del nome del tipo, se poi il tipo viene cancellato)
- `testo text not null` (1–2000), con i pezzi automatici, uguale per tutti
- `immagine text` (percorso oppure null)
- `data_avviso date`: la data che riempie `{data}`
- `stato text` default `'in_corso'`: uno tra `'in_corso'`, `'finito'`, `'annullato'`
- `creato`, `finito_il`

**invii**: una riga per cliente in una coda
- `id`
- `avviso_id uuid not null` (`on delete cascade`)
- `cliente_id uuid not null` (`on delete cascade`)
- `posizione int not null`
- `inviato_il timestamptz` (null finché non è mandato)
- `saltato boolean` default false
- unique (`avviso_id`, `cliente_id`)

**registro**: tracce scritte solo dai trigger
- `id bigint generated always as identity`
- `quando` default now()
- `chi uuid` default `auth.uid()`
- `tabella text`
- `azione text` (`INSERT`, `UPDATE` o `DELETE`)
- `riga_id text`
- Non contiene i dati delle righe, solo chi, cosa e quando.

Lo **spazio per le immagini** (Storage) si chiama `immagini`:
- è privato;
- accetta solo `image/jpeg`, `image/png` e `image/webp`, al massimo 2 MB a file (le immagini arrivano già rimpicciolite dall'app);
- i percorsi sono `modelli/<uuid>.jpg` e `avvisi/<uuid>.jpg`.

### Regole di sicurezza
- Una funzione `e_staff()` (security definer, `search_path` fisso) restituisce true solo se `auth.uid()` è in `staff` **e** il token ha `aal = 'aal2'`, cioè il codice a 6 cifre è stato inserito.
- RLS è attiva su **ogni** tabella e su `storage.objects` per il bucket `immagini`: tutto è permesso solo se `e_staff()`.
- `anon` non ha nessun permesso, tranne `sveglia()`.
- `registro` si può solo leggere.
- I trigger aggiornano `aggiornato`, `clienti.ultimo_ordine`, `modelli.preferito` (uno per tipo) e scrivono il `registro`.

### Funzioni da chiamare con `db().rpc(nome, parametri)`
| Funzione | Parametri | Restituisce | Note |
|---|---|---|---|
| `sono_staff` | nessuno | boolean | true se l'utente collegato è in `staff` (non guarda `aal`): serve all'app per dire "questo account non è abilitato" |
| `sveglia` | nessuno | text `'ok'` | anche per `anon`; non legge niente |
| `prodotto_usato` | `p_nome text, p_codice text, p_a_mano boolean` | void | aggiunge a `miei_prodotti` o aumenta `volte` e `ultimo_uso` |
| `cambia_stato_ordine` | `p_ordine_id uuid, p_stato text` | la riga dell'ordine (json) | mette `avvisato_il` per `'arrivato'` (se era null) e `ritirato_il` per `'ritirato'` |
| `segna_cliente_invitato` | `p_cliente_id uuid` | void | mette `invitato_a_salvare = true` |
| `crea_coda_avviso` | `p_tipo_id uuid, p_testo text, p_immagine text, p_data date, p_clienti uuid[]` | uuid dell'avviso | crea l'avviso e le righe di `invii` nell'ordine dato. **Controlla nel database** che ogni cliente rispetti la regola del tipo (consenso, o consenso + ordine aperto); se uno non la rispetta dà errore. Non accetta il tipo `singolo` |
| `segna_invio` | `p_invio_id uuid, p_saltato boolean, p_con_frase_salva boolean` | json `{fatti, totale, finito}` | segna mandato (`inviato_il = now()`) o saltato; se `p_con_frase_salva` mette `invitato_a_salvare` al cliente; quando non resta niente, l'avviso diventa `'finito'` |
| `invii_di_oggi` | nessuno | int | messaggi mandati oggi (fuso Europe/Rome), contando sia gli avvisi della coda sia gli ordini avvisati oggi |
| `dati_cliente` | `p_cliente_id uuid` | json | il cliente con i suoi ordini, per "Scarica i suoi dati" |
| `copia_di_tutto` | nessuno | json | tutte le tabelle tranne `registro`, e aggiorna `impostazioni.ultima_copia` |
| `pulizia_automatica` | nessuno | json con i numeri cancellati | cancella i clienti senza ordini da `mesi_conservazione` mesi (contando da `ultimo_ordine` o, se null, da `creato`), gli avvisi finiti da più di 12 mesi e il registro più vecchio di 24 mesi. La lancia pg_cron ogni notte alle 3:30; **non** è concessa ad `authenticated` |

Uso delle tabelle dall'app (supabase-js), per tenere semplice il Supabase finto delle prove:
- **Lettura:**
  - `db().from("tabella").select("*")`, oppure con le colonne separate da virgole;
  - filtri solo `.eq`, `.neq`, `.in`, `.is`, `.gte`, `.lte`, `.ilike`;
  - poi `.order(colonna, { ascending: true|false })`, `.limit(n)`, `.single()` o `.maybeSingle()`;
  - **niente** join annidati (`select("*, clienti(*)")`), niente `.or()`, niente `count`. I dati si uniscono in JS.
- **Scrittura:**
  - `insert(oggetto).select().single()`;
  - `update(campi).eq("id", id).select().single()`;
  - `delete().eq("id", id)`.

I tipi di base e i modelli di partenza (§7) li inserisce `database.sql`, insieme alla riga di `impostazioni`.

## 6. Funzioni comuni (`comune.js` e `accesso.js`, agente 3)
```
var STATO = {
  client: null,          // il client Supabase
  utente: null,          // l'utente collegato (oggetto user di Supabase)
  impostazioni: null,    // la riga di impostazioni
  tipi: [],              // tipi_messaggio ordinati per "ordine", poi per nome
  modelli: [],           // modelli ordinati per nome
  schedaAttuale: "ordini"
};
```
| Funzione | Cosa fa |
|---|---|
| `db()` | restituisce `STATO.client` |
| `crea(tag, classe, testo)` | crea un elemento; `classe` e `testo` sono facoltativi; il testo va sempre in `textContent` |
| `svuota(elemento)` | toglie tutti i figli |
| `creaBottone(testo, classe, alClick)` | `<button type="button" class="bottone " + classe>` con l'evento già collegato |
| `creaCampo(etichetta, tipoInput, valore, aiuto)` | restituisce `{ contenitore, input }` (`tipoInput`: `"text"`, `"tel"`, `"number"`, `"date"`, `"textarea"`, `"select"`); per `select` l'agente aggiunge le `option` da solo |
| `mostraMessaggio(testo, tipo)` | toast in `#messaggi-app`; `tipo` = `"ok"`, `"errore"` o `"info"`; sparisce dopo 4 s, gli errori dopo 8 s |
| `controllaErrore(risposta, testoPerLei)` | se `risposta.error` c'è: `console.error` + `mostraMessaggio(testoPerLei, "errore")` e restituisce true; altrimenti false |
| `confermaConDoppioTocco(pulsante, testoConferma, spiegazione)` | copiata da `rullino/comune.js`: restituisce true solo al secondo tocco entro 5 s |
| `apriFinestra(titolo)` | mostra `#finestra-sfondo`, scrive il titolo, svuota e restituisce `#finestra-corpo`. Esc o ✕ chiudono |
| `chiudiFinestra()` | nasconde la finestra (e chiama `STATO.allaChiusuraFinestra` se c'è, poi lo azzera) |
| `finestraAperta()` | boolean |
| `mostraScheda(nome)` | `"ordini"`, `"clienti"`, `"avvisi"` o `"impostazioni"`: mostra la sezione, mette `attivo` sui bottoni, salva in `STATO.schedaAttuale` e chiama `disegnaOrdini()`, `disegnaClienti()`, `disegnaAvvisi()` o `disegnaImpostazioni()` |
| `ricaricaSchedaAttuale()` | ridisegna la scheda attuale, ma non se la finestra è aperta o se lei sta scrivendo in un campo. La chiama `comune.js` quando l'app torna visibile e ogni 60 s, così vede le modifiche fatte dall'altro dispositivo |
| `caricaDatiComuni()` | async: legge `impostazioni`, `tipi_messaggio` e `modelli` in `STATO`, poi aggiorna `#testata-nome-negozio` |
| `normalizzaTesto(testo)` | minuscole, senza accenti, spazi ripuliti: per le ricerche |
| `normalizzaTelefono(testo)` | restituisce le sole cifre con il prefisso, o null se non va bene. Regole: toglie spazi, trattini, punti e parentesi; `+39...` → `39...`; `0039...` → `39...`; se inizia con `3` e ha 9–10 cifre → aggiunge `39`; se inizia con `0` (fisso italiano) → aggiunge `39`; se dopo la pulizia non ha 8–15 cifre → null |
| `telefonoLeggibile(cifre)` | `"393331234567"` → `"+39 333 123 4567"` |
| `formattaData(valore)` | `"19/12/2026"` |
| `formattaDataLunga(valore)` | `"sabato 19 dicembre"` (con l'anno se non è quello di oggi) |
| `formattaDataOra(valore)` | `"19/12 alle 10:32"` (con l'anno se diverso) |
| `oggiTestoISO()` | `"2026-12-19"` (fuso Europe/Rome) |
| `eTelefono()` | true sul telefono o tablet (puntatore "coarse" e schermo stretto) |
| `linkWhatsApp(telefono, testo)` | sul telefono `https://wa.me/<cifre>?text=<testo codificato>`; sul PC, secondo `STATO.impostazioni.whatsapp_pc`, `https://web.whatsapp.com/send?phone=<cifre>&text=<...>` oppure `whatsapp://send?phone=<cifre>&text=<...>`. Le cifre passano sempre da `normalizzaTelefono` e il testo da `encodeURIComponent`. Se il numero non va bene restituisce null |
| `apriWhatsApp(telefono, testo)` | apre il link. WhatsApp Web si apre in una scheda con nome `"whatsapp"`, così la coda riusa sempre la stessa scheda; poi azzera `opener`. `whatsapp://` e il telefono usano `location.href` o `window.open`, come funziona meglio. Restituisce false se non riesce (numero non valido) |
| `staiScrivendo()` | true se il fuoco è in un input, una textarea o un select |
| `controllaAggiornamento()` | dal piano di studi: se sul sito c'è una versione più nuova della pagina, ricarica con `?v=` (mai mentre scrive o con la finestra aperta) |
| `scaricaFileJSON(nomeFile, oggetto)` | scarica un file .json (Blob + link temporaneo) |

In `accesso.js`:
- `avviaApp()`: avvio. Ecco cosa fa, in ordine:
  1. anti-iframe: se `window.top !== window.self` lascia la pagina nascosta e si ferma; altrimenti toglie `non-verificato` dal body;
  2. crea il client;
  3. se non c'è una sessione mostra l'accesso;
  4. dopo l'accesso: se lei non ha ancora l'Authenticator, mostra l'attivazione con il QR (`data:image/svg+xml` da Supabase) e il codice segreto da copiare;
  5. se ce l'ha, chiede il codice a 6 cifre;
  6. poi chiama `sono_staff()`: se è false, mostra "Questo account non può usare l'app" con il bottone Esci;
  7. infine `entraNellApp()`.
- `entraNellApp()`: nasconde l'accesso, mostra `#app`, `await caricaDatiComuni()`, `mostraScheda("ordini")`, collega i controlli periodici.
- `esci()` ed `esciDaTuttiIDispositivi()`, che usa `signOut({ scope: "global" })`.
- "Password dimenticata?": manda l'email di ripristino. Quando lei torna con il link, chiede prima il codice a 6 cifre e poi la nuova password.

`configurazione.js`:
```
var CONFIGURAZIONE = {
  indirizzoSupabase: "http://127.0.0.1:8768",   // nelle prove: il Supabase finto. Alla pubblicazione: https://<ref>.supabase.co
  chiavePubblica: "chiave-finta-per-le-prove",   // solo la chiave publishable, MAI quella segreta
  indirizzoSito: "http://127.0.0.1:8767/"        // per il ritorno dall'email di ripristino
};
```

## 7. Messaggi (agente 6, usati da 4 e 5)
**Pezzi automatici nel testo:**
- `{nome}`: nome del cliente;
- `{negozio}`: `impostazioni.nome_negozio`;
- `{orari}`: `impostazioni.orari`;
- `{data}`: per l'ordine arrivato è la data di oggi; negli avvisi è `avvisi.data_avviso`. Il modulo dell'avviso mostra il campo "Quale data?" solo se il testo contiene `{data}`. Si scrive con `formattaDataLunga`;
- `{prodotto}`: solo per l'ordine arrivato, con l'avviso sulla privacy.

Un pezzo sconosciuto resta com'è.

**Regole delle frasi automatiche:**
- **frase per salvare il numero**: si aggiunge in fondo, separata da una riga vuota, se `frase_salva_attiva` è true e il cliente ha `invitato_a_salvare = false`. Vale sia per l'ordine arrivato sia per gli avvisi. Dopo l'invio si segna con `segna_cliente_invitato` o con `segna_invio(..., true)`;
- **frase per smettere**: si aggiunge in fondo a tutti gli avvisi della scheda Avvisi, non all'ordine arrivato, dopo la frase per salvare il numero.

**Modelli di partenza** (inseriti da `database.sql`):
| Tipo (chiave, nome, destinatari, ordine) | Modello (nome: testo) | Preferito |
|---|---|---|
| `ordine_arrivato`, "Ordine arrivato", `singolo`, 1 | "Avviso completo": «Buongiorno {nome}, il suo ordine è arrivato alla {negozio}. Può passare a ritirarlo negli orari di apertura: {orari}. Grazie!» | sì |
| | "Avviso breve": «Buongiorno {nome}, è arrivato il suo ordine. La aspettiamo alla {negozio}!» | |
| `offerta`, "Offerta", `consenso`, 2 | "Nuove offerte": «Buongiorno {nome}, alla {negozio} ci sono nuove offerte! Le trova nell'immagine. La aspettiamo!» | sì |
| `giornata`, "Giornata speciale", `consenso`, 3 | "Giornata speciale" (preferito), "Controllo dell'udito", "Analisi della pelle": giornate gratuite in negozio, con {data} e invito a prenotare | sì (il primo) |
| `chiusura`, "Chiusura", `consenso_e_ordini`, 4 | "Chiusura straordinaria": «Gentile {nome}, la avvisiamo che la {negozio} resterà chiusa {data}. Ci scusiamo per il disagio.» | sì |
| `altro`, "Altro", `consenso`, 5 | "Messaggio libero": «Buongiorno {nome}, » | sì |

**Funzioni pubbliche di `messaggi.js`:**
- `componiMessaggio(testo, cliente, ordine, opzioni)` → testo finale. `opzioni = { data: "AAAA-MM-GG" o null, conFraseSalva: boolean, conFraseStop: boolean }`. Sostituisce i pezzi e aggiunge le frasi. `ordine` può essere null.
- `deveAvereFraseSalva(cliente)` → boolean (frase attiva e cliente non ancora invitato).
- `scegliMessaggio(chiaveTipo, cliente, ordine, alMandato)` → apre la finestra "Avvisa {nome}":
  1. si scelgono il tipo (fisso a `chiaveTipo` per l'ordine arrivato) e il modello: è già scelto il preferito, e c'è anche "scrivo al momento";
  2. si vede l'anteprima (`anteprima-messaggio`, con l'immagine se c'è) e il testo si può modificare in una textarea;
  3. bottone grande "Apri WhatsApp" (`bottone-whatsapp`) → `copiaImmagineEApriChat(...)`;
  4. poi chiama `alMandato({ testo, modelloId, conFraseSalva })`: chi chiama aggiorna lo stato.

  C'è anche un link "Gestisci i messaggi" che porta a Impostazioni → Messaggi.
- `disegnaGestioneMessaggi(contenitore)` → dentro Impostazioni: tipi e modelli (aggiungi, modifica, elimina, preferito, immagine), bottoni dei pezzi automatici, anteprima.
- `modelliDelTipo(tipoId)`, `tipoDaChiave(chiave)`, `tipoDaId(id)` → aiuti di lettura da `STATO`.

**Funzioni pubbliche di `immagini.js`:**
- `scegliECaricaImmagine(cartella, alCaricata)`: apre la scelta del file. Poi:
  1. controlla i primi byte (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WEBP `RIFF....WEBP`) e la grandezza (≤ 10 MB);
  2. ridisegna su canvas con il lato lungo ≤ 1600 px, in JPEG qualità 0,85 (così spariscono EXIF e GPS);
  3. carica in `immagini/<cartella>/<uuid>.jpg`;
  4. chiama `alCaricata(percorso)`.

  `cartella` è `"modelli"` o `"avvisi"`.
- `mostraImmagine(percorso, elementoImg)`: scarica l'immagine dallo spazio privato e la mette in un `<img>` con un `blob:` URL, usando una piccola memoria per non riscaricarla.
- `preparaImmagine(percorso)`: scarica e converte in PNG in anticipo (memoria), così al click la copia è immediata.
- `copiaImmagineEApriChat(percorso, telefono, testo)`: nello stesso click:
  1. se c'è l'immagine, la copia negli appunti con `navigator.clipboard.write([new ClipboardItem({ "image/png": promessaDelBlob })])`;
  2. chiama subito `apriWhatsApp(telefono, testo)`;
  3. mostra il messaggio «Immagine copiata: nella chat premi Ctrl+V (sul telefono tieni premuto → Incolla), poi Invio».

  Se la copia non è possibile, propone `condividiImmagine`. Restituisce una promessa con `{ aperta: boolean, copiata: boolean }`.
- `condividiImmagine(percorso, testo)`: `navigator.share({ files: [file], text })`, se il telefono lo permette.
- `eliminaImmagine(percorso)`: toglie il file dallo spazio.

## 8. Schede (funzioni pubbliche)
- `ordini.js`:
  - `disegnaOrdini()`;
  - `apriNuovoOrdine(clienteIdFacoltativo)`: si sceglie il cliente o se ne crea uno nuovo con `apriNuovoCliente`, il prodotto con `collegaRicercaProdotti`, poi quantità e note; dopo il salvataggio chiama `registraProdottoUsato`;
  - dalla carta dell'ordine: "Avvisa su WhatsApp" → `scegliMessaggio("ordine_arrivato", cliente, ordine, ...)` → `cambia_stato_ordine(id, "arrivato")` e, se serve, `segna_cliente_invitato`.
- `clienti.js`:
  - `disegnaClienti()`;
  - `apriSchedaCliente(clienteId)`;
  - `apriNuovoCliente(alSalvato)`: `alSalvato(cliente)`; serve anche agli ordini;
  - `clientiTutti()`: async, legge e restituisce tutti i clienti ordinati per nome. Serve ad avvisi e ordini.
- `avvisi.js`: `disegnaAvvisi()`. Ha la coda in corso in cima (se c'è), il bottone "Nuovo avviso" e gli avvisi finiti.
- `impostazioni.js`: `disegnaImpostazioni()`. Le sezioni sono:
  - Negozio;
  - WhatsApp sul PC;
  - Messaggi (`disegnaGestioneMessaggi`);
  - Frasi automatiche;
  - Conservazione dei dati;
  - Copia di sicurezza (`copia_di_tutto` + `scaricaFileJSON`), con il promemoria se `ultima_copia` è più vecchia di 30 giorni;
  - Sicurezza (`esciDaTuttiIDispositivi`);
  - Per il bancone: link a `cartello.html?numero=<cifre>&nome=<nome codificato>` e a `privacy.html?nome=...&telefono=...`, in una nuova scheda con `rel="noopener"`;
  - Informazioni: le fonti dell'elenco dei prodotti lette da `prodotti/info.json`, e la versione.
- `ricerca_prodotti.js`:
  - `collegaRicercaProdotti(input, alScelto)`: mette la tendina dei suggerimenti sotto l'`input`. Usa le frecce, Invio ed Esc. `alScelto({ nome, codice, aMano })`. Se lei scrive un nome che non c'è e va avanti, il prodotto vale come scritto a mano;
  - `registraProdottoUsato(nome, codice, aMano)`: async, chiama la rpc `prodotto_usato`;
  - `caricaElencoProdotti()`: async, la prima volta che serve.

## 9. Elenco dei prodotti (agente 8)
- `prodotti/farmaci.json` e `prodotti/dispositivi.json`: compatti. Il formato lo decide l'agente 8, perché lo legge solo `ricerca_prodotti.js`.
- `prodotti/info.json` (lo legge anche impostazioni.js):
```json
{ "aggiornato": "2026-12-19",
  "fonti": [
    { "nome": "AIFA – Anagrafica dei farmaci (solo senza obbligo di ricetta)", "licenza": "CC BY 4.0", "link": "https://www.aifa.gov.it/open-data", "quanti": 12345 },
    { "nome": "Ministero della Salute – Dispositivi medici (solo da banco)", "licenza": "IODL 2.0", "link": "https://www.dati.salute.gov.it/it/dataset/dispositivi-medici/", "quanti": 23456 }
  ] }
```
- L'obiettivo è stare sotto i 3 MB in tutto. Si caricano con `fetch("prodotti/....json?v=" + data)`.

## 10. Prove, CSP e indirizzi
- Server della pagina nelle prove: `http://127.0.0.1:8767/` (configurazione "parafarmacia" in `C:\Users\giova\.claude\launch.json`).
- Supabase finto per le prove: `http://127.0.0.1:8768` (lo scrivo io nella Fase 2).
- CSP in `<meta http-equiv="Content-Security-Policy">` di `index.html` (agente 2) e delle pagine dell'agente 7:
```
default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self'; img-src 'self' data: blob:; connect-src 'self' http://127.0.0.1:8768 https://*.supabase.co; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; manifest-src 'self'; worker-src 'self'
```
  Alla pubblicazione tolgo `127.0.0.1:8768` e metto l'indirizzo preciso del progetto Supabase.
- Il `<meta name="referrer" content="no-referrer">` va su tutte le pagine.
- Un controllo automatico cerca nei file `innerHTML`, `=>`, `service_role`, `sb_secret` e `confirm(`: deve trovare zero.
