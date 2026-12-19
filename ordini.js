// ordini.js — scheda "Ordini"
//
// Qui la proprietaria vede le ordinazioni dei clienti:
// - le pillole "In attesa", "Arrivati", "Ritirati", "Tutti" per filtrare;
// - la ricerca per cliente, telefono o prodotto;
// - le carte degli ordini, con i bottoni giusti per ogni stato;
// - il modulo per segnare un ordine nuovo o per modificarne uno;
// - il tasto "Avvisa su WhatsApp", che apre la finestra dei messaggi.
//
// Usa le funzioni comuni di comune.js (crea, creaBottone, apriFinestra, db...),
// scegliMessaggio di messaggi.js, collegaRicercaProdotti e registraProdottoUsato
// di ricerca_prodotti.js e, da clienti.js: clientiTutti, apriNuovoCliente,
// apriSchedaCliente, clientiNomeCompleto e le due funzioni della ricerca
// (clientiPagliaio e clientiParoleTrovate), così la ricerca funziona uguale
// nelle due schede.


// ---------- Variabili del file ----------

// Il filtro scelto: "in_attesa", "arrivato", "ritirato" oppure "tutti".
// Resta lo stesso anche quando la scheda si ridisegna da sola.
var ordiniFiltroScelto = "in_attesa";

// Il testo scritto nella ricerca (resta anche lui tra un ridisegno e l'altro)
var ordiniTestoCerca = "";

// Quanti ordini chiusi (ritirati e annullati) leggiamo al massimo.
// Quelli più vecchi si vedono comunque nella scheda di ogni cliente.
var ordiniLimiteChiusi = 300;

// Gli ultimi dati letti dal database:
// { ordini: [...], clienti: { id: cliente }, chiusiTroppi: true/false }
var ordiniDati = null;

// Ogni disegno ha un numero: se ne parte uno nuovo mentre il vecchio
// aspetta ancora il database, il vecchio si ferma
var ordiniNumeroDisegno = 0;

// Dove stanno le pillole dei filtri e le carte: mentre lei scrive nella
// ricerca ridisegniamo solo questi due pezzi, così il cursore resta nel campo
var ordiniContenitoreFiltri = null;
var ordiniContenitoreElenco = null;

// Come si chiamano gli stati nell'app
var ordiniNomiStati = {
  in_attesa: "In attesa",
  arrivato: "Arrivato",
  ritirato: "Ritirato",
  annullato: "Annullato"
};


// ---------- Disegno della scheda ----------

// Disegna tutta la scheda Ordini dentro #scheda-ordini.
// La chiamano mostraScheda("ordini") e ricaricaSchedaAttuale() (ogni minuto).
async function disegnaOrdini() {
  const sezione = document.getElementById("scheda-ordini");
  if (!sezione) {
    return;
  }
  ordiniNumeroDisegno = ordiniNumeroDisegno + 1;
  const numero = ordiniNumeroDisegno;

  // La prima volta la scheda è vuota: scriviamo che stiamo caricando
  if (sezione.childElementCount === 0) {
    sezione.appendChild(crea("p", "vuoto", "Carico gli ordini..."));
  }

  const dati = await ordiniCarica();

  // Nel frattempo è partito un disegno più nuovo: lasciamo fare a lui
  if (numero !== ordiniNumeroDisegno) {
    return;
  }
  if (dati === null) {
    ordiniMostraErroreCaricamento(sezione);
    return;
  }
  ordiniDati = dati;

  // Ricostruiamo tutto in un colpo solo
  svuota(sezione);
  sezione.appendChild(ordiniCreaBarra());
  ordiniContenitoreFiltri = crea("div", "filtri");
  ordiniContenitoreFiltri.setAttribute("role", "group");
  ordiniContenitoreFiltri.setAttribute("aria-label", "Filtra gli ordini");
  sezione.appendChild(ordiniContenitoreFiltri);
  ordiniContenitoreElenco = crea("div", "elenco");
  sezione.appendChild(ordiniContenitoreElenco);
  ordiniDisegnaElenco();
}

// Legge dal database i clienti, gli ordini aperti (tutti) e gli ultimi
// ordini chiusi. Restituisce null se qualcosa non va.
async function ordiniCarica() {
  const clienti = await clientiTutti();

  const aperti = await db().from("ordini").select("*")
    .in("stato", ["in_attesa", "arrivato"])
    .order("creato", { ascending: true });
  if (controllaErrore(aperti, "Non riesco a leggere gli ordini. Controlla la connessione e riprova.")) {
    return null;
  }
  const chiusi = await db().from("ordini").select("*")
    .in("stato", ["ritirato", "annullato"])
    .order("aggiornato", { ascending: false })
    .limit(ordiniLimiteChiusi);
  if (controllaErrore(chiusi, "Non riesco a leggere gli ordini. Controlla la connessione e riprova.")) {
    return null;
  }

  const ordini = [];
  const righeAperte = aperti.data || [];
  const righeChiuse = chiusi.data || [];
  for (let i = 0; i < righeAperte.length; i++) {
    ordini.push(righeAperte[i]);
  }
  for (let i = 0; i < righeChiuse.length; i++) {
    ordini.push(righeChiuse[i]);
  }

  // Ci sono ordini ma nessun cliente: vuol dire che la lettura dei clienti
  // non è andata (il messaggio d'errore l'ha già mostrato clientiTutti)
  if (ordini.length > 0 && clienti.length === 0) {
    return null;
  }

  // I clienti in un "dizionario": dall'id si arriva subito al cliente
  const mappa = {};
  for (let i = 0; i < clienti.length; i++) {
    mappa[clienti[i].id] = clienti[i];
  }

  return {
    ordini: ordini,
    clienti: mappa,
    chiusiTroppi: righeChiuse.length >= ordiniLimiteChiusi
  };
}

// Se il database non risponde: la prima volta mostriamo un riquadro con
// "Riprova"; le altre volte lasciamo sullo schermo gli ordini di prima
// (il messaggio d'errore l'ha già mostrato controllaErrore)
function ordiniMostraErroreCaricamento(sezione) {
  if (ordiniDati !== null) {
    return;
  }
  svuota(sezione);
  const riquadro = crea("div", "riquadro-errore");
  riquadro.appendChild(ordiniParagrafo("Non riesco a leggere gli ordini. Controlla la connessione a internet."));
  riquadro.appendChild(creaBottone("Riprova", "bottone-principale", function () {
    disegnaOrdini();
  }));
  sezione.appendChild(riquadro);
}

// La riga in cima: titolo, "+ Nuovo ordine" e ricerca
function ordiniCreaBarra() {
  const barra = crea("div", "barra-strumenti");
  barra.appendChild(crea("h2", "titolo-scheda", "Ordini"));
  barra.appendChild(creaBottone("+ Nuovo ordine", "bottone-principale", function () {
    apriNuovoOrdine();
  }));

  const cerca = crea("input", "campo-cerca");
  cerca.type = "search";
  cerca.placeholder = "Cerca cliente, telefono o prodotto";
  cerca.setAttribute("aria-label", "Cerca negli ordini");
  cerca.setAttribute("autocomplete", "off");
  cerca.value = ordiniTestoCerca;
  cerca.addEventListener("input", function () {
    ordiniTestoCerca = cerca.value;
    ordiniDisegnaElenco();
  });
  barra.appendChild(cerca);
  return barra;
}

// Ridisegna le pillole dei filtri e le carte (senza rileggere il database)
function ordiniDisegnaElenco() {
  if (ordiniDati === null || ordiniContenitoreElenco === null) {
    return;
  }

  // 1. Gli ordini che vanno bene con la ricerca, e quanti per ogni stato
  const trovati = [];
  let quantiInAttesa = 0;
  let quantiArrivati = 0;
  let quantiRitirati = 0;
  for (let i = 0; i < ordiniDati.ordini.length; i++) {
    const ordine = ordiniDati.ordini[i];
    if (ordiniCorrisponde(ordine, ordiniClienteDi(ordine), ordiniTestoCerca)) {
      trovati.push(ordine);
      if (ordine.stato === "in_attesa") {
        quantiInAttesa = quantiInAttesa + 1;
      } else if (ordine.stato === "arrivato") {
        quantiArrivati = quantiArrivati + 1;
      } else if (ordine.stato === "ritirato") {
        quantiRitirati = quantiRitirati + 1;
      }
    }
  }

  // 2. Le pillole dei filtri, con i numeri ("+" se i chiusi sono di più)
  let piu = "";
  if (ordiniDati.chiusiTroppi) {
    piu = "+";
  }
  svuota(ordiniContenitoreFiltri);
  ordiniAggiungiFiltro("in_attesa", "In attesa", String(quantiInAttesa));
  ordiniAggiungiFiltro("arrivato", "Arrivati", String(quantiArrivati));
  ordiniAggiungiFiltro("ritirato", "Ritirati", quantiRitirati + piu);
  ordiniAggiungiFiltro("tutti", "Tutti", trovati.length + piu);

  // 3. Solo quelli del filtro scelto, nell'ordine giusto
  const daMostrare = [];
  for (let i = 0; i < trovati.length; i++) {
    if (ordiniFiltroScelto === "tutti" || trovati[i].stato === ordiniFiltroScelto) {
      daMostrare.push(trovati[i]);
    }
  }
  daMostrare.sort(ordiniConfronta);

  // 4. Le carte
  svuota(ordiniContenitoreElenco);
  if (daMostrare.length === 0) {
    ordiniContenitoreElenco.appendChild(crea("p", "vuoto", ordiniTestoVuoto()));
  }
  for (let i = 0; i < daMostrare.length; i++) {
    ordiniContenitoreElenco.appendChild(ordiniCreaCarta(daMostrare[i], ordiniClienteDi(daMostrare[i])));
  }

  // 5. Se gli ordini chiusi sono tanti, diciamo che qui ci sono solo i più recenti
  if (ordiniDati.chiusiTroppi && (ordiniFiltroScelto === "ritirato" || ordiniFiltroScelto === "tutti")) {
    ordiniContenitoreElenco.appendChild(crea("p", "campo-aiuto",
      "Qui vedi solo gli ultimi " + ordiniLimiteChiusi + " ordini ritirati o annullati. " +
      "Quelli più vecchi li trovi nella scheda di ogni cliente."));
  }
}

// Aggiunge una pillola del filtro, per esempio "In attesa (3)"
function ordiniAggiungiFiltro(valore, etichetta, numero) {
  const pillola = crea("button", "filtro", etichetta + " (" + numero + ")");
  pillola.type = "button";
  if (ordiniFiltroScelto === valore) {
    pillola.classList.add("attivo");
    pillola.setAttribute("aria-pressed", "true");
  } else {
    pillola.setAttribute("aria-pressed", "false");
  }
  pillola.addEventListener("click", function () {
    ordiniFiltroScelto = valore;
    ordiniDisegnaElenco();
    // la pillola è stata ricreata: rimettiamo il fuoco su quella scelta
    const attiva = ordiniContenitoreFiltri.querySelector(".filtro.attivo");
    if (attiva) {
      attiva.focus();
    }
  });
  ordiniContenitoreFiltri.appendChild(pillola);
}

// Il testo quando non c'è nessun ordine da mostrare
function ordiniTestoVuoto() {
  const cercato = ordiniTestoCerca.trim();
  if (cercato !== "") {
    return "Nessun ordine trovato per “" + cercato + "”.";
  }
  if (ordiniFiltroScelto === "in_attesa") {
    return "Nessun ordine in attesa. Quando un cliente ti chiede un prodotto, premi “+ Nuovo ordine”.";
  }
  if (ordiniFiltroScelto === "arrivato") {
    return "Nessun ordine arrivato da ritirare.";
  }
  if (ordiniFiltroScelto === "ritirato") {
    return "Nessun ordine ritirato.";
  }
  return "Ancora nessun ordine. Premi “+ Nuovo ordine” per segnare il primo.";
}


// ---------- Ricerca e ordinamento ----------

// Il cliente di un ordine, oppure null se non c'è più
function ordiniClienteDi(ordine) {
  const cliente = ordiniDati.clienti[ordine.cliente_id];
  if (cliente) {
    return cliente;
  }
  return null;
}

// true se l'ordine va bene con il testo cercato.
// Si cerca nel prodotto e nel nome, cognome e telefono del cliente.
function ordiniCorrisponde(ordine, cliente, testo) {
  if (testo.trim() === "") {
    return true;
  }
  let pagliaio = normalizzaTesto(ordine.prodotto);
  if (cliente !== null) {
    pagliaio = pagliaio + " " + clientiPagliaio(cliente);
  }
  return clientiParoleTrovate(testo, pagliaio);
}

// Per ordinare le carte:
// - prima gli "in attesa", dal più vecchio;
// - poi gli "arrivati", dal più vecchio avviso (così si vede chi non è ancora passato);
// - poi i "ritirati", dal più recente;
// - infine gli "annullati", dal più recente.
function ordiniConfronta(a, b) {
  const gruppoA = ordiniGruppo(a.stato);
  const gruppoB = ordiniGruppo(b.stato);
  if (gruppoA !== gruppoB) {
    return gruppoA - gruppoB;
  }
  const tempoA = ordiniTempoPerOrdinare(a);
  const tempoB = ordiniTempoPerOrdinare(b);
  if (a.stato === "in_attesa" || a.stato === "arrivato") {
    return tempoA - tempoB;
  }
  return tempoB - tempoA;
}

// La posizione del gruppo di uno stato
function ordiniGruppo(stato) {
  if (stato === "in_attesa") {
    return 0;
  }
  if (stato === "arrivato") {
    return 1;
  }
  if (stato === "ritirato") {
    return 2;
  }
  return 3;
}

// La data che conta per ordinare un ordine, in millisecondi
function ordiniTempoPerOrdinare(ordine) {
  let valore = ordine.creato;
  if (ordine.stato === "arrivato" && ordine.avvisato_il) {
    valore = ordine.avvisato_il;
  } else if (ordine.stato === "ritirato" && ordine.ritirato_il) {
    valore = ordine.ritirato_il;
  } else if (ordine.stato === "annullato" && ordine.aggiornato) {
    valore = ordine.aggiornato;
  }
  return ordiniTempo(valore);
}

// Una data del database in millisecondi (0 se manca)
function ordiniTempo(valore) {
  if (!valore) {
    return 0;
  }
  const tempo = new Date(valore).getTime();
  if (isNaN(tempo)) {
    return 0;
  }
  return tempo;
}

// Quanti giorni di calendario sono passati da una data a oggi
function ordiniGiorniPassati(valore) {
  const allora = new Date(valore);
  allora.setHours(0, 0, 0, 0);
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  return Math.round((oggi.getTime() - allora.getTime()) / 86400000);
}

// "oggi", "ieri" oppure "da 5 giorni"
function ordiniDaQuanto(valore) {
  const giorni = ordiniGiorniPassati(valore);
  if (giorni <= 0) {
    return "oggi";
  }
  if (giorni === 1) {
    return "ieri";
  }
  return "da " + giorni + " giorni";
}


// ---------- Carte degli ordini ----------

// Un paragrafo con del testo (sempre come testo, mai come HTML)
function ordiniParagrafo(testo) {
  const paragrafo = crea("p");
  paragrafo.textContent = testo;
  return paragrafo;
}

// Il nome del cliente da mostrare sulla carta
function ordiniNomeCliente(cliente) {
  if (cliente === null) {
    return "Cliente non trovato";
  }
  return clientiNomeCompleto(cliente);
}

// La pillola colorata dello stato (la usa anche la scheda del cliente)
function ordiniCreaEtichettaStato(stato) {
  let testo = ordiniNomiStati[stato];
  if (!testo) {
    testo = stato;
  }
  const etichetta = crea("span", "etichetta-stato", testo);
  etichetta.classList.add("stato-" + stato);
  return etichetta;
}

// La carta di un ordine
function ordiniCreaCarta(ordine, cliente) {
  const carta = crea("div", "carta");

  // In alto: chi l'ha ordinato e lo stato
  const titolo = crea("div", "carta-titolo");
  const nome = crea("span");
  nome.textContent = ordiniNomeCliente(cliente);
  titolo.appendChild(nome);
  titolo.appendChild(document.createTextNode(" "));
  titolo.appendChild(ordiniCreaEtichettaStato(ordine.stato));
  carta.appendChild(titolo);

  if (cliente !== null) {
    carta.appendChild(crea("p", "carta-sotto", telefonoLeggibile(cliente.telefono)));
  }

  // Il prodotto con la quantità
  carta.appendChild(ordiniParagrafo(ordine.prodotto + " × " + ordine.quantita));

  if (ordine.note) {
    carta.appendChild(crea("p", "carta-sotto", "Note: " + ordine.note));
  }

  // Le date
  let quando = "Ordinato il " + formattaDataOra(ordine.creato);
  if (ordine.stato === "in_attesa") {
    quando = quando + " (" + ordiniDaQuanto(ordine.creato) + ")";
  }
  carta.appendChild(crea("p", "carta-sotto", quando));
  if (ordine.stato === "arrivato" && ordine.avvisato_il) {
    carta.appendChild(crea("p", "carta-sotto",
      "Avvisato il " + formattaDataOra(ordine.avvisato_il) + " (" + ordiniDaQuanto(ordine.avvisato_il) + ")"));
  }
  if (ordine.stato === "ritirato" && ordine.ritirato_il) {
    carta.appendChild(crea("p", "carta-sotto", "Ritirato il " + formattaDataOra(ordine.ritirato_il)));
  }
  if (ordine.stato === "annullato" && ordine.aggiornato) {
    carta.appendChild(crea("p", "carta-sotto", "Annullato il " + formattaDataOra(ordine.aggiornato)));
  }

  carta.appendChild(ordiniCreaAzioni(ordine));
  return carta;
}

// I bottoni della carta, diversi per ogni stato
function ordiniCreaAzioni(ordine) {
  const azioni = crea("div", "carta-azioni");
  if (ordine.stato === "in_attesa") {
    const avvisa = creaBottone("Avvisa su WhatsApp", "bottone-whatsapp", function () {
      ordiniAvvisa(ordine, avvisa);
    });
    azioni.appendChild(avvisa);
    azioni.appendChild(ordiniBottoneModifica(ordine));
    azioni.appendChild(ordiniBottoneAnnulla(ordine));
  } else if (ordine.stato === "arrivato") {
    const ritirato = creaBottone("✓ Ritirato", "bottone-principale", function () {
      ordiniCambiaStato(ordine, "ritirato", ritirato);
    });
    azioni.appendChild(ritirato);
    const ancora = creaBottone("Avvisa di nuovo", "bottone-whatsapp", function () {
      ordiniAvvisa(ordine, ancora);
    });
    azioni.appendChild(ancora);
    azioni.appendChild(ordiniBottoneModifica(ordine));
    // Se il cliente non passa più, l'ordine arrivato si può annullare
    azioni.appendChild(ordiniBottoneAnnulla(ordine));
  } else {
    azioni.appendChild(ordiniBottoneRiapri(ordine));
  }
  return azioni;
}

// Bottone "Modifica": apre il modulo con i dati dell'ordine
function ordiniBottoneModifica(ordine) {
  const bottone = creaBottone("Modifica", "bottone-secondario", function () {
    ordiniApriModulo(ordine, ordine.cliente_id, null);
  });
  bottone.classList.add("bottone-piccolo");
  return bottone;
}

// Bottone "Annulla" (va toccato due volte)
function ordiniBottoneAnnulla(ordine) {
  const bottone = creaBottone("Annulla", "bottone-secondario", function () {
    if (!confermaConDoppioTocco(bottone, "Tocca ancora per annullare",
      "L'ordine finisce tra gli annullati: lo ritrovi in “Tutti” e lo puoi riaprire.")) {
      return;
    }
    ordiniCambiaStato(ordine, "annullato", bottone);
  });
  bottone.classList.add("bottone-piccolo");
  return bottone;
}

// Bottone "Riapri" per i ritirati e gli annullati (va toccato due volte)
function ordiniBottoneRiapri(ordine) {
  // se il cliente era già stato avvisato, l'ordine torna tra gli arrivati
  let spiegazione = "L'ordine torna tra quelli in attesa.";
  if (ordine.avvisato_il) {
    spiegazione = "L'ordine torna tra gli arrivati: il cliente era già stato avvisato.";
  }
  const bottone = creaBottone("Riapri", "bottone-secondario", function () {
    if (!confermaConDoppioTocco(bottone, "Tocca ancora per riaprire", spiegazione)) {
      return;
    }
    ordiniRiapri(ordine, bottone);
  });
  bottone.classList.add("bottone-piccolo");
  return bottone;
}


// ---------- Cambi di stato ----------

// Ridisegna la scheda che lei sta guardando (Ordini o Clienti)
function ordiniRidisegnaScheda() {
  if (STATO.schedaAttuale === "clienti") {
    disegnaClienti();
  } else if (STATO.schedaAttuale === "ordini") {
    disegnaOrdini();
  }
}

// Segna l'ordine come "ritirato" o "annullato" con la funzione del database
async function ordiniCambiaStato(ordine, nuovoStato, bottone) {
  bottone.disabled = true;
  const risposta = await db().rpc("cambia_stato_ordine", { p_ordine_id: ordine.id, p_stato: nuovoStato });
  bottone.disabled = false;
  if (controllaErrore(risposta, "Lo stato dell'ordine non è cambiato: controlla la connessione e riprova.")) {
    return;
  }
  if (nuovoStato === "ritirato") {
    mostraMessaggio("Fatto: ordine segnato come ritirato.", "ok");
  } else if (nuovoStato === "annullato") {
    mostraMessaggio("Ordine annullato. Lo ritrovi nel filtro “Tutti”, se serve riaprirlo.", "ok");
  }
  ordiniRidisegnaScheda();
}

// Riapre un ordine ritirato o annullato.
// - Se il cliente era già stato avvisato (per esempio "Ritirato" toccato per
//   sbaglio) l'ordine torna tra gli "arrivati" e tiene la data dell'avviso.
// - Altrimenti torna "in attesa".
// La data del ritiro la toglie da sola il database.
async function ordiniRiapri(ordine, bottone) {
  let campi = { stato: "in_attesa", avvisato_il: null, ritirato_il: null };
  let testoFatto = "Ordine riaperto: è di nuovo tra quelli in attesa.";
  if (ordine.avvisato_il) {
    campi = { stato: "arrivato", ritirato_il: null };
    testoFatto = "Ordine riaperto: è di nuovo tra gli arrivati.";
  }
  bottone.disabled = true;
  const risposta = await db().from("ordini")
    .update(campi)
    .eq("id", ordine.id)
    .select()
    .single();
  bottone.disabled = false;
  if (controllaErrore(risposta, "L'ordine non è stato riaperto: controlla la connessione e riprova.")) {
    return;
  }
  mostraMessaggio(testoFatto, "ok");
  ordiniRidisegnaScheda();
}

// "Avvisa su WhatsApp" e "Avvisa di nuovo"
async function ordiniAvvisa(ordine, bottone) {
  // Rileggiamo il cliente: così sappiamo se ha già ricevuto la frase per
  // salvare il numero, anche se l'ha avvisato l'altro dispositivo
  bottone.disabled = true;
  const risposta = await db().from("clienti").select("*").eq("id", ordine.cliente_id).maybeSingle();
  bottone.disabled = false;
  if (controllaErrore(risposta, "Non riesco a leggere il cliente di questo ordine. Riprova.")) {
    return;
  }
  const cliente = risposta.data;
  if (!cliente) {
    mostraMessaggio("Il cliente di questo ordine non c'è più.", "errore");
    ordiniRidisegnaScheda();
    return;
  }
  if (normalizzaTelefono(cliente.telefono) === null) {
    mostraMessaggio("Il numero di " + cliente.nome + " non va bene per WhatsApp: correggilo nella sua scheda.", "errore");
    apriSchedaCliente(cliente.id);
    return;
  }
  scegliMessaggio("ordine_arrivato", cliente, ordine, function (risultato) {
    ordiniDopoAvviso(ordine, cliente, risultato);
  });
}

// Dopo che lei ha aperto WhatsApp: l'ordine diventa "arrivato" e, se nel
// messaggio c'era la frase per salvare il numero, lo segniamo nel cliente
async function ordiniDopoAvviso(ordine, cliente, risultato) {
  const risposta = await db().rpc("cambia_stato_ordine", { p_ordine_id: ordine.id, p_stato: "arrivato" });
  if (controllaErrore(risposta, "WhatsApp è aperto, ma l'ordine non è stato segnato come arrivato. Riprova.")) {
    return;
  }
  if (risultato && risultato.conFraseSalva) {
    const invitato = await db().rpc("segna_cliente_invitato", { p_cliente_id: cliente.id });
    controllaErrore(invitato, "Non sono riuscito a segnare che " + cliente.nome + " ha ricevuto la frase per salvare il numero.");
  }
  mostraMessaggio("Fatto: l'ordine di " + cliente.nome + " è segnato come arrivato.", "ok");
  ordiniRidisegnaScheda();
}


// ---------- Modulo dell'ordine (nuovo o da modificare) ----------

// Apre la finestra per segnare un ordine nuovo.
// Se arriva l'id di un cliente, il cliente è già scelto.
function apriNuovoOrdine(clienteIdFacoltativo) {
  let clienteId = null;
  if (clienteIdFacoltativo) {
    clienteId = clienteIdFacoltativo;
  }
  ordiniApriModulo(null, clienteId, null);
}

// Il modulo dell'ordine, per un ordine nuovo e per "Modifica".
// - ordine: l'ordine da modificare, oppure null per uno nuovo
// - clienteId: il cliente già scelto, oppure null
// - bozza: quello che lei aveva già scritto prima di premere
//   "+ Nuovo cliente", oppure null
async function ordiniApriModulo(ordine, clienteId, bozza) {
  let titolo = "Nuovo ordine";
  if (ordine !== null) {
    titolo = "Modifica ordine";
  }
  const corpo = apriFinestra(titolo);
  const modulo = crea("div", "modulo");
  modulo.appendChild(crea("p", "vuoto", "Carico i clienti..."));
  corpo.appendChild(modulo);

  const clienti = await clientiTutti();

  // Se nel frattempo lei ha chiuso la finestra o ne ha aperta un'altra, ci fermiamo
  if (!modulo.isConnected || !finestraAperta()) {
    return;
  }
  svuota(modulo);

  // Tutto quello che il modulo deve ricordare
  const scelte = {
    ordine: ordine,
    clienti: clienti,
    pagliai: [],          // il testo di ricerca di ogni cliente, preparato una volta sola
    cliente: null,        // il cliente scelto
    suggeriti: [],        // i clienti nella tendina
    attivo: -1,           // il suggerimento evidenziato con le frecce
    prodotto: null,       // il prodotto scelto dall'elenco: { nome, codice, aMano }
    prodottoIniziale: ""  // il prodotto di partenza, per sapere se è cambiato
  };
  for (let i = 0; i < clienti.length; i++) {
    scelte.pagliai.push(clientiPagliaio(clienti[i]));
  }

  // I valori di partenza
  let testoProdotto = "";
  let quantita = "1";
  let note = "";
  if (ordine !== null) {
    testoProdotto = ordine.prodotto;
    quantita = String(ordine.quantita);
    note = ordine.note || "";
    let codice = null;
    if (ordine.prodotto_codice) {
      codice = ordine.prodotto_codice;
    }
    scelte.prodotto = { nome: ordine.prodotto, codice: codice, aMano: codice === null };
    scelte.prodottoIniziale = ordine.prodotto;
  }
  if (bozza !== null) {
    testoProdotto = bozza.testoProdotto;
    quantita = bozza.quantita;
    note = bozza.note;
    scelte.prodotto = bozza.prodotto;
  }

  // 1. Cliente
  ordiniCreaSceltaCliente(modulo, scelte);

  // 2. Prodotto
  ordiniCreaSceltaProdotto(modulo, scelte, testoProdotto);

  // 3. Quantità e note
  const campoQuantita = creaCampo("Quantità", "number", quantita);
  scelte.inputQuantita = campoQuantita.input;
  scelte.inputQuantita.min = "1";
  scelte.inputQuantita.max = "999";
  scelte.inputQuantita.step = "1";
  scelte.inputQuantita.setAttribute("inputmode", "numeric");
  scelte.erroreQuantita = ordiniCreaErrore(campoQuantita.contenitore);
  modulo.appendChild(campoQuantita.contenitore);

  const campoNote = creaCampo("Note", "textarea", note, "Facoltative, per esempio “confezione da 20”.");
  scelte.inputNote = campoNote.input;
  scelte.inputNote.maxLength = 500;
  scelte.erroreNote = ordiniCreaErrore(campoNote.contenitore);
  modulo.appendChild(campoNote.contenitore);

  // Bottoni
  const riga = crea("div", "riga-bottoni");
  let testoSalva = "Salva ordine";
  if (ordine !== null) {
    testoSalva = "Salva le modifiche";
  }
  const salva = creaBottone(testoSalva, "bottone-principale", function () {
    ordiniSalvaModulo(scelte, salva);
  });
  riga.appendChild(salva);
  riga.appendChild(creaBottone("Annulla", "bottone-secondario", function () {
    chiudiFinestra();
  }));
  modulo.appendChild(riga);

  // Il cliente già scelto
  if (clienteId !== null) {
    const cliente = ordiniCercaPerId(clienti, clienteId);
    if (cliente !== null) {
      ordiniScegliCliente(scelte, cliente);
    } else {
      ordiniMostraErrore(scelte.erroreCliente, "Non trovo questo cliente: forse è stato cancellato. Sceglilo di nuovo.");
    }
  }

  // Il cursore nel primo campo da riempire (non sul telefono: aprirebbe la tastiera)
  if (!eTelefono()) {
    if (scelte.cliente === null) {
      scelte.inputCliente.focus();
    } else {
      scelte.inputProdotto.focus();
    }
  }
}

// Cerca un cliente nell'elenco dal suo id (null se non c'è)
function ordiniCercaPerId(clienti, id) {
  for (let i = 0; i < clienti.length; i++) {
    if (clienti[i].id === id) {
      return clienti[i];
    }
  }
  return null;
}

// Il messaggio di errore sotto un campo (nascosto finché non serve)
function ordiniCreaErrore(contenitore) {
  const errore = crea("div", "campo-errore");
  errore.hidden = true;
  contenitore.appendChild(errore);
  return errore;
}

function ordiniMostraErrore(errore, testo) {
  errore.textContent = testo;
  errore.hidden = false;
}

function ordiniNascondiErrore(errore) {
  errore.textContent = "";
  errore.hidden = true;
}

// Come appare un cliente nel campo e nella tendina: "Maria Rossi · +39 333 123 4567"
function ordiniEtichettaCliente(cliente) {
  return clientiNomeCompleto(cliente) + " · " + telefonoLeggibile(cliente.telefono);
}

// Il campo "Cliente" con la tendina dei suggerimenti
function ordiniCreaSceltaCliente(modulo, scelte) {
  const campo = creaCampo("Cliente", "text", "", "Scrivi nome, cognome o telefono e scegli dall'elenco.");
  const input = campo.input;
  input.setAttribute("autocomplete", "off");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");
  input.maxLength = 120;

  // La tendina va subito sotto il campo
  const tendina = crea("div", "suggerimenti");
  tendina.setAttribute("role", "listbox");
  tendina.hidden = true;
  input.parentNode.insertBefore(tendina, input.nextSibling);

  scelte.inputCliente = input;
  scelte.tendina = tendina;
  scelte.erroreCliente = ordiniCreaErrore(campo.contenitore);
  modulo.appendChild(campo.contenitore);

  const nuovo = creaBottone("+ Nuovo cliente", "bottone-secondario", function () {
    ordiniVaiANuovoCliente(scelte);
  });
  nuovo.classList.add("bottone-piccolo");
  modulo.appendChild(nuovo);

  input.addEventListener("input", function () {
    // Se lei cambia il testo dopo aver scelto, il cliente non è più scelto
    if (scelte.cliente !== null && input.value !== ordiniEtichettaCliente(scelte.cliente)) {
      scelte.cliente = null;
    }
    ordiniNascondiErrore(scelte.erroreCliente);
    ordiniAggiornaSuggerimenti(scelte);
  });
  input.addEventListener("keydown", function (evento) {
    ordiniTastiCliente(evento, scelte);
  });
  input.addEventListener("blur", function () {
    // un attimo di pausa, così un click su un suggerimento arriva prima
    setTimeout(function () {
      ordiniChiudiTendina(scelte);
    }, 200);
  });
}

// Cerca i clienti che vanno bene con il testo scritto (al massimo 8)
function ordiniAggiornaSuggerimenti(scelte) {
  const testo = scelte.inputCliente.value;
  scelte.suggeriti = [];
  if (scelte.cliente === null && testo.trim() !== "") {
    for (let i = 0; i < scelte.clienti.length && scelte.suggeriti.length < 8; i++) {
      if (clientiParoleTrovate(testo, scelte.pagliai[i])) {
        scelte.suggeriti.push(scelte.clienti[i]);
      }
    }
  }
  if (scelte.suggeriti.length > 0) {
    scelte.attivo = 0;
  } else {
    scelte.attivo = -1;
  }
  ordiniDisegnaTendina(scelte);
}

// Disegna la tendina dei suggerimenti
function ordiniDisegnaTendina(scelte) {
  const tendina = scelte.tendina;
  svuota(tendina);
  if (scelte.cliente !== null || scelte.inputCliente.value.trim() === "") {
    ordiniChiudiTendina(scelte);
    return;
  }
  if (scelte.suggeriti.length === 0) {
    const riga = crea("div", "suggerimento", "Nessun cliente trovato: tocca qui per aggiungerlo");
    ordiniCollegaRiga(riga, function () {
      ordiniVaiANuovoCliente(scelte);
    });
    tendina.appendChild(riga);
  }
  for (let i = 0; i < scelte.suggeriti.length; i++) {
    tendina.appendChild(ordiniCreaSuggerimento(scelte, i));
  }
  tendina.hidden = false;
  scelte.inputCliente.setAttribute("aria-expanded", "true");
}

// Una riga della tendina con un cliente
function ordiniCreaSuggerimento(scelte, posizione) {
  const cliente = scelte.suggeriti[posizione];
  const riga = crea("div", "suggerimento", ordiniEtichettaCliente(cliente));
  riga.setAttribute("role", "option");
  if (posizione === scelte.attivo) {
    riga.classList.add("attivo");
    riga.setAttribute("aria-selected", "true");
  }
  ordiniCollegaRiga(riga, function () {
    ordiniScegliCliente(scelte, cliente);
    scelte.inputProdotto.focus();
  });
  return riga;
}

// Collega il click a una riga della tendina
function ordiniCollegaRiga(riga, alScelto) {
  // mousedown: il cursore resta nel campo, così la tendina non si chiude prima del click
  riga.addEventListener("mousedown", function (evento) {
    evento.preventDefault();
  });
  riga.addEventListener("click", alScelto);
}

// Frecce, Invio ed Esc nel campo del cliente
function ordiniTastiCliente(evento, scelte) {
  if (scelte.tendina.hidden) {
    return;
  }
  const quanti = scelte.suggeriti.length;
  if (evento.key === "ArrowDown") {
    evento.preventDefault();
    if (scelte.attivo < quanti - 1) {
      scelte.attivo = scelte.attivo + 1;
    }
    ordiniDisegnaTendina(scelte);
  } else if (evento.key === "ArrowUp") {
    evento.preventDefault();
    if (scelte.attivo > 0) {
      scelte.attivo = scelte.attivo - 1;
    }
    ordiniDisegnaTendina(scelte);
  } else if (evento.key === "Enter") {
    evento.preventDefault();
    if (scelte.attivo >= 0 && scelte.attivo < quanti) {
      ordiniScegliCliente(scelte, scelte.suggeriti[scelte.attivo]);
      scelte.inputProdotto.focus();
    }
  } else if (evento.key === "Escape") {
    // Esc chiude solo la tendina, non tutta la finestra
    evento.preventDefault();
    evento.stopPropagation();
    ordiniChiudiTendina(scelte);
  }
}

function ordiniChiudiTendina(scelte) {
  scelte.tendina.hidden = true;
  scelte.inputCliente.setAttribute("aria-expanded", "false");
}

// Lei ha scelto un cliente dalla tendina
function ordiniScegliCliente(scelte, cliente) {
  scelte.cliente = cliente;
  scelte.inputCliente.value = ordiniEtichettaCliente(cliente);
  scelte.suggeriti = [];
  ordiniChiudiTendina(scelte);
  ordiniNascondiErrore(scelte.erroreCliente);
}

// "+ Nuovo cliente": ricordiamo quello che lei ha già scritto nell'ordine,
// e dopo il salvataggio del cliente torniamo al modulo con il cliente scelto
function ordiniVaiANuovoCliente(scelte) {
  const bozza = {
    testoProdotto: scelte.inputProdotto.value,
    prodotto: scelte.prodotto,
    quantita: scelte.inputQuantita.value,
    note: scelte.inputNote.value
  };
  const ordine = scelte.ordine;
  let testoScritto = "";
  if (scelte.cliente === null) {
    testoScritto = scelte.inputCliente.value;
  }
  apriNuovoCliente(function (cliente) {
    ordiniApriModulo(ordine, cliente.id, bozza);
  }, testoScritto);
}

// Il campo "Prodotto", collegato alla ricerca nell'elenco dei prodotti
function ordiniCreaSceltaProdotto(modulo, scelte, valoreIniziale) {
  const campo = creaCampo("Prodotto", "text", valoreIniziale,
    "Scrivi qualche lettera (per esempio “tachi”) e scegli dall'elenco. Se non c'è, scrivilo per intero.");
  const input = campo.input;
  input.setAttribute("autocomplete", "off");
  input.maxLength = 200;
  scelte.inputProdotto = input;
  scelte.erroreProdotto = ordiniCreaErrore(campo.contenitore);
  modulo.appendChild(campo.contenitore);

  if (typeof collegaRicercaProdotti === "function") {
    collegaRicercaProdotti(input, function (prodotto) {
      if (!prodotto || !prodotto.nome) {
        return;
      }
      scelte.prodotto = prodotto;
      input.value = prodotto.nome;
      ordiniNascondiErrore(scelte.erroreProdotto);
    });
  }

  // Se lei cambia il testo dopo aver scelto, vale quello che ha scritto
  input.addEventListener("input", function () {
    if (scelte.prodotto !== null && input.value.trim() !== scelte.prodotto.nome) {
      scelte.prodotto = null;
    }
    ordiniNascondiErrore(scelte.erroreProdotto);
  });
}

// Controlla i campi e salva l'ordine (insert se è nuovo, update se è una modifica)
async function ordiniSalvaModulo(scelte, bottone) {
  let tuttoBene = true;

  // Cliente
  if (scelte.cliente === null) {
    ordiniMostraErrore(scelte.erroreCliente, "Scegli il cliente dall'elenco che compare mentre scrivi, oppure premi “+ Nuovo cliente”.");
    tuttoBene = false;
  }

  // Prodotto: quello scelto dall'elenco, oppure quello scritto a mano
  const nomeProdotto = scelte.inputProdotto.value.trim();
  let codice = null;
  let aMano = true;
  if (nomeProdotto === "") {
    ordiniMostraErrore(scelte.erroreProdotto, "Scrivi il prodotto, oppure sceglilo dall'elenco.");
    tuttoBene = false;
  } else if (nomeProdotto.length > 200) {
    ordiniMostraErrore(scelte.erroreProdotto, "Il nome del prodotto è troppo lungo (al massimo 200 caratteri).");
    tuttoBene = false;
  } else if (scelte.prodotto !== null && scelte.prodotto.nome === nomeProdotto) {
    if (scelte.prodotto.codice) {
      codice = scelte.prodotto.codice;
    }
    if (scelte.prodotto.aMano === false) {
      aMano = false;
    }
    if (codice === null) {
      aMano = true;
    }
  }

  // Quantità: un numero intero da 1 a 999
  const testoQuantita = scelte.inputQuantita.value.trim();
  const quantita = Number(testoQuantita);
  if (testoQuantita === "" || !Number.isInteger(quantita) || quantita < 1 || quantita > 999) {
    ordiniMostraErrore(scelte.erroreQuantita, "Scrivi un numero intero da 1 a 999.");
    tuttoBene = false;
  } else {
    ordiniNascondiErrore(scelte.erroreQuantita);
  }

  // Note
  const note = scelte.inputNote.value.trim();
  if (note.length > 500) {
    ordiniMostraErrore(scelte.erroreNote, "Le note sono troppo lunghe (al massimo 500 caratteri).");
    tuttoBene = false;
  } else {
    ordiniNascondiErrore(scelte.erroreNote);
  }

  if (!tuttoBene) {
    return;
  }

  const campi = {
    cliente_id: scelte.cliente.id,
    prodotto: nomeProdotto,
    prodotto_codice: codice,
    quantita: quantita,
    note: note
  };

  bottone.disabled = true;
  let risposta;
  if (scelte.ordine === null) {
    risposta = await db().from("ordini").insert(campi).select().single();
  } else {
    risposta = await db().from("ordini").update(campi).eq("id", scelte.ordine.id).select().single();
  }
  bottone.disabled = false;
  if (controllaErrore(risposta, "L'ordine non è stato salvato: controlla la connessione e riprova.")) {
    return;
  }

  // Il prodotto va tra "I miei prodotti" (solo se è nuovo o è cambiato)
  if (scelte.ordine === null || nomeProdotto !== scelte.prodottoIniziale) {
    ordiniRegistraProdotto(nomeProdotto, codice, aMano);
  }

  chiudiFinestra();
  if (scelte.ordine === null) {
    mostraMessaggio("Ordine salvato per " + scelte.cliente.nome + ".", "ok");
    // Così lei vede subito l'ordine nuovo
    ordiniFiltroScelto = "in_attesa";
    ordiniTestoCerca = "";
  } else {
    mostraMessaggio("Modifiche salvate.", "ok");
  }
  ordiniRidisegnaScheda();
}

// Ricorda il prodotto tra "I miei prodotti" (se ricerca_prodotti.js c'è).
// Non aspettiamo la risposta: se non va, l'ordine è salvato lo stesso.
function ordiniRegistraProdotto(nome, codice, aMano) {
  if (typeof registraProdottoUsato !== "function") {
    return;
  }
  try {
    const promessa = registraProdottoUsato(nome, codice, aMano);
    if (promessa && typeof promessa.catch === "function") {
      promessa.catch(function (errore) {
        console.error(errore);
      });
    }
  } catch (errore) {
    console.error(errore);
  }
}
