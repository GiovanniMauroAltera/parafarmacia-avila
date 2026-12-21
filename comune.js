// =====================================================================
// Parafarmacia: le funzioni comuni a tutte le schede
// ---------------------------------------------------------------------
// Qui ci sono:
//   - STATO, cioè quello che l'app sa in questo momento;
//   - i piccoli aiuti per creare gli elementi della pagina (sempre con
//     textContent, mai scrivendo HTML a mano);
//   - i messaggi brevi in basso, la conferma con doppio tocco e la finestra;
//   - le schede (Ordini, Clienti, Avvisi, Impostazioni);
//   - numeri di telefono, date e link di WhatsApp;
//   - il controllo degli aggiornamenti dell'app.
// Le funzioni interne di questo file iniziano tutte con "comune".
// =====================================================================


// ---------- Lo stato dell'app ----------

var STATO = {
  client: null,          // il client Supabase
  utente: null,          // l'utente collegato (oggetto user di Supabase)
  impostazioni: null,    // la riga di impostazioni
  tipi: [],              // tipi_messaggio ordinati per "ordine", poi per nome
  modelli: [],           // modelli ordinati per nome
  schedaAttuale: "ordini",
  allaChiusuraFinestra: null   // funzione da chiamare quando si chiude la finestra (facoltativa)
};

// I nomi delle quattro schede
var comuneSchede = ["ordini", "clienti", "avvisi", "giornate", "impostazioni"];

// Chiavi della memoria della scheda del browser (sessionStorage)
var comuneChiaveVersione = "parafarmacia_versione_ricaricata";
var comuneChiaveScheda = "parafarmacia_scheda";

var comuneUltimoControlloVersione = 0;
var comuneUltimoRitorno = 0;
var comuneFocusPrima = null;
var comunePremutoSuSfondo = false;


// ---------- Database ----------

// Il client Supabase (lo crea accesso.js)
function db() {
  return STATO.client;
}

// Controlla la risposta di Supabase. Se c'è un errore lo scrive nella
// console, mostra a lei un messaggio comprensibile e restituisce true.
// Se va tutto bene restituisce false.
function controllaErrore(risposta, testoPerLei) {
  if (risposta && !risposta.error) {
    return false;
  }
  var errore = null;
  if (risposta) {
    errore = risposta.error;
  }
  console.error(testoPerLei, errore);

  var testo = testoPerLei;
  if (!testo) {
    testo = "Qualcosa non ha funzionato";
  }
  var dettagli = "";
  if (errore && errore.message) {
    dettagli = String(errore.message).toLowerCase();
  }
  if (dettagli.indexOf("fetch") >= 0 || dettagli.indexOf("network") >= 0 || dettagli.indexOf("load failed") >= 0) {
    testo = testo + ": controlla la connessione a internet e riprova.";
  } else if (errore && (errore.code === "42501" || errore.code === "PGRST301" || dettagli.indexOf("jwt") >= 0)) {
    testo = testo + ": l'accesso non è più valido, prova a uscire e rientrare.";
  }
  mostraMessaggio(testo, "errore");
  return true;
}


// ---------- Creare gli elementi della pagina ----------

// Crea un elemento. "classe" e "testo" sono facoltativi.
// Il testo va sempre in textContent: così un nome "strano" resta solo testo.
function crea(tag, classe, testo) {
  var elemento = document.createElement(tag);
  if (classe) {
    elemento.className = classe;
  }
  if (testo !== undefined && testo !== null) {
    elemento.textContent = String(testo);
  }
  return elemento;
}

// Toglie tutti i figli di un elemento
function svuota(elemento) {
  if (!elemento) {
    return;
  }
  while (elemento.firstChild) {
    elemento.removeChild(elemento.firstChild);
  }
}

// Un bottone con la classe "bottone" (più quella data) e il click già collegato
function creaBottone(testo, classe, alClick) {
  var classi = "bottone";
  if (classe) {
    classi = classi + " " + classe;
  }
  var bottone = crea("button", classi, testo);
  bottone.type = "button";
  if (alClick) {
    bottone.addEventListener("click", alClick);
  }
  return bottone;
}

// Un campo con l'etichetta sopra e, se c'è, una piccola spiegazione sotto.
// tipoInput: "text", "tel", "number", "date", "textarea" o "select".
// Per "select" le option le aggiunge chi chiama (e poi sceglie il valore).
// Restituisce { contenitore, input }.
function creaCampo(etichetta, tipoInput, valore, aiuto) {
  var contenitore = crea("label", "campo");
  contenitore.appendChild(crea("span", "campo-etichetta", etichetta));

  var input = null;
  if (tipoInput === "textarea") {
    input = crea("textarea");
  } else if (tipoInput === "select") {
    input = crea("select");
  } else {
    input = crea("input");
    if (tipoInput) {
      input.type = tipoInput;
    } else {
      input.type = "text";
    }
    if (tipoInput === "tel") {
      input.inputMode = "tel";
    }
    if (tipoInput === "number") {
      input.inputMode = "numeric";
    }
  }
  // il browser non deve proporre i dati della proprietaria nei campi dei clienti
  if (tipoInput !== "select" && tipoInput !== "date") {
    input.autocomplete = "off";
  }
  if (tipoInput !== "select" && valore !== undefined && valore !== null) {
    input.value = String(valore);
  }
  contenitore.appendChild(input);

  if (aiuto) {
    contenitore.appendChild(crea("span", "campo-aiuto", aiuto));
  }
  return { contenitore: contenitore, input: input };
}


// ---------- Messaggi brevi in basso ("toast") ----------

// tipo: "ok", "errore" o "info". Spariscono dopo 4 secondi, gli errori dopo 8.
function mostraMessaggio(testo, tipo) {
  var contenitore = document.getElementById("messaggi-app");
  if (!contenitore) {
    console.log(testo);
    return;
  }
  var tipoGiusto = "info";
  if (tipo === "ok" || tipo === "errore") {
    tipoGiusto = tipo;
  }
  // lo stesso messaggio già visibile non si ripete
  var presenti = contenitore.children;
  for (var i = 0; i < presenti.length; i++) {
    if (presenti[i].textContent === String(testo)) {
      return;
    }
  }
  // al massimo 4 messaggi insieme: il più vecchio se ne va
  while (contenitore.children.length >= 4) {
    contenitore.removeChild(contenitore.firstChild);
  }

  var messaggio = crea("div", "messaggio-app messaggio-" + tipoGiusto, testo);
  var durata = 4000;
  if (tipoGiusto === "errore") {
    messaggio.setAttribute("role", "alert");
    durata = 8000;
  }
  contenitore.appendChild(messaggio);
  setTimeout(function togliMessaggio() {
    if (messaggio.parentNode) {
      messaggio.parentNode.removeChild(messaggio);
    }
  }, durata);
}


// ---------- Conferma con doppio tocco (da rullino/comune.js) ----------

// Chiede conferma dentro la pagina, senza le finestrelle del browser.
// Il primo tocco cambia la scritta del pulsante e, se c'è, mostra una
// spiegazione; un secondo tocco entro 5 secondi conferma.
// Restituisce true solo al secondo tocco.
function confermaConDoppioTocco(pulsante, testoConferma, spiegazione) {
  if (pulsante.dataset.inAttesa === "si") {
    clearTimeout(Number(pulsante.dataset.timer));
    comuneRimettiPulsante(pulsante);
    return true;
  }
  pulsante.dataset.testoOriginale = pulsante.textContent;
  pulsante.dataset.inAttesa = "si";
  pulsante.textContent = testoConferma;
  pulsante.classList.add("da-confermare");
  if (spiegazione) {
    mostraMessaggio(spiegazione, "info");
  }
  var timer = setTimeout(function rimettiDopoCinqueSecondi() {
    comuneRimettiPulsante(pulsante);
  }, 5000);
  pulsante.dataset.timer = String(timer);
  return false;
}

// Riporta il pulsante com'era prima della richiesta di conferma
function comuneRimettiPulsante(pulsante) {
  if (pulsante.dataset.inAttesa !== "si") {
    return;
  }
  pulsante.dataset.inAttesa = "";
  pulsante.textContent = pulsante.dataset.testoOriginale;
  pulsante.classList.remove("da-confermare");
}


// ---------- La finestra (sopra la pagina) ----------

// Mostra la finestra con il titolo e restituisce il corpo, vuoto.
// Se la finestra era già aperta, il contenuto di prima viene chiuso
// (e la sua funzione STATO.allaChiusuraFinestra viene chiamata).
function apriFinestra(titolo) {
  var sfondo = document.getElementById("finestra-sfondo");
  var corpo = document.getElementById("finestra-corpo");
  if (finestraAperta()) {
    comuneChiamaAllaChiusura();
  } else {
    comuneFocusPrima = document.activeElement;
  }
  document.getElementById("finestra-titolo").textContent = titolo;
  svuota(corpo);
  sfondo.hidden = false;
  var chiudi = document.getElementById("finestra-chiudi");
  if (chiudi) {
    chiudi.focus();
  }
  return corpo;
}

// Nasconde la finestra, poi chiama STATO.allaChiusuraFinestra (se c'è)
function chiudiFinestra() {
  var sfondo = document.getElementById("finestra-sfondo");
  if (!sfondo || sfondo.hidden) {
    return;
  }
  sfondo.hidden = true;
  svuota(document.getElementById("finestra-corpo"));
  comuneChiamaAllaChiusura();
  // il fuoco torna dove era prima, se quell'elemento c'è ancora
  if (comuneFocusPrima && comuneFocusPrima.focus && document.body.contains(comuneFocusPrima)) {
    comuneFocusPrima.focus();
  }
  comuneFocusPrima = null;
}

function comuneChiamaAllaChiusura() {
  var funzione = STATO.allaChiusuraFinestra;
  STATO.allaChiusuraFinestra = null;
  if (typeof funzione === "function") {
    try {
      funzione();
    } catch (errore) {
      console.error(errore);
    }
  }
}

function finestraAperta() {
  var sfondo = document.getElementById("finestra-sfondo");
  if (!sfondo) {
    return false;
  }
  return !sfondo.hidden;
}


// ---------- Le schede ----------

// Mostra una scheda: "ordini", "clienti", "avvisi" o "impostazioni"
function mostraScheda(nome) {
  if (comuneSchede.indexOf(nome) < 0) {
    nome = "ordini";
  }
  var cambiata = nome !== STATO.schedaAttuale;
  for (var i = 0; i < comuneSchede.length; i++) {
    var sezione = document.getElementById("scheda-" + comuneSchede[i]);
    if (sezione) {
      sezione.hidden = comuneSchede[i] !== nome;
    }
  }
  var bottoni = document.querySelectorAll(".bottone-scheda");
  for (var b = 0; b < bottoni.length; b++) {
    if (bottoni[b].getAttribute("data-scheda") === nome) {
      bottoni[b].classList.add("attivo");
      bottoni[b].setAttribute("aria-current", "page");
    } else {
      bottoni[b].classList.remove("attivo");
      bottoni[b].removeAttribute("aria-current");
    }
  }
  STATO.schedaAttuale = nome;
  if (cambiata) {
    window.scrollTo(0, 0);
  }
  comuneDisegnaScheda(nome);
}

// Chiama la funzione che disegna la scheda, solo se esiste
// (le scrivono ordini.js, clienti.js, avvisi.js e impostazioni.js)
function comuneDisegnaScheda(nome) {
  var funzione = null;
  if (nome === "ordini" && typeof disegnaOrdini === "function") {
    funzione = disegnaOrdini;
  }
  if (nome === "clienti" && typeof disegnaClienti === "function") {
    funzione = disegnaClienti;
  }
  if (nome === "avvisi" && typeof disegnaAvvisi === "function") {
    funzione = disegnaAvvisi;
  }
  if (nome === "giornate" && typeof disegnaGiornate === "function") {
    funzione = disegnaGiornate;
  }
  if (nome === "impostazioni" && typeof disegnaImpostazioni === "function") {
    funzione = disegnaImpostazioni;
  }
  if (funzione === null) {
    var sezione = document.getElementById("scheda-" + nome);
    if (sezione && sezione.childNodes.length === 0) {
      sezione.appendChild(crea("p", "vuoto", "Questa parte dell'app non è ancora pronta."));
    }
    return;
  }
  try {
    var risultato = funzione();
    // se la funzione è async, anche i suoi errori vanno presi
    if (risultato && typeof risultato.then === "function") {
      risultato.then(null, comuneErroreScheda);
    }
  } catch (errore) {
    comuneErroreScheda(errore);
  }
}

function comuneErroreScheda(errore) {
  console.error(errore);
  mostraMessaggio("Qualcosa non ha funzionato in questa scheda: riprova o ricarica la pagina", "errore");
}

// true se lei è dentro l'app (non nella schermata di accesso)
function comuneUtenteDentro() {
  var app = document.getElementById("app");
  if (!app || app.hidden) {
    return false;
  }
  return STATO.utente !== null && STATO.client !== null;
}

// Si può ridisegnare senza disturbarla?
function comunePossoRidisegnare() {
  if (!comuneUtenteDentro()) {
    return false;
  }
  if (finestraAperta() || staiScrivendo()) {
    return false;
  }
  // un bottone che aspetta il secondo tocco non va cancellato
  if (document.querySelector(".da-confermare")) {
    return false;
  }
  return true;
}

// Ridisegna la scheda attuale (con i dati comuni riletti), così si vedono
// le modifiche fatte dall'altro dispositivo. Non lo fa se la finestra è
// aperta o se lei sta scrivendo. Restituisce true se ha ridisegnato.
async function ricaricaSchedaAttuale() {
  if (!comunePossoRidisegnare()) {
    return false;
  }
  if (navigator.onLine === false) {
    return false;
  }
  await caricaDatiComuni();
  // nel frattempo potrebbe aver aperto una finestra o iniziato a scrivere
  if (!comunePossoRidisegnare()) {
    return false;
  }
  comuneDisegnaScheda(STATO.schedaAttuale);
  return true;
}

// Legge impostazioni, tipi di messaggio e modelli in STATO,
// poi scrive il nome del negozio in alto. Restituisce true se è andato tutto bene.
async function caricaDatiComuni() {
  if (!db()) {
    return false;
  }
  var tuttoBene = true;
  var risposte = null;
  try {
    risposte = await Promise.all([
      db().from("impostazioni").select("*").eq("id", 1).maybeSingle(),
      db().from("tipi_messaggio").select("*").order("ordine", { ascending: true }),
      db().from("modelli").select("*").order("nome", { ascending: true })
    ]);
  } catch (errore) {
    controllaErrore({ error: errore }, "Non riesco a leggere i dati dell'app");
    return false;
  }

  if (controllaErrore(risposte[0], "Non riesco a leggere le impostazioni")) {
    tuttoBene = false;
  } else if (risposte[0].data) {
    STATO.impostazioni = risposte[0].data;
  } else {
    mostraMessaggio("Mancano le impostazioni del negozio nel database", "errore");
    tuttoBene = false;
  }

  if (controllaErrore(risposte[1], "Non riesco a leggere i tipi di messaggio")) {
    tuttoBene = false;
  } else {
    STATO.tipi = comuneCopiaOrdinata(risposte[1].data, comuneConfrontaTipi);
  }

  if (controllaErrore(risposte[2], "Non riesco a leggere i modelli dei messaggi")) {
    tuttoBene = false;
  } else {
    STATO.modelli = comuneCopiaOrdinata(risposte[2].data, comuneConfrontaNomi);
  }

  var testata = document.getElementById("testata-nome-negozio");
  if (testata) {
    var nome = "Parafarmacia";
    if (STATO.impostazioni && STATO.impostazioni.nome_negozio) {
      nome = STATO.impostazioni.nome_negozio;
    }
    testata.textContent = nome;
  }
  return tuttoBene;
}

// Copia un elenco e lo mette in ordine con la funzione di confronto data
function comuneCopiaOrdinata(elenco, confronto) {
  var copia = [];
  if (!elenco) {
    return copia;
  }
  for (var i = 0; i < elenco.length; i++) {
    copia.push(elenco[i]);
  }
  copia.sort(confronto);
  return copia;
}

// Tipi: prima per "ordine", poi per nome
function comuneConfrontaTipi(a, b) {
  var ordineA = Number(a.ordine);
  var ordineB = Number(b.ordine);
  if (ordineA !== ordineB) {
    return ordineA - ordineB;
  }
  return comuneConfrontaNomi(a, b);
}

// Per nome, senza badare a maiuscole e accenti
function comuneConfrontaNomi(a, b) {
  return String(a.nome).localeCompare(String(b.nome), "it", { sensitivity: "base" });
}


// ---------- Testo e numeri di telefono ----------

// Per le ricerche: minuscole, senza accenti, spazi ripuliti
function normalizzaTesto(testo) {
  if (testo === null || testo === undefined) {
    return "";
  }
  var risultato = String(testo).toLowerCase();
  // "è" diventa "e" + accento, poi l'accento si toglie
  risultato = risultato.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  risultato = risultato.replace(/\s+/g, " ");
  return risultato.trim();
}

// Restituisce le sole cifre con il prefisso internazionale (es. "393331234567"),
// oppure null se il numero non va bene. Regole:
//   - toglie spazi (anche quelli invisibili che arrivano copiando da WhatsApp),
//     trattini, punti e parentesi;
//   - "+39..." diventa "39..." e "0039..." diventa "39..." (vale per ogni paese:
//     dopo + o 00 c'è il prefisso del paese, che non inizia mai con 0);
//   - senza prefisso: se inizia con 3 e ha 9 o 10 cifre (cellulare italiano)
//     aggiunge 39; se inizia con 0 (fisso italiano) aggiunge 39;
//   - alla fine devono restare solo cifre, da 8 a 15.
function normalizzaTelefono(testo) {
  if (testo === null || testo === undefined) {
    return null;
  }
  var grezzo = String(testo);
  var daTogliere = " -.()\u2010\u2011\u2012\u2013\u2014\u200b\u200c\u200d\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2060\ufeff";
  var pulito = "";
  for (var i = 0; i < grezzo.length; i++) {
    var carattere = grezzo.charAt(i);
    if (daTogliere.indexOf(carattere) >= 0) {
      continue;
    }
    if (/\s/.test(carattere)) {
      continue;
    }
    pulito = pulito + carattere;
  }

  var internazionale = false;
  if (pulito.charAt(0) === "+") {
    pulito = pulito.substring(1);
    internazionale = true;
  } else if (pulito.substring(0, 2) === "00") {
    pulito = pulito.substring(2);
    internazionale = true;
  }

  if (!/^[0-9]+$/.test(pulito)) {
    return null;
  }

  if (internazionale) {
    if (pulito.charAt(0) === "0") {
      return null;
    }
  } else if (pulito.charAt(0) === "3" && (pulito.length === 9 || pulito.length === 10)) {
    pulito = "39" + pulito;
  } else if (pulito.charAt(0) === "0") {
    pulito = "39" + pulito;
  }

  if (pulito.length < 8 || pulito.length > 15) {
    return null;
  }
  return pulito;
}

// "393331234567" diventa "+39 333 123 4567"
function telefonoLeggibile(cifre) {
  if (cifre === null || cifre === undefined) {
    return "";
  }
  var testo = String(cifre);
  if (!/^[0-9]+$/.test(testo)) {
    return testo;
  }
  if (testo.substring(0, 2) !== "39" || testo.length < 8) {
    return "+" + testo;
  }
  var resto = testo.substring(2);
  // cellulare: 333 123 4567
  if (resto.charAt(0) === "3") {
    return "+39 " + resto.substring(0, 3) + " " + resto.substring(3, 6) + " " + resto.substring(6);
  }
  // fisso: prefisso (02 e 06 hanno due cifre, gli altri di solito tre), poi il numero
  if (resto.charAt(0) === "0") {
    var lunghezzaPrefisso = 3;
    if (resto.substring(0, 2) === "02" || resto.substring(0, 2) === "06") {
      lunghezzaPrefisso = 2;
    }
    var prefisso = resto.substring(0, lunghezzaPrefisso);
    var numero = resto.substring(lunghezzaPrefisso);
    if (numero.length >= 7) {
      numero = numero.substring(0, numero.length - 4) + " " + numero.substring(numero.length - 4);
    }
    return "+39 " + prefisso + " " + numero;
  }
  return "+39 " + resto;
}


// ---------- Date (sempre con l'ora italiana, Europe/Rome) ----------

var comuneNomiMesi = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio",
  "agosto", "settembre", "ottobre", "novembre", "dicembre"];
var comuneFormati = {};

function comuneFormatoPer(fuso) {
  if (!comuneFormati[fuso]) {
    comuneFormati[fuso] = new Intl.DateTimeFormat("it-IT", {
      timeZone: fuso,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      weekday: "long"
    });
  }
  return comuneFormati[fuso];
}

// Divide una data nei suoi pezzi (anno, mese, giorno, ore, minuti, giorno della settimana).
// "valore" può essere una Date, un testo ISO del database ("2026-12-19T09:32:00+00:00")
// o una data semplice "2026-12-19" (che resta quel giorno, senza fuso).
// Restituisce null se la data non è valida.
function comuneParti(valore) {
  if (valore === null || valore === undefined || valore === "") {
    return null;
  }
  var data = null;
  var fuso = "Europe/Rome";
  var soloData = false;
  if (typeof valore === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(valore)) {
    soloData = true;
    fuso = "UTC";
    data = new Date(Date.UTC(Number(valore.substring(0, 4)), Number(valore.substring(5, 7)) - 1, Number(valore.substring(8, 10)), 12, 0, 0));
  } else if (valore instanceof Date) {
    data = new Date(valore.getTime());
  } else {
    data = new Date(valore);
  }
  if (isNaN(data.getTime())) {
    return null;
  }
  var pezzi = comuneFormatoPer(fuso).formatToParts(data);
  var parti = { anno: "", mese: "", giorno: "", ore: "", minuti: "", giornoSettimana: "", soloData: soloData };
  for (var i = 0; i < pezzi.length; i++) {
    var tipo = pezzi[i].type;
    if (tipo === "year") {
      parti.anno = pezzi[i].value;
    }
    if (tipo === "month") {
      parti.mese = pezzi[i].value;
    }
    if (tipo === "day") {
      parti.giorno = pezzi[i].value;
    }
    if (tipo === "hour") {
      parti.ore = pezzi[i].value;
    }
    if (tipo === "minute") {
      parti.minuti = pezzi[i].value;
    }
    if (tipo === "weekday") {
      parti.giornoSettimana = pezzi[i].value;
    }
  }
  return parti;
}

// "19/12/2026"
function formattaData(valore) {
  var parti = comuneParti(valore);
  if (parti === null) {
    return "";
  }
  return parti.giorno + "/" + parti.mese + "/" + parti.anno;
}

// "sabato 19 dicembre" (con l'anno se non è quello di oggi)
function formattaDataLunga(valore) {
  var parti = comuneParti(valore);
  if (parti === null) {
    return "";
  }
  var testo = parti.giornoSettimana + " " + Number(parti.giorno) + " " + comuneNomiMesi[Number(parti.mese) - 1];
  if (parti.anno !== oggiTestoISO().substring(0, 4)) {
    testo = testo + " " + parti.anno;
  }
  return testo;
}

// "19/12 alle 10:32" (con l'anno se non è quello di oggi)
function formattaDataOra(valore) {
  var parti = comuneParti(valore);
  if (parti === null) {
    return "";
  }
  var testo = parti.giorno + "/" + parti.mese;
  if (parti.anno !== oggiTestoISO().substring(0, 4)) {
    testo = testo + "/" + parti.anno;
  }
  // una data senza ora non ha un orario da mostrare
  if (parti.soloData) {
    return testo;
  }
  return testo + " alle " + parti.ore + ":" + parti.minuti;
}

// La data di oggi in Italia: "2026-12-19"
function oggiTestoISO() {
  var parti = comuneParti(new Date());
  return parti.anno + "-" + parti.mese + "-" + parti.giorno;
}


// ---------- WhatsApp ----------

// true sul telefono o sul tablet: il dito come puntatore ("coarse") e il lato
// corto dello schermo fino a 1024 px. Così ci rientrano tutti i telefoni
// (360-430 px) e anche i tablet (iPad 744-1024 px), dove wa.me apre l'app.
// Un PC con il mouse ha il puntatore "fine" e quindi resta un PC.
function eTelefono() {
  if (!window.matchMedia) {
    return false;
  }
  if (!window.matchMedia("(pointer: coarse)").matches) {
    return false;
  }
  var latoCorto = Math.min(window.screen.width, window.screen.height);
  return latoCorto <= 1024;
}

// Il link che apre la chat con il testo già scritto, oppure null se il numero
// non va bene. Il numero passa da normalizzaTelefono (se è già nel formato
// del database, solo cifre, resta com'è) e il testo da encodeURIComponent.
function linkWhatsApp(telefono, testo) {
  var cifre = null;
  if (telefono !== null && telefono !== undefined && /^[0-9]{8,15}$/.test(String(telefono))) {
    // già salvato nel formato giusto (es. "393331234567" o un numero straniero)
    cifre = String(telefono);
  } else {
    cifre = normalizzaTelefono(telefono);
  }
  if (cifre === null) {
    return null;
  }
  var pezzoTesto = "";
  if (testo !== null && testo !== undefined && String(testo) !== "") {
    pezzoTesto = encodeURIComponent(String(testo));
  }

  if (eTelefono()) {
    if (pezzoTesto === "") {
      return "https://wa.me/" + cifre;
    }
    return "https://wa.me/" + cifre + "?text=" + pezzoTesto;
  }

  var modo = "web";
  if (STATO.impostazioni && STATO.impostazioni.whatsapp_pc === "desktop") {
    modo = "desktop";
  }
  var link = "https://web.whatsapp.com/send?phone=" + cifre;
  if (modo === "desktop") {
    link = "whatsapp://send?phone=" + cifre;
  }
  if (pezzoTesto !== "") {
    link = link + "&text=" + pezzoTesto;
  }
  return link;
}

// Apre la chat. Restituisce false se non ci riesce (numero non valido o
// scheda bloccata dal browser).
function apriWhatsApp(telefono, testo) {
  var link = linkWhatsApp(telefono, testo);
  if (link === null) {
    mostraMessaggio("Il numero di telefono non è valido: controllalo nella scheda del cliente", "errore");
    return false;
  }
  // telefono (wa.me apre l'app) e WhatsApp Desktop (whatsapp://): nella stessa pagina,
  // il sistema passa il link all'app e l'app della parafarmacia resta dov'è
  if (link.indexOf("https://web.whatsapp.com/") !== 0) {
    window.location.href = link;
    return true;
  }
  // WhatsApp Web: sempre la stessa scheda, chiamata "whatsapp"
  var scheda = window.open(link, "whatsapp");
  if (!scheda) {
    mostraMessaggio("Il browser ha bloccato la scheda di WhatsApp: consenti le finestre popup per questo sito e riprova", "errore");
    return false;
  }
  // la scheda di WhatsApp non deve poter comandare la nostra pagina
  try {
    scheda.opener = null;
  } catch (errore) {
    // la scheda era già aperta (su un altro sito): l'opener era già stato tolto la prima volta
  }
  try {
    scheda.focus();
  } catch (errore) {
    // niente da fare
  }
  return true;
}


// ---------- Altri aiuti ----------

// true se il fuoco è in un campo dove si scrive o si sceglie
function staiScrivendo() {
  var attivo = document.activeElement;
  if (!attivo) {
    return false;
  }
  if (attivo.isContentEditable) {
    return true;
  }
  var tag = attivo.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (tag === "INPUT") {
    var tipo = String(attivo.type).toLowerCase();
    if (tipo === "button" || tipo === "submit" || tipo === "reset") {
      return false;
    }
    return true;
  }
  return false;
}

// Aggiornamento dell'app (dal piano di studi): il browser tiene la pagina in
// memoria per qualche minuto, quindi chiedo al sito (senza memoria) quando è
// stata pubblicata l'ultima versione. Se è più nuova di quella aperta,
// ricarico la pagina con ?v= e poi si torna nella stessa scheda.
// Mai mentre lei scrive, con la finestra aperta o durante l'accesso.
async function controllaAggiornamento() {
  if (location.protocol === "file:") {
    return;
  }
  // al massimo un controllo al minuto
  if (Date.now() - comuneUltimoControlloVersione < 60000) {
    return;
  }
  comuneUltimoControlloVersione = Date.now();
  var sulSito = 0;
  try {
    var risposta = await fetch(location.pathname, { method: "HEAD", cache: "no-store" });
    if (!risposta.ok) {
      return;
    }
    var testo = risposta.headers.get("Last-Modified");
    if (!testo) {
      return;
    }
    sulSito = new Date(testo).getTime();
  } catch (errore) {
    return;
  }
  if (isNaN(sulSito)) {
    return;
  }
  var aperta = new Date(document.lastModified).getTime();
  if (!(sulSito > aperta + 5000)) {
    return;
  }
  // mai due volte per la stessa versione (se qualcosa va storto non ricarica all'infinito)
  try {
    if (sessionStorage.getItem(comuneChiaveVersione) === String(sulSito)) {
      return;
    }
  } catch (errore) {
    return;
  }
  // non ricarico mentre lei sta facendo qualcosa: ci riprovo più tardi
  if (staiScrivendo() || finestraAperta() || !comuneUtenteDentro()) {
    comuneUltimoControlloVersione = 0;
    return;
  }
  try {
    sessionStorage.setItem(comuneChiaveVersione, String(sulSito));
    sessionStorage.setItem(comuneChiaveScheda, STATO.schedaAttuale);
  } catch (errore) {
    return;
  }
  location.replace(location.pathname + "?v=" + sulSito);
}

// Dopo un aggiornamento: tolgo ?v= dall'indirizzo e ricordo la scheda di prima
// (entraNellApp la mostra con mostraScheda(STATO.schedaAttuale))
function comuneDopoAggiornamento() {
  if (location.search.indexOf("v=") >= 0) {
    history.replaceState(null, "", location.pathname + location.hash);
  }
  var scheda = null;
  try {
    scheda = sessionStorage.getItem(comuneChiaveScheda);
    sessionStorage.removeItem(comuneChiaveScheda);
  } catch (errore) {
    scheda = null;
  }
  if (scheda && comuneSchede.indexOf(scheda) >= 0) {
    STATO.schedaAttuale = scheda;
  }
}

// Scarica un file .json sul dispositivo
function scaricaFileJSON(nomeFile, oggetto) {
  var testo = JSON.stringify(oggetto, null, 2);
  var blob = new Blob([testo], { type: "application/json" });
  var indirizzo = URL.createObjectURL(blob);
  var link = crea("a");
  link.href = indirizzo;
  link.download = nomeFile;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(function liberaIndirizzo() {
    URL.revokeObjectURL(indirizzo);
  }, 60000);
}


// ---------- Collegamenti della pagina ----------

// Click sui bottoni delle schede (sia quelli del PC sia quelli del telefono)
function comuneClickPagina(evento) {
  var bersaglio = evento.target;
  if (!bersaglio || !bersaglio.closest) {
    return;
  }
  var bottone = bersaglio.closest(".bottone-scheda");
  if (!bottone) {
    return;
  }
  var nome = bottone.getAttribute("data-scheda");
  if (comuneSchede.indexOf(nome) >= 0) {
    mostraScheda(nome);
  }
}

// Esc chiude la finestra (se un campo usa Esc per sé, chiama preventDefault)
function comuneTasto(evento) {
  if (evento.key === "Escape" && finestraAperta() && !evento.defaultPrevented) {
    chiudiFinestra();
  }
}

// Click sullo sfondo fuori dalla finestra: chiude, ma solo se anche il tocco
// è iniziato sullo sfondo (così selezionare un testo non la chiude per sbaglio)
function comunePremutoSfondo(evento) {
  comunePremutoSuSfondo = evento.target === evento.currentTarget;
}

function comuneClickSfondo(evento) {
  if (evento.target === evento.currentTarget && comunePremutoSuSfondo) {
    chiudiFinestra();
  }
  comunePremutoSuSfondo = false;
}

// Quando l'app torna visibile (per esempio dopo WhatsApp): dati nuovi e aggiornamenti
function comuneQuandoTorna() {
  if (document.visibilityState !== "visible" || !comuneUtenteDentro()) {
    return;
  }
  // "visibilitychange" e "focus" arrivano spesso insieme: basta una volta
  if (Date.now() - comuneUltimoRitorno < 5000) {
    return;
  }
  comuneUltimoRitorno = Date.now();
  ricaricaSchedaAttuale();
  controllaAggiornamento();
}

// Ogni 60 secondi, solo se l'app si vede e lei è dentro
function comuneOgniMinuto() {
  if (document.visibilityState !== "visible" || !comuneUtenteDentro()) {
    return;
  }
  ricaricaSchedaAttuale();
  controllaAggiornamento();
}

function comuneCollegaPagina() {
  document.addEventListener("click", comuneClickPagina);
  document.addEventListener("keydown", comuneTasto);
  var chiudi = document.getElementById("finestra-chiudi");
  if (chiudi) {
    chiudi.addEventListener("click", chiudiFinestra);
  }
  var sfondo = document.getElementById("finestra-sfondo");
  if (sfondo) {
    sfondo.addEventListener("pointerdown", comunePremutoSfondo);
    sfondo.addEventListener("click", comuneClickSfondo);
  }
  document.addEventListener("visibilitychange", comuneQuandoTorna);
  window.addEventListener("focus", comuneQuandoTorna);
  setInterval(comuneOgniMinuto, 60000);
}

comuneDopoAggiornamento();
document.addEventListener("DOMContentLoaded", comuneCollegaPagina);
