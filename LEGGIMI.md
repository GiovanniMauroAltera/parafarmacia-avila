# Parafarmacia Ávila

L'app per segnare le ordinazioni dei clienti e avvisarli su WhatsApp quando arriva il prodotto.
Serve anche a mandare offerte, chiusure e novità, sempre come chat personali: un cliente alla volta, niente liste broadcast.
Funziona sul PC e sul telefono, con gli stessi dati, ed è gratuita.

Questa guida ha due parti:
- **Per la proprietaria**: come si usa l'app, passo passo.
- **Per chi mantiene l'app**: i file, le prove e come si mette online.

---

# Per la proprietaria

## Cos'è l'app

È una pagina web che si usa come un'app. Ha quattro schede:
- **📦 Ordini**: le ordinazioni dei clienti e il tasto per avvisarli;
- **👥 Clienti**: la rubrica;
- **📣 Avvisi**: offerte, chiusure e altri messaggi da mandare a più clienti;
- **⚙️ Impostazioni**: i dati del negozio, i tuoi messaggi e la sicurezza.

I messaggi partono dal **tuo WhatsApp**. L'app apre la chat del cliente con il testo già scritto e tu premi Invio.
Non manda niente da sola.

I dati stanno in un archivio protetto su internet (Supabase, con i server in Europa).
Per entrare servono la tua password e un codice che cambia ogni 30 secondi.

## La prima volta che entri

1. Apri l'indirizzo dell'app. Te lo dà chi l'ha messa online ed è simile a `https://nome.github.io/avvisi/`.
2. Scrivi la tua **email** e la tua **password**. La password la scegli e la scrivi solo tu: lunga (almeno 12 caratteri), e diversa da quelle che usi altrove.
3. Installa sul telefono l'app gratuita **Google Authenticator** oppure **Microsoft Authenticator**.
4. L'app ti mostra un **codice QR**. Nell'Authenticator premi **+** e poi "Scansiona un codice QR".
   - Se stai usando proprio il telefono e non puoi inquadrare, copia il **codice segreto** che compare sotto il QR e incollalo nell'Authenticator ("Inserisci una chiave di configurazione").
5. Scrivi nell'app il **codice di 6 cifre** che vedi nell'Authenticator. Il codice cambia ogni 30 secondi: se scade, usa quello nuovo.

Da quel momento, su ogni PC o telefono nuovo ti verranno chiesti email, password e codice. Dopo resti dentro e non devi rifarlo ogni volta.

> **Consiglio importante.** Scrivi il codice segreto del punto 4 su un foglio e tienilo in un posto sicuro del negozio (non nel telefono).
> Se perdi il telefono, ti serve per rimettere l'Authenticator su quello nuovo.

**Password dimenticata?** Nella schermata di accesso premi "Password dimenticata?". Ti arriva un'email con un link: lo apri, scrivi il codice di 6 cifre e poi la nuova password.

## Ordini

**Segnare un nuovo ordine**
1. Premi **"Nuovo ordine"**.
2. Scegli il **cliente**: scrivi le prime lettere del nome e toccalo nell'elenco.
   Se è nuovo, premi "Nuovo cliente" e scrivi:
   - il nome (è quello che compare nei messaggi, per esempio "Maria");
   - il telefono (va bene anche senza +39);
   - la casella **"vuole ricevere avvisi e offerte"**, solo se il cliente ti ha detto di sì.
3. Scegli il **prodotto**: scrivi poche lettere (per esempio "tachi") e tocca quello giusto.
   - L'elenco contiene già i farmaci senza ricetta e i dispositivi medici da banco.
   - Se il prodotto non c'è (per esempio un integratore o un cosmetico), scrivilo per intero e vai avanti. L'app se lo ricorda tra **"I miei prodotti"** e la volta dopo te lo propone tra i primi.
4. Metti la **quantità** e, se serve, una **nota**.
5. Premi **Salva**. L'ordine è **In attesa**.

**Quando il prodotto arriva**
1. Sulla carta dell'ordine premi **"Avvisa su WhatsApp"**.
2. È già scelto il tuo messaggio preferito per l'ordine arrivato. Puoi sceglierne un altro, oppure scrivere al momento.
3. Guarda l'**anteprima**: è il messaggio come lo vedrà il cliente, con il suo nome. Puoi ancora ritoccarlo.
4. Premi **"Apri WhatsApp"**: si apre la chat del cliente con il testo già scritto. Se il messaggio ha un'immagine, prima incollala (vedi "Le immagini" più sotto).
5. Premi **Invio** in WhatsApp. Nell'app l'ordine diventa **Arrivato**, con data e ora.

La prima volta che scrivi a un cliente, l'app aggiunge in fondo la frase per salvare il numero in rubrica. Dalla volta dopo non la mette più.

**Quando il cliente lo ritira**, premi **"Ritirato"**. Se l'ordine salta, premi **"Annullato"**.
In cima alla scheda ci sono i filtri per vedere solo gli ordini in attesa, quelli arrivati e così via.

> Nei messaggi è meglio **non scrivere il nome del prodotto**: comparirebbe anche nella notifica sul telefono bloccato del cliente, e un farmaco dice qualcosa sulla sua salute.

## Clienti

- La rubrica ha una **ricerca** in cima.
- Toccando un cliente vedi il telefono, se ha detto sì agli avvisi (e da quando), le note e lo **storico dei suoi ordini**.
- **Se un cliente scrive STOP** o ti dice al banco che non vuole più gli avvisi: apri la sua scheda e togli il consenso. Riceverà solo gli avvisi dei suoi ordini.
- **Se un cliente chiede i suoi dati**: "Scarica i suoi dati" crea un file con tutto quello che c'è su di lui.
- **Se un cliente chiede di essere cancellato**: "Cancella cliente e ordini". Va toccato **due volte**, così non lo fai per sbaglio. Non si può tornare indietro.
- I clienti che non fanno ordini da **24 mesi** vengono cancellati da soli, di notte, con i loro ordini. Il numero di mesi si cambia nelle Impostazioni.

## Avvisi (offerte, chiusure, novità)

**Preparare un avviso**
1. Premi **"Nuovo avviso"**.
2. Scegli il **tipo**: Offerta, Giornata speciale (per esempio il controllo gratuito dell'udito o l'analisi della pelle: c'è già il messaggio pronto, con la data da scegliere e il volantino come immagine), Chiusura, Altro, oppure uno dei tipi che hai creato tu (per esempio "Auguri di Natale").
3. Scegli uno dei tuoi **messaggi** di quel tipo, oppure scrivilo al momento.
4. Se vuoi, aggiungi un'**immagine**, per esempio la foto delle offerte della settimana o il volantino di una giornata. Se la vuoi riusare, salvala come modello.
5. Se il testo contiene la **data** (per esempio "resterà chiusa {data}"), scegli il giorno.
6. Controlla i **destinatari**. Dipendono dal tipo:
   - **Offerta** e i tipi nuovi: solo chi ha detto sì;
   - **Chiusura**: chi ha detto sì, più chi ha un ordine da ritirare (così nessuno trova il negozio chiuso);
   - **"Scelgo io"**: spunti tu i clienti, sempre tra quelli che hanno detto sì.

**Mandarlo: la coda "Invia al prossimo"**
1. Premi **"Invia al prossimo"**: si apre la chat del primo cliente con il messaggio già scritto e il suo nome.
2. Se c'è l'immagine, incollala. Poi premi **Invio** in WhatsApp.
3. Torna all'app e premi di nuovo "Invia al prossimo". E così via fino alla fine.
   - Se a qualcuno non lo vuoi mandare, puoi saltarlo.
   - In fondo a ogni avviso l'app aggiunge da sola la frase per smettere ("Per non ricevere più questi messaggi risponda STOP").

Puoi fermarti quando vuoi: il punto a cui sei arrivata resta salvato. Puoi anche iniziare dal PC e finire dal telefono.
Dopo **40 messaggi nello stesso giorno** l'app ti consiglia di continuare il giorno dopo (vedi "Per non farti bloccare il numero").

## Giornate (udito, pelle e le altre giornate gratuite)

1. Premi **+ Nuova giornata**: scrivi che giornata è (ci sono già i bottoni "Controllo dell'udito", "Analisi della pelle"...), la data, dalle e alle, quanto dura ogni visita e quante persone per ogni orario (di solito 1). Sotto vedi subito gli orari che verranno, per esempio 9:00, 9:20, 9:40.
2. Per farla sapere ai clienti vai in **Avvisi** e usa il tipo **Giornata speciale** (con il volantino come immagine).
3. Quando qualcuno ti risponde "mi prenoto", apri la giornata e premi **+ Prenota** accanto all'orario che vuole: cerchi il cliente (o lo crei con "+ Nuovo cliente") e premi **Prenota**. Un orario pieno non si può prendere due volte.
4. Accanto a ogni prenotato:
   - **Conferma** apre WhatsApp con il messaggio di conferma già scritto (giornata, data e ora);
   - **Promemoria** è per il giorno prima;
   - **Sposta** cambia l'orario, **Togli** libera il posto.
5. Il giorno della giornata compaiono **✓ Presente** e **✗ Assente**, per segnare chi è venuto.
6. Se la giornata salta: **Annulla la giornata** e poi il tasto 💬 accanto a ogni prenotato manda il messaggio "la giornata è annullata".

Le giornate passate da più di 12 mesi si cancellano da sole, con le loro prenotazioni.

## Impostazioni

- **Negozio**: il nome, il numero WhatsApp del negozio (con il prefisso) e gli orari. Il nome e gli orari finiscono nei messaggi.
- **WhatsApp sul PC**: scegli se aprire **WhatsApp Web** (nel browser) oppure l'app **WhatsApp Desktop**, se l'hai installata. Sul telefono si apre sempre l'app WhatsApp.
- **Messaggi**: qui decidi tu tutti i testi.
  - Per ogni tipo puoi **aggiungere, modificare ed eliminare** i messaggi, e segnarne uno come **preferito** (è quello già scelto quando avvisi).
  - Puoi creare **tipi nuovi** (per esempio "Nuovo arrivo" o "Giornata della prevenzione") e scegliere chi li riceve. I cinque tipi di base (Ordine arrivato, Offerta, Giornata speciale, Chiusura, Altro) non si cancellano.
  - Con i bottoni **"+ nome del cliente"**, **"+ nome del negozio"**, **"+ data"** e **"+ orari"** inserisci dei pezzi che l'app riempie da sola. Nel testo si vedono come `{nome}`, `{negozio}`, `{data}` e `{orari}`.
  - C'è anche **"+ prodotto"**, ma ricordati dell'avviso sulla notifica a telefono bloccato.
  - A ogni messaggio puoi attaccare un'**immagine** fissa (per esempio il logo).
  - Sotto c'è sempre l'**anteprima**.
- **Frasi automatiche**: la frase per salvare il numero (si può cambiare o spegnere) e la frase per smettere (si può cambiare, ma va tenuta: serve per la privacy).
- **Conservazione dei dati**: dopo quanti mesi senza ordini un cliente viene cancellato (di solito 24). Se lo cambi, ristampa l'informativa privacy con il numero nuovo.
- **Copia di sicurezza**: vedi più sotto.
- **Sicurezza**: "Esci da tutti i dispositivi".
- **Per il bancone**: il cartello con il QR e l'informativa privacy da stampare (vedi più sotto).
- **Informazioni**: da dove viene l'elenco dei prodotti e la versione dell'app.

## Le immagini nei messaggi

Il link di WhatsApp può portare solo il testo, non le foto. Per questo, quando premi "Apri WhatsApp" o "Invia al prossimo", l'app **copia l'immagine** e tu la incolli nella chat:

- **Sul PC**: nella chat premi **Ctrl+V**. Compare l'anteprima dell'immagine: controlla che partano sia l'immagine sia il testo, poi premi **Invio**.
- **Sul telefono**: **tieni premuto** nella casella del messaggio, scegli **"Incolla"** e poi premi Invio.
- **Se sul telefono "Incolla" non funziona**: usa il tasto **"Condividi"** dell'app, scegli WhatsApp, cerca il cliente e premi Invia.

Le immagini vengono rimpicciolite da sole e ripulite dai dati della foto (per esempio la posizione GPS) prima di essere salvate.

## Per non farti bloccare il numero da WhatsApp

WhatsApp blocca i numeri che sembrano mandare pubblicità a sconosciuti. Per stare tranquilla:
- **Scrivi solo a chi ti ha detto di sì.** Le offerte l'app le manda già solo a loro.
- **Non più di circa 40 messaggi al giorno.** Se i clienti sono di più, continua il giorno dopo: la coda resta salvata.
- **Metti il cartello con il QR sul bancone.** Così è il cliente a scriverti per primo, e per WhatsApp siete due persone che si conoscono.
- **Chiedi di salvare il tuo numero in rubrica.** La frase automatica lo fa per te al primo messaggio.
- **Se qualcuno risponde STOP, togli subito il consenso** dalla sua scheda.
- Per il numero del negozio conviene **WhatsApp Business** (gratis): ha il profilo del negozio con indirizzo e orari.

## Se perdi il telefono (o te lo rubano)

1. Dal PC: **Impostazioni → Sicurezza → "Esci da tutti i dispositivi"**. L'app si chiude su tutti i telefoni e i PC.
2. **Cambia la password**: alla schermata di accesso premi "Password dimenticata?" e scegline una nuova.
3. Sul telefono nuovo **rimetti l'Authenticator** con il codice segreto che hai segnato sul foglio.
   Se non ce l'hai, chiedi a chi mantiene l'app di azzerare la verifica in due passaggi del tuo account: al primo accesso la riattivi con un QR nuovo.
4. Per **WhatsApp**: chiedi al tuo operatore una SIM nuova con lo stesso numero e attiva WhatsApp sul telefono nuovo. Sul telefono perso WhatsApp si scollega da solo.

## Copia di sicurezza, una volta al mese

Il piano gratuito di Supabase non fa le copie da solo. Una volta al mese:
1. **Impostazioni → Copia di sicurezza → "Scarica copia di tutto"**. Si scarica un file `.json`.
2. Spostalo in un posto sicuro, per esempio una chiavetta USB tenuta nel cassetto.
3. **Tieni solo le ultime 3 copie** e cancella quelle più vecchie: contengono i dati dei clienti.

Il file **non va mandato per email** e non va caricato su nessun sito.
Le immagini dei messaggi non sono nella copia: se ci tieni, tienine una copia sul PC.
Se sono passati più di 30 giorni dall'ultima copia, l'app te lo ricorda.

## Installare l'app sul telefono e sul PC

**Android (Chrome)**
1. Apri l'indirizzo dell'app in Chrome.
2. Tocca **⋮** in alto a destra.
3. Tocca **"Aggiungi a schermata Home"** oppure **"Installa app"**.

**iPhone (Safari)**
1. Apri l'indirizzo dell'app in **Safari** (non in un'altra app).
2. Tocca **Condividi** (il quadrato con la freccia in su).
3. Tocca **"Aggiungi alla schermata Home"**.

**PC (Chrome o Edge)**
1. Apri l'indirizzo dell'app.
2. Nella barra dell'indirizzo, a destra, compare l'icona **"Installa"**. Se non c'è, cerca "Installa" nel menu **⋮** (Chrome) o **…** (Edge).
3. L'app avrà la sua icona, sul desktop e nel menu Start.

## Il cartello per il bancone e l'informativa privacy

Da **Impostazioni → Per il bancone**:
- **Cartello**: un foglio A4 con il QR. Il cliente lo inquadra, gli si apre WhatsApp con il messaggio "Ciao, vorrei ricevere i vostri avvisi" e preme Invia.
  - Premi "Stampa".
  - Se i colori non escono, nella finestra di stampa spunta "Grafica di sfondo".
- **Informativa privacy**: il testo che spiega ai clienti come usi i loro dati, più il modulo di consenso da far firmare (due copie per foglio, da tagliare).
  - Completa l'indirizzo e la partita IVA.
  - **Prima di usarla falla controllare**, per esempio dal commercialista o dall'associazione di categoria.
  - Tieni l'informativa al banco e conserva i moduli firmati in un raccoglitore.

---

# Per chi mantiene l'app

## I file

| File | A cosa serve |
|---|---|
| `index.html` | la pagina dell'app (struttura, CSP, ordine degli script) |
| `stile.css` | la grafica dell'app, bianco e verde erba |
| `manifest.json`, `logo.png`, `icona-*.png`, `favicon.ico` | il logo della parafarmacia e le icone per installare l'app sul telefono e sul PC |
| `configurazione.js` | indirizzo di Supabase, chiave pubblica e indirizzo del sito |
| `comune.js` | funzioni comuni: elementi della pagina, telefoni, date, link WhatsApp, doppio tocco, aggiornamenti |
| `accesso.js` | accesso, codice a 6 cifre, "Esci da tutti i dispositivi", avvio dell'app |
| `ordini.js`, `clienti.js` | schede Ordini e Clienti |
| `avvisi.js` | scheda Avvisi, con la coda "Invia al prossimo" |
| `messaggi.js` | tipi e modelli dei messaggi, pezzi automatici, finestra "scegli il messaggio" |
| `immagini.js` | caricamento, pulizia e copia delle immagini |
| `impostazioni.js` | scheda Impostazioni |
| `ricerca_prodotti.js` | suggerimenti dei prodotti e "I miei prodotti" |
| `prodotti/` | l'elenco dei prodotti già pronto (`farmaci.json`, `dispositivi.json`, `info.json`) |
| `prepara_elenco_prodotti.py` | scarica i file ufficiali di AIFA e del Ministero e prepara `prodotti/` |
| `cartello.html`, `cartello.js` | il cartello A4 con il QR per il bancone |
| `privacy.html`, `privacy.js` | l'informativa privacy e il modulo di consenso da stampare |
| `stampa.css` | lo stile del cartello e dell'informativa |
| `qr.js` | la libreria dei QR code (copiata, vedi più sotto) |
| `database.sql` | il database: tabelle, regole di sicurezza, funzioni, pulizia automatica |
| `prove/` | Supabase finto per le prove, prove del database e controllo delle regole del codice |
| `.github/workflows/sveglia-supabase.yml` | tiene sveglio Supabase gratuito |
| `.github/workflows/aggiorna-prodotti.yml` | aggiorna l'elenco dei prodotti una volta al mese |
| `accordi.md` | il "contratto" tra le parti dell'app: nomi, tabelle, funzioni, classi |

`cartello.html` e `privacy.html` funzionano da sole: non serve l'accesso e non usano Supabase.
Leggono i dati del negozio dall'indirizzo, per esempio `cartello.html?numero=393331234567&nome=Parafarmacia%20Rossi` e `privacy.html?nome=...&telefono=...`.
L'informativa accetta anche `indirizzo`, `piva` e `mesi` (i mesi di conservazione, 24 se mancano). Tutti i valori sono controllati e mostrati solo come testo.

## Provare in locale

1. La prima volta: `cd prove` e poi `npm install`.
2. Avvia il **Supabase finto** (porta 8768), dalla cartella `prove`: `node finto_supabase.js`. Gli utenti di prova e la variabile `PASSWORD_PROVA` sono spiegati in cima al file.
3. Avvia la **pagina** (porta 8767), dalla cartella dell'app: `python -m http.server 8767 --bind 127.0.0.1`. Poi apri `http://127.0.0.1:8767/`.
4. **Prove del database**: dalla cartella `prove`, `npm run prove`.
5. **Controllo delle regole del codice**: `node prove/controllo_regole.js`. Deve rispondere "Nessun problema trovato".

## Mettere l'app online

### Supabase
1. Crea l'account Supabase **della parafarmacia**, con l'email del negozio. Poi "New project":
   - un nome;
   - una password del database (da segnare in un posto sicuro: all'app non serve);
   - la regione **Central EU (Frankfurt)**.
2. Prima di eseguire `database.sql`, controlla che sia la versione giusta con `sha256sum database.sql`. Poi: **SQL Editor → New query**, incolla tutto il file e premi **Run**.
3. Controlla che la pulizia automatica notturna sia attiva: in **Integrations → Cron** (o **Database → Extensions → pg_cron**) deve esserci il lavoro che chiama `pulizia_automatica` alle 3:30.
4. **Authentication → Sign In / Providers**: spegni **"Allow new users to sign up"**. L'accesso con email resta acceso.
5. **Authentication → Multi-Factor**: controlla che **TOTP (App Authenticator)** sia attivo.
6. **Authentication → URL Configuration**:
   - **Site URL**: l'indirizzo del sito, per esempio `https://nomeutente.github.io/avvisi/`;
   - **Redirect URLs**: aggiungi lo stesso indirizzo. Serve per il link dell'email "Password dimenticata?".
7. **Authentication → Users → Add user → Create new user**: l'email della proprietaria, con **"Auto Confirm User"** spuntato. **La password la scrive lei**, alla tastiera.
8. Aggiungila allo staff. Nello **SQL Editor**:
   ```sql
   insert into public.staff (user_id, nome)
   select id, 'Titolare' from auth.users where email = 'email-della-proprietaria@esempio.it';
   ```
9. In **Project Settings → API Keys** copia la **Project URL** e la chiave **publishable** (inizia con `sb_publishable_`).

### Il sito
1. In `configurazione.js` scrivi:
   - `indirizzoSupabase`: `https://<codice-progetto>.supabase.co`;
   - `chiavePubblica`: la chiave publishable;
   - `indirizzoSito`: l'indirizzo di GitHub Pages.
2. Nella CSP (`<meta http-equiv="Content-Security-Policy">`) di **index.html** sostituisci `http://127.0.0.1:8768 https://*.supabase.co` con l'indirizzo preciso `https://<codice-progetto>.supabase.co`. cartello.html e privacy.html non parlano con Supabase: la loro CSP è già più stretta e non va toccata.
3. Crea un repository **pubblico** su GitHub e carica i file. Non vanno caricati `node_modules`, i file scaricati per l'elenco dei prodotti e le copie di sicurezza (il `.gitignore` copre i primi due).
4. **Settings → Pages**: "Deploy from a branch", ramo `main`, cartella `/ (root)`. Dopo un minuto il sito è a `https://nomeutente.github.io/nome-repo/`.
5. **La sveglia.** Supabase gratuito mette in pausa i progetti fermi da una settimana (per esempio se il negozio chiude per ferie).
   - In `.github/workflows/sveglia-supabase.yml` sostituisci i segnaposto con la Project URL e la chiave publishable: sono dati pubblici.
   - Poi in **Actions** lancia una volta il lavoro a mano ("Run workflow") e controlla che risponda 200.
6. **L'elenco dei prodotti.**
   - Lascia **Settings → Actions → General → Workflow permissions** su "Read": il lavoro mensile chiede da solo il permesso di scrivere, solo per sé.
   - Poi lancia una volta `aggiorna-prodotti` a mano da **Actions** e controlla che finisca bene (dal PC di prova Python veniva bloccato dal sito del Ministero: su GitHub va verificato).
   - GitHub spegne i lavori programmati dopo 60 giorni senza modifiche nel repository: se succede, riattivali da **Actions**.
7. La proprietaria entra, attiva l'Authenticator e prova un avviso **con un'immagine** verso il tuo numero, sia dal PC sia dal telefono.

## La regola del `?v=`

I browser tengono in memoria i file per non riscaricarli. Per questo ogni `<script src>` e `<link href>` dei nostri file ha `?v=1` in fondo.
**Ogni volta che cambi un file `.js` o `.css`, alza quel numero** (`?v=2`, `?v=3`...) nella pagina che lo carica:
- in `index.html` per i file dell'app;
- in `cartello.html` e `privacy.html` per `qr.js`, `cartello.js`, `privacy.js` e `stampa.css`.

Così il telefono e il PC della proprietaria prendono subito la versione nuova. L'app controlla da sola se sul sito c'è una pagina più nuova e si ricarica, ma mai mentre lei sta scrivendo.

## L'elenco dei prodotti

- Sta in `prodotti/` ed è fatto con dati pubblici:
  - i **farmaci senza obbligo di ricetta** dall'Anagrafica dei farmaci di **AIFA** (licenza CC BY 4.0);
  - i **dispositivi medici da banco** dalla banca dati del **Ministero della Salute** (licenza IODL 2.0).
- Le fonti sono citate in Impostazioni → Informazioni, come chiedono le licenze.
- **Si aggiorna da solo una volta al mese** con `.github/workflows/aggiorna-prodotti.yml`, che lancia `prepara_elenco_prodotti.py` e salva i file nuovi.
- Si può anche lanciare a mano, dal PC, con `python prepara_elenco_prodotti.py`: le istruzioni sono in cima al file.
- Gli integratori e i cosmetici non ci sono, perché non esiste un elenco ufficiale gratuito scaricabile. Li aggiunge la proprietaria, e finiscono in "I miei prodotti" (nel database).

## Le regole del codice

Chi mantiene l'app sa programmare a livello base, quindi il codice resta semplice (i dettagli sono in `accordi.md`, §1):
- funzioni con un nome (`function nome() {}`), cicli `for` e `if` normali;
- niente funzioni freccia, niente `map`, `filter`, `reduce`, `forEach`, `find`, `some`, `every`, niente operatore ternario, destructuring, spread o classi. In Python: niente comprehension, `lambda`, `any`, `all`, `map`, `next`;
- commenti e nomi in italiano;
- le funzioni interne di un file iniziano con il nome del file (per esempio `ordiniCreaCarta`, `cartelloDisegnaQR`);
- mai `confirm`, `alert` o `prompt`: per confermare si usa il doppio tocco (`confermaConDoppioTocco`);
- la pagina si costruisce con `crea()` e `textContent`, **mai incollando pezzi di HTML** con dentro dei dati;
- niente stili o script scritti dentro l'HTML (niente `style="..."`, `onclick=...` o `<script>` senza `src`): la CSP li blocca. Gli eventi si collegano con `addEventListener`;
- colori sempre chiari (`color-scheme: light only`).

`node prove/controllo_regole.js` controlla da solo buona parte di queste regole.

**`qr.js` è l'unica eccezione.** È la libreria qrcode-generator 1.4.4 di Kazuhiko Arase (licenza MIT), copiata così com'è dal registro npm.
- Non va riscritta né "sistemata".
- In cima c'è un commento con la fonte e l'impronta. Per ricontrollarla, da Git Bash: `tail -n +52 qr.js | sha256sum` deve dare `18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780`.

## Cosa NON fare

- **Mai la chiave segreta di Supabase nel sito**, nel repository o nei workflow. È quella che si chiama *service\_role* o che inizia con *sb\_secret\_*: apre tutto il database. Nel sito va solo la chiave **publishable**.
- Mai riaccendere **"Allow new users to sign up"**.
- Mai spegnere RLS, togliere regole da `database.sql` o dare permessi al ruolo `anon`.
- Mai togliere la CSP o caricare script da altri siti senza l'impronta (`integrity`).
- Mai caricare nel repository le **copie di sicurezza** o altri file con i dati dei clienti.
- Mai provare l'app con i dati veri dei clienti sul Supabase finto o sul PC di prova.
- Mai modificare `qr.js`.

## Libreria di Supabase

`supabase-2.120.0.js` è la libreria ufficiale `@supabase/supabase-js` versione 2.120.0 (file `dist/umd/supabase.js` del pacchetto npm), copiata così com'è. Sta nel sito invece che su jsDelivr: in questo modo la CSP accetta script solo dal sito stesso. `index.html` la controlla con l'impronta `sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV`. Per aggiornarla: scaricare la versione nuova, rifare l'impronta e cambiare nome del file e impronta in `index.html`.
