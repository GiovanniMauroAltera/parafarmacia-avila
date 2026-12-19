// clienti.js — scheda "Clienti"
//
// La rubrica dei clienti della parafarmacia:
// - l'elenco con la ricerca e il filtro "Avvisi sì / no";
// - la scheda di un cliente, con i dati da modificare, il consenso agli
//   avvisi, lo storico degli ordini, "Scarica i suoi dati" e "Cancella";
// - il modulo "Nuovo cliente", usato anche dalla scheda Ordini;
// - clientiTutti(), che legge tutti i clienti (serve anche a Ordini e Avvisi).
//
// Usa le funzioni comuni di comune.js e, da ordini.js, apriNuovoOrdine e
// ordiniCreaEtichettaStato (la pillola dello stato di un ordine).
// clientiPagliaio, clientiParoleTrovate e clientiNomeCompleto le usa anche ordini.js.


// ---------- Variabili del file ----------

// Il filtro scelto: "tutti", "si" (avvisi sì) oppure "no" (avvisi no)
var clientiFiltroScelto = "tutti";

// Il testo scritto nella ricerca (resta tra un ridisegno e l'altro)
var clientiTestoCerca = "";

// Gli ultimi dati letti:
// { clienti: [...], pagliai: [...], aperti: { idCliente: { in_attesa: n, arrivato: n } } }
var clientiDati = null;

// Numero del disegno (vedi disegnaOrdini: se ne parte uno nuovo, il vecchio si ferma)
var clientiNumeroDisegno = 0;

// Dove stanno le pillole dei filtri e le carte
var clientiContenitoreFiltri = null;
var clientiContenitoreElenco = null;

// Quante carte mostriamo al massimo (con tanti clienti si usa la ricerca)
var clientiMassimoCarte = 200;

// Supabase dà al massimo 1000 righe per volta
var clientiPagina = 1000;


// ---------- Lettura dei clienti ----------

// Legge tutti i clienti, ordinati per nome. Restituisce l'elenco, oppure []
// se il database non risponde (il messaggio d'errore lo mostra controllaErrore).
async function clientiTutti() {
  const clienti = await clientiLeggiTutti();
  if (clienti === null) {
    return [];
  }
  return clienti;
}

// Legge i clienti a "pagine" di 1000, in ordine di id, finché ne arrivano
// meno di 1000; poi li ordina per nome. Restituisce null se c'è un errore.
async function clientiLeggiTutti() {
  const tutti = [];
  const visti = {};
  let ultimoId = null;
  let altri = true;
  let giri = 0;
  while (altri && giri < 100) {
    giri = giri + 1;
    let richiesta = db().from("clienti").select("*");
    if (ultimoId !== null) {
      richiesta = richiesta.gte("id", ultimoId);
    }
    const risposta = await richiesta.order("id", { ascending: true }).limit(clientiPagina);
    if (controllaErrore(risposta, "Non riesco a leggere i clienti. Controlla la connessione e riprova.")) {
      return null;
    }
    const righe = risposta.data || [];
    for (let i = 0; i < righe.length; i++) {
      // con gte la prima riga di una pagina è l'ultima della pagina prima
      if (!visti[righe[i].id]) {
        visti[righe[i].id] = true;
        tutti.push(righe[i]);
      }
    }
    if (righe.length < clientiPagina) {
      altri = false;
    } else {
      ultimoId = righe[righe.length - 1].id;
    }
  }

  // Ordiniamo per nome (e cognome), senza badare a maiuscole e accenti
  const chiavi = {};
  for (let i = 0; i < tutti.length; i++) {
    chiavi[tutti[i].id] = normalizzaTesto(clientiNomeCompleto(tutti[i]));
  }
  tutti.sort(function (a, b) {
    if (chiavi[a.id] < chiavi[b.id]) {
      return -1;
    }
    if (chiavi[a.id] > chiavi[b.id]) {
      return 1;
    }
    return 0;
  });
  return tutti;
}

// "Maria Rossi" (o solo "Maria" se manca il cognome)
function clientiNomeCompleto(cliente) {
  let cognome = "";
  if (cliente.cognome) {
    cognome = cliente.cognome;
  }
  return (cliente.nome + " " + cognome).trim();
}


// ---------- Ricerca (usata anche da ordini.js) ----------

// Il testo in cui cercare un cliente: nome, cognome e telefono
function clientiPagliaio(cliente) {
  let telefono = "";
  if (cliente.telefono) {
    telefono = cliente.telefono;
  }
  return normalizzaTesto(clientiNomeCompleto(cliente)) + " " + telefono;
}

// true se ogni parola cercata si trova nel "pagliaio".
// Per esempio "maria 333" trova "maria rossi 393331234567".
function clientiParoleTrovate(testoRicerca, pagliaio) {
  const parole = normalizzaTesto(testoRicerca).split(" ");
  for (let i = 0; i < parole.length; i++) {
    if (parole[i] !== "" && !clientiParolaTrovata(parole[i], pagliaio)) {
      return false;
    }
  }
  return true;
}

// Una parola sola. Se è un numero scritto con +, trattini o parentesi
// ("+39", "(333)") cerchiamo solo le cifre.
function clientiParolaTrovata(parola, pagliaio) {
  if (pagliaio.indexOf(parola) >= 0) {
    return true;
  }
  if (/^[0-9+().\/-]+$/.test(parola)) {
    const cifre = parola.replace(/[^0-9]/g, "");
    if (cifre !== "" && pagliaio.indexOf(cifre) >= 0) {
      return true;
    }
  }
  return false;
}


// ---------- Disegno della scheda ----------

// Disegna la scheda Clienti dentro #scheda-clienti
async function disegnaClienti() {
  const sezione = document.getElementById("scheda-clienti");
  if (!sezione) {
    return;
  }
  clientiNumeroDisegno = clientiNumeroDisegno + 1;
  const numero = clientiNumeroDisegno;

  if (sezione.childElementCount === 0) {
    sezione.appendChild(crea("p", "vuoto", "Carico i clienti..."));
  }

  const dati = await clientiCarica();
  if (numero !== clientiNumeroDisegno) {
    return;
  }
  if (dati === null) {
    clientiMostraErroreCaricamento(sezione);
    return;
  }
  clientiDati = dati;

  svuota(sezione);
  sezione.appendChild(clientiCreaBarra());
  clientiContenitoreFiltri = crea("div", "filtri");
  clientiContenitoreFiltri.setAttribute("role", "group");
  clientiContenitoreFiltri.setAttribute("aria-label", "Filtra i clienti");
  sezione.appendChild(clientiContenitoreFiltri);
  clientiContenitoreElenco = crea("div", "elenco");
  sezione.appendChild(clientiContenitoreElenco);
  clientiDisegnaElenco();
}

// Legge i clienti e conta i loro ordini aperti (in attesa e arrivati)
async function clientiCarica() {
  const clienti = await clientiLeggiTutti();
  if (clienti === null) {
    return null;
  }
  const risposta = await db().from("ordini").select("cliente_id,stato").in("stato", ["in_attesa", "arrivato"]);
  if (controllaErrore(risposta, "Non riesco a leggere gli ordini dei clienti. Controlla la connessione e riprova.")) {
    return null;
  }
  const aperti = {};
  const righe = risposta.data || [];
  for (let i = 0; i < righe.length; i++) {
    const id = righe[i].cliente_id;
    if (!aperti[id]) {
      aperti[id] = { in_attesa: 0, arrivato: 0 };
    }
    if (righe[i].stato === "in_attesa") {
      aperti[id].in_attesa = aperti[id].in_attesa + 1;
    } else {
      aperti[id].arrivato = aperti[id].arrivato + 1;
    }
  }
  // Il testo di ricerca di ogni cliente, preparato una volta sola
  const pagliai = [];
  for (let i = 0; i < clienti.length; i++) {
    pagliai.push(clientiPagliaio(clienti[i]));
  }
  return { clienti: clienti, pagliai: pagliai, aperti: aperti };
}

// Se il database non risponde la prima volta, mostriamo "Riprova"
function clientiMostraErroreCaricamento(sezione) {
  if (clientiDati !== null) {
    return;
  }
  svuota(sezione);
  const riquadro = crea("div", "riquadro-errore");
  riquadro.appendChild(clientiParagrafo("Non riesco a leggere i clienti. Controlla la connessione a internet."));
  riquadro.appendChild(creaBottone("Riprova", "bottone-principale", function () {
    disegnaClienti();
  }));
  sezione.appendChild(riquadro);
}

// La riga in cima: titolo, numero totale, "+ Nuovo cliente" e ricerca
function clientiCreaBarra() {
  const barra = crea("div", "barra-strumenti");
  barra.appendChild(crea("h2", "titolo-scheda", "Clienti"));

  let totale = clientiDati.clienti.length + " clienti";
  if (clientiDati.clienti.length === 1) {
    totale = "1 cliente";
  }
  barra.appendChild(crea("span", "pillola", totale));

  barra.appendChild(creaBottone("+ Nuovo cliente", "bottone-principale", function () {
    apriNuovoCliente();
  }));

  const cerca = crea("input", "campo-cerca");
  cerca.type = "search";
  cerca.placeholder = "Cerca per nome, cognome o telefono";
  cerca.setAttribute("aria-label", "Cerca tra i clienti");
  cerca.setAttribute("autocomplete", "off");
  cerca.value = clientiTestoCerca;
  cerca.addEventListener("input", function () {
    clientiTestoCerca = cerca.value;
    clientiDisegnaElenco();
  });
  barra.appendChild(cerca);
  return barra;
}

// Ridisegna i filtri e le carte (senza rileggere il database)
function clientiDisegnaElenco() {
  if (clientiDati === null || clientiContenitoreElenco === null) {
    return;
  }

  // 1. I clienti che vanno bene con la ricerca
  const trovati = [];
  let quantiSi = 0;
  let quantiNo = 0;
  const cercato = clientiTestoCerca.trim();
  for (let i = 0; i < clientiDati.clienti.length; i++) {
    const cliente = clientiDati.clienti[i];
    if (cercato === "" || clientiParoleTrovate(cercato, clientiDati.pagliai[i])) {
      trovati.push(cliente);
      if (cliente.consenso === true) {
        quantiSi = quantiSi + 1;
      } else {
        quantiNo = quantiNo + 1;
      }
    }
  }

  // 2. I filtri
  svuota(clientiContenitoreFiltri);
  clientiAggiungiFiltro("tutti", "Tutti", trovati.length);
  clientiAggiungiFiltro("si", "Avvisi sì", quantiSi);
  clientiAggiungiFiltro("no", "Avvisi no", quantiNo);

  // 3. Solo quelli del filtro scelto
  const daMostrare = [];
  for (let i = 0; i < trovati.length; i++) {
    const consenso = trovati[i].consenso === true;
    if (clientiFiltroScelto === "tutti" ||
      (clientiFiltroScelto === "si" && consenso) ||
      (clientiFiltroScelto === "no" && !consenso)) {
      daMostrare.push(trovati[i]);
    }
  }

  // 4. Le carte (al massimo clientiMassimoCarte)
  svuota(clientiContenitoreElenco);
  if (daMostrare.length === 0) {
    clientiContenitoreElenco.appendChild(crea("p", "vuoto", clientiTestoVuoto()));
  }
  for (let i = 0; i < daMostrare.length && i < clientiMassimoCarte; i++) {
    clientiContenitoreElenco.appendChild(clientiCreaCarta(daMostrare[i]));
  }
  if (daMostrare.length > clientiMassimoCarte) {
    clientiContenitoreElenco.appendChild(crea("p", "campo-aiuto",
      "Vedi i primi " + clientiMassimoCarte + " clienti su " + daMostrare.length +
      ": scrivi nella ricerca per trovare gli altri."));
  }
}

// Una pillola del filtro, per esempio "Avvisi sì (12)"
function clientiAggiungiFiltro(valore, etichetta, numero) {
  const pillola = crea("button", "filtro", etichetta + " (" + numero + ")");
  pillola.type = "button";
  if (clientiFiltroScelto === valore) {
    pillola.classList.add("attivo");
    pillola.setAttribute("aria-pressed", "true");
  } else {
    pillola.setAttribute("aria-pressed", "false");
  }
  pillola.addEventListener("click", function () {
    clientiFiltroScelto = valore;
    clientiDisegnaElenco();
    const attiva = clientiContenitoreFiltri.querySelector(".filtro.attivo");
    if (attiva) {
      attiva.focus();
    }
  });
  clientiContenitoreFiltri.appendChild(pillola);
}

// Il testo quando non c'è nessun cliente da mostrare
function clientiTestoVuoto() {
  const cercato = clientiTestoCerca.trim();
  if (cercato !== "") {
    return "Nessun cliente trovato per “" + cercato + "”.";
  }
  if (clientiFiltroScelto === "si") {
    return "Nessun cliente ha ancora detto sì agli avvisi.";
  }
  if (clientiFiltroScelto === "no") {
    return "Tutti i clienti hanno detto sì agli avvisi.";
  }
  return "Ancora nessun cliente. Premi “+ Nuovo cliente” per aggiungere il primo.";
}

// Un paragrafo con del testo (sempre come testo, mai come HTML)
function clientiParagrafo(testo) {
  const paragrafo = crea("p");
  paragrafo.textContent = testo;
  return paragrafo;
}

// La carta di un cliente: un click apre la sua scheda
function clientiCreaCarta(cliente) {
  const carta = crea("div", "carta");
  carta.tabIndex = 0;
  carta.setAttribute("role", "button");

  const titolo = crea("div", "carta-titolo");
  const nome = crea("span");
  nome.textContent = clientiNomeCompleto(cliente);
  titolo.appendChild(nome);
  titolo.appendChild(document.createTextNode(" "));
  let avvisi = "Avvisi: no";
  if (cliente.consenso === true) {
    avvisi = "Avvisi: sì";
  }
  titolo.appendChild(crea("span", "pillola", avvisi));
  carta.appendChild(titolo);

  carta.appendChild(crea("p", "carta-sotto", telefonoLeggibile(cliente.telefono)));
  carta.appendChild(crea("p", "carta-sotto", clientiTestoOrdiniAperti(clientiDati.aperti[cliente.id])));
  if (cliente.ultimo_ordine) {
    carta.appendChild(crea("p", "carta-sotto", "Ultimo ordine: " + formattaData(cliente.ultimo_ordine)));
  } else {
    carta.appendChild(crea("p", "carta-sotto", "Nessun ordine finora"));
  }

  carta.addEventListener("click", function () {
    apriSchedaCliente(cliente.id);
  });
  carta.addEventListener("keydown", function (evento) {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      apriSchedaCliente(cliente.id);
    }
  });
  return carta;
}

// "Ordini aperti: 2 (1 in attesa, 1 arrivato)" oppure "Nessun ordine aperto"
function clientiTestoOrdiniAperti(conti) {
  if (!conti) {
    return "Nessun ordine aperto";
  }
  const totale = conti.in_attesa + conti.arrivato;
  if (totale === 0) {
    return "Nessun ordine aperto";
  }
  const pezzi = [];
  if (conti.in_attesa > 0) {
    pezzi.push(conti.in_attesa + " in attesa");
  }
  if (conti.arrivato === 1) {
    pezzi.push("1 arrivato");
  } else if (conti.arrivato > 1) {
    pezzi.push(conti.arrivato + " arrivati");
  }
  return "Ordini aperti: " + totale + " (" + pezzi.join(", ") + ")";
}

// Ridisegna la scheda che lei sta guardando (Clienti o Ordini)
function clientiRidisegnaScheda() {
  if (STATO.schedaAttuale === "clienti") {
    disegnaClienti();
  } else if (STATO.schedaAttuale === "ordini") {
    disegnaOrdini();
  }
}


// ---------- Campi del cliente (per "Nuovo cliente" e per la scheda) ----------

// Aggiunge un campo con il suo messaggio di errore (nascosto)
function clientiAggiungiCampo(modulo, etichetta, tipo, valore, aiuto) {
  let testo = "";
  if (valore) {
    testo = valore;
  }
  const campo = creaCampo(etichetta, tipo, testo, aiuto);
  const errore = crea("div", "campo-errore");
  errore.hidden = true;
  campo.contenitore.appendChild(errore);
  modulo.appendChild(campo.contenitore);
  return { input: campo.input, errore: errore, contenitore: campo.contenitore };
}

// Crea i campi del cliente dentro "modulo" e restituisce un oggetto con gli input.
// "cliente" ha i valori di partenza (per un cliente nuovo sono vuoti).
function clientiCreaCampi(modulo, cliente) {
  const campi = {};

  campi.nome = clientiAggiungiCampo(modulo, "Nome", "text", cliente.nome,
    "È il nome che compare nei messaggi, per esempio “Maria”.");
  campi.nome.input.maxLength = 80;
  campi.nome.input.setAttribute("autocomplete", "off");

  campi.cognome = clientiAggiungiCampo(modulo, "Cognome", "text", cliente.cognome);
  campi.cognome.input.maxLength = 80;
  campi.cognome.input.setAttribute("autocomplete", "off");

  campi.telefono = clientiAggiungiCampo(modulo, "Telefono (WhatsApp)", "tel", cliente.telefono,
    "Il cellulare, per esempio 333 123 4567. Per un numero straniero scrivi anche il prefisso, per esempio +41 79 123 45 67.");
  campi.telefono.input.maxLength = 25;
  campi.telefono.input.setAttribute("autocomplete", "off");
  campi.telefono.input.setAttribute("inputmode", "tel");
  // Sotto il campo: come verrà salvato il numero
  campi.anteprimaTelefono = crea("div", "campo-aiuto");
  campi.telefono.contenitore.appendChild(campi.anteprimaTelefono);
  campi.telefono.input.addEventListener("input", function () {
    clientiAggiornaAnteprimaTelefono(campi);
  });
  clientiAggiornaAnteprimaTelefono(campi);

  // Il consenso agli avvisi e alle offerte
  campi.zonaConsenso = crea("div");
  const casella = crea("label", "casella");
  campi.consenso = crea("input");
  campi.consenso.type = "checkbox";
  campi.consenso.checked = cliente.consenso === true;
  casella.appendChild(campi.consenso);
  const testoCasella = crea("span");
  testoCasella.textContent = " Ha detto sì a ricevere avvisi e offerte su WhatsApp (chiediglielo a voce e dagli l'informativa)";
  casella.appendChild(testoCasella);
  campi.zonaConsenso.appendChild(casella);
  campi.aiutoConsenso = crea("p", "campo-aiuto", "Senza il sì riceve solo il messaggio quando arriva il suo ordine.");
  campi.zonaConsenso.appendChild(campi.aiutoConsenso);
  modulo.appendChild(campi.zonaConsenso);

  campi.note = clientiAggiungiCampo(modulo, "Note", "textarea", cliente.note,
    "Solo cose utili per il servizio, per esempio “preferisce passare di pomeriggio”.");
  campi.note.input.maxLength = 500;

  // Il riquadro per il numero già usato da un altro cliente
  campi.avvisoDoppio = crea("div", "riquadro-attenzione");
  campi.avvisoDoppio.hidden = true;
  modulo.appendChild(campi.avvisoDoppio);

  return campi;
}

// Mostra sotto il campo come diventa il numero ("Su WhatsApp: +39 333 123 4567")
function clientiAggiornaAnteprimaTelefono(campi) {
  const scritto = campi.telefono.input.value.trim();
  if (scritto === "") {
    campi.anteprimaTelefono.textContent = "";
    campi.anteprimaTelefono.hidden = true;
    return;
  }
  campi.anteprimaTelefono.hidden = false;
  const cifre = normalizzaTelefono(scritto);
  if (cifre === null) {
    campi.anteprimaTelefono.textContent = "Questo numero non sembra giusto: controlla le cifre.";
  } else {
    campi.anteprimaTelefono.textContent = "Su WhatsApp: " + telefonoLeggibile(cifre);
  }
}

function clientiMostraErrore(campo, testo) {
  campo.errore.textContent = testo;
  campo.errore.hidden = false;
}

function clientiNascondiErrore(campo) {
  campo.errore.textContent = "";
  campo.errore.hidden = true;
}

// Controlla i campi. Restituisce i valori puliti, oppure null se c'è un errore
// (e in quel caso mostra il messaggio sotto il campo sbagliato).
function clientiLeggiCampi(campi) {
  let primoSbagliato = null;
  clientiNascondiErrore(campi.nome);
  clientiNascondiErrore(campi.cognome);
  clientiNascondiErrore(campi.telefono);
  clientiNascondiErrore(campi.note);

  const nome = campi.nome.input.value.trim();
  const cognome = campi.cognome.input.value.trim();
  const telefonoScritto = campi.telefono.input.value.trim();
  const note = campi.note.input.value.trim();

  if (nome === "") {
    clientiMostraErrore(campi.nome, "Scrivi il nome: è quello che compare nei messaggi.");
    primoSbagliato = campi.nome.input;
  } else if (nome.length > 80) {
    clientiMostraErrore(campi.nome, "Il nome è troppo lungo (al massimo 80 caratteri).");
    primoSbagliato = campi.nome.input;
  }

  if (cognome.length > 80) {
    clientiMostraErrore(campi.cognome, "Il cognome è troppo lungo (al massimo 80 caratteri).");
    if (primoSbagliato === null) {
      primoSbagliato = campi.cognome.input;
    }
  }

  let telefono = null;
  if (telefonoScritto === "") {
    clientiMostraErrore(campi.telefono, "Scrivi il numero di telefono: serve per WhatsApp.");
  } else {
    telefono = normalizzaTelefono(telefonoScritto);
    if (telefono === null) {
      clientiMostraErrore(campi.telefono,
        "Questo numero non va bene. Scrivilo così: 333 123 4567 (cellulare italiano), " +
        "oppure con il prefisso del paese, per esempio +41 79 123 45 67.");
    }
  }
  if (telefono === null && primoSbagliato === null) {
    primoSbagliato = campi.telefono.input;
  }

  if (note.length > 500) {
    clientiMostraErrore(campi.note, "Le note sono troppo lunghe (al massimo 500 caratteri).");
    if (primoSbagliato === null) {
      primoSbagliato = campi.note.input;
    }
  }

  if (primoSbagliato !== null) {
    primoSbagliato.focus();
    return null;
  }
  return {
    nome: nome,
    cognome: cognome,
    telefono: telefono,
    note: note,
    consenso: campi.consenso.checked
  };
}

// Cerca altri clienti con lo stesso numero. Restituisce l'elenco (anche vuoto)
// oppure null se il database non risponde.
async function clientiCercaStessoNumero(telefono, idDaEscludere) {
  let richiesta = db().from("clienti").select("id,nome,cognome").eq("telefono", telefono);
  if (idDaEscludere) {
    richiesta = richiesta.neq("id", idDaEscludere);
  }
  const risposta = await richiesta;
  if (controllaErrore(risposta, "Non riesco a controllare se il numero è già in rubrica. Riprova.")) {
    return null;
  }
  return risposta.data || [];
}

// Se il numero è già di un altro cliente lo diciamo, ma al secondo "Salva" lo
// permettiamo (mamma e figlia possono avere lo stesso numero).
// Restituisce true se bisogna fermarsi.
function clientiDeveAvvisareDoppio(campi, stato, telefono, uguali) {
  if (uguali.length === 0 || stato.numeroConfermato === telefono) {
    campi.avvisoDoppio.hidden = true;
    return false;
  }
  stato.numeroConfermato = telefono;
  const nomi = [];
  for (let i = 0; i < uguali.length; i++) {
    nomi.push(clientiNomeCompleto(uguali[i]));
  }
  campi.avvisoDoppio.textContent = "Questo numero è già di " + nomi.join(", ") +
    ". Se è un'altra persona con lo stesso numero (per esempio mamma e figlia), premi ancora “Salva”.";
  campi.avvisoDoppio.hidden = false;
  return true;
}


// ---------- Nuovo cliente ----------

// Apre la finestra "Nuovo cliente". Dopo il salvataggio chiama alSalvato(cliente),
// se c'è; altrimenti ridisegna la scheda.
// testoIniziale (facoltativo): quello che lei aveva scritto cercando il cliente
// nel modulo dell'ordine; diventa nome e cognome, oppure il telefono.
function apriNuovoCliente(alSalvato, testoIniziale) {
  const corpo = apriFinestra("Nuovo cliente");
  const modulo = crea("div", "modulo");
  corpo.appendChild(modulo);

  const campi = clientiCreaCampi(modulo, clientiValoriIniziali(testoIniziale));
  const stato = { numeroConfermato: null };

  const riga = crea("div", "riga-bottoni");
  const salva = creaBottone("Salva", "bottone-principale", function () {
    clientiSalvaNuovo(campi, stato, salva, alSalvato);
  });
  riga.appendChild(salva);
  riga.appendChild(creaBottone("Annulla", "bottone-secondario", function () {
    chiudiFinestra();
  }));
  modulo.appendChild(riga);

  if (!eTelefono()) {
    campi.nome.input.focus();
  }
}

// I valori di partenza del modulo "Nuovo cliente"
function clientiValoriIniziali(testo) {
  const valori = { nome: "", cognome: "", telefono: "", note: "", consenso: false };
  if (typeof testo !== "string") {
    return valori;
  }
  const pulito = testo.trim();
  if (pulito === "") {
    return valori;
  }
  // Solo cifre, spazi e simboli: è un numero di telefono
  if (/^[0-9+().\/\s-]+$/.test(pulito)) {
    valori.telefono = pulito;
    return valori;
  }
  // Altrimenti la prima parola è il nome e il resto è il cognome
  const spazio = pulito.indexOf(" ");
  if (spazio < 0) {
    valori.nome = clientiMaiuscola(pulito);
  } else {
    valori.nome = clientiMaiuscola(pulito.substring(0, spazio));
    valori.cognome = clientiMaiuscola(pulito.substring(spazio + 1).trim());
  }
  return valori;
}

// "maria" diventa "Maria"
function clientiMaiuscola(testo) {
  if (testo === "") {
    return testo;
  }
  return testo.charAt(0).toUpperCase() + testo.substring(1);
}

// Salva il cliente nuovo
async function clientiSalvaNuovo(campi, stato, bottone, alSalvato) {
  const valori = clientiLeggiCampi(campi);
  if (valori === null) {
    return;
  }
  bottone.disabled = true;
  const uguali = await clientiCercaStessoNumero(valori.telefono, null);
  if (uguali === null || clientiDeveAvvisareDoppio(campi, stato, valori.telefono, uguali)) {
    bottone.disabled = false;
    return;
  }

  const nuovo = {
    nome: valori.nome,
    cognome: valori.cognome,
    telefono: valori.telefono,
    note: valori.note,
    consenso: valori.consenso
  };
  if (valori.consenso) {
    nuovo.consenso_data = new Date().toISOString();
  }
  const risposta = await db().from("clienti").insert(nuovo).select().single();
  bottone.disabled = false;
  if (controllaErrore(risposta, "Il cliente non è stato salvato: controlla la connessione e riprova.")) {
    return;
  }

  chiudiFinestra();
  mostraMessaggio("Cliente salvato: " + clientiNomeCompleto(risposta.data) + ".", "ok");
  if (typeof alSalvato === "function") {
    alSalvato(risposta.data);
  } else {
    clientiRidisegnaScheda();
  }
}


// ---------- Scheda di un cliente ----------

// Apre la finestra con i dati di un cliente e il suo storico
async function apriSchedaCliente(clienteId) {
  const corpo = apriFinestra("Scheda cliente");
  const attesa = crea("p", "vuoto", "Carico i dati del cliente...");
  corpo.appendChild(attesa);

  const rispostaCliente = await db().from("clienti").select("*").eq("id", clienteId).maybeSingle();
  // Se nel frattempo lei ha chiuso la finestra o ne ha aperta un'altra, ci fermiamo
  if (!attesa.isConnected || !finestraAperta()) {
    return;
  }
  if (controllaErrore(rispostaCliente, "Non riesco a leggere il cliente. Riprova.")) {
    attesa.textContent = "Non riesco a leggere il cliente. Chiudi e riprova.";
    return;
  }
  const cliente = rispostaCliente.data;
  if (!cliente) {
    attesa.textContent = "Questo cliente non c'è più: forse è stato cancellato.";
    return;
  }

  const rispostaOrdini = await db().from("ordini").select("*")
    .eq("cliente_id", clienteId)
    .order("creato", { ascending: false });
  if (!attesa.isConnected || !finestraAperta()) {
    return;
  }
  if (controllaErrore(rispostaOrdini, "Non riesco a leggere gli ordini del cliente. Riprova.")) {
    attesa.textContent = "Non riesco a leggere gli ordini del cliente. Chiudi e riprova.";
    return;
  }

  // Nel titolo della finestra mettiamo il nome
  const titolo = document.getElementById("finestra-titolo");
  if (titolo) {
    titolo.textContent = clientiNomeCompleto(cliente);
  }
  svuota(corpo);
  clientiDisegnaScheda(corpo, cliente, rispostaOrdini.data || []);
}

// Il testo sotto la casella del consenso
function clientiTestoConsenso(consenso, data) {
  if (consenso) {
    if (data) {
      return "Ha detto sì il " + formattaData(data) + ".";
    }
    return "Ha detto sì.";
  }
  if (data) {
    return "Ha detto no (o ha scritto STOP) il " + formattaData(data) +
      ": riceve solo il messaggio quando arriva il suo ordine.";
  }
  return "Non ha ancora detto sì: per ora riceve solo il messaggio quando arriva il suo ordine.";
}

// Disegna la scheda del cliente dentro la finestra
function clientiDisegnaScheda(corpo, cliente, ordini) {
  const stato = {
    cliente: cliente,
    consensoOriginale: cliente.consenso === true,
    dataConsenso: cliente.consenso_data,
    numeroConfermato: null,
    campi: null
  };

  if (normalizzaTelefono(cliente.telefono) === null) {
    corpo.appendChild(crea("div", "riquadro-attenzione",
      "Questo numero non va bene per WhatsApp: correggilo qui sotto e premi “Salva”."));
  }

  // I dati da modificare
  const modulo = crea("div", "modulo");
  corpo.appendChild(modulo);
  const campi = clientiCreaCampi(modulo, cliente);
  stato.campi = campi;
  campi.aiutoConsenso.textContent = clientiTestoConsenso(stato.consensoOriginale, stato.dataConsenso);
  campi.consenso.addEventListener("change", function () {
    if (campi.consenso.checked === stato.consensoOriginale) {
      campi.aiutoConsenso.textContent = clientiTestoConsenso(stato.consensoOriginale, stato.dataConsenso);
    } else {
      campi.aiutoConsenso.textContent = "Hai cambiato la risposta: premi “Salva” per salvarla (con la data di oggi).";
    }
  });

  // Bottone rapido "Ha scritto STOP" (solo se adesso ha detto sì)
  if (stato.consensoOriginale) {
    const stop = creaBottone("Ha scritto STOP", "bottone-secondario", function () {
      clientiSegnaStop(stato, stop);
    });
    stop.classList.add("bottone-piccolo");
    campi.zonaConsenso.appendChild(stop);
  }

  const riga = crea("div", "riga-bottoni");
  const salva = creaBottone("Salva", "bottone-principale", function () {
    clientiSalvaScheda(stato, salva);
  });
  riga.appendChild(salva);
  riga.appendChild(creaBottone("+ Nuovo ordine per questo cliente", "bottone-secondario", function () {
    apriNuovoOrdine(cliente.id);
  }));
  modulo.appendChild(riga);

  // Qualche informazione
  if (cliente.creato) {
    corpo.appendChild(crea("p", "campo-aiuto", "Cliente dal " + formattaData(cliente.creato) + "."));
  }
  if (cliente.invitato_a_salvare) {
    corpo.appendChild(crea("p", "campo-aiuto", "Ha già ricevuto la frase per salvare il numero in rubrica."));
  } else {
    corpo.appendChild(crea("p", "campo-aiuto", "Non ha ancora ricevuto la frase per salvare il numero in rubrica."));
  }

  // Lo storico degli ordini
  corpo.appendChild(crea("h3", "sezione-titolo", "I suoi ordini (" + ordini.length + ")"));
  const elenco = crea("div", "elenco");
  if (ordini.length === 0) {
    elenco.appendChild(crea("p", "vuoto", "Nessun ordine."));
  }
  for (let i = 0; i < ordini.length; i++) {
    elenco.appendChild(clientiCreaRigaOrdine(ordini[i]));
  }
  corpo.appendChild(elenco);

  // I suoi dati (privacy)
  corpo.appendChild(crea("h3", "sezione-titolo", "I suoi dati"));
  corpo.appendChild(crea("p", "campo-aiuto",
    "Se il cliente chiede i suoi dati, scaricali e mandaglieli. " +
    "Se chiede di essere cancellato, usa “Cancella cliente e ordini”."));
  const rigaDati = crea("div", "riga-bottoni");
  const scarica = creaBottone("Scarica i suoi dati", "bottone-secondario", function () {
    clientiScaricaDati(cliente, scarica);
  });
  rigaDati.appendChild(scarica);
  const cancella = creaBottone("Cancella cliente e ordini", "bottone-pericolo", function () {
    if (!confermaConDoppioTocco(cancella, "Tocca ancora per cancellare tutto",
      "Cancelli " + clientiNomeCompleto(cliente) + " e anche tutti i suoi ordini. Non si può annullare.")) {
      return;
    }
    clientiCancella(cliente, cancella);
  });
  rigaDati.appendChild(cancella);
  corpo.appendChild(rigaDati);
}

// Una riga dello storico: prodotto, stato e date
function clientiCreaRigaOrdine(ordine) {
  const carta = crea("div", "carta");
  const titolo = crea("div", "carta-titolo");
  const prodotto = crea("span");
  prodotto.textContent = ordine.prodotto + " × " + ordine.quantita;
  titolo.appendChild(prodotto);
  titolo.appendChild(document.createTextNode(" "));
  titolo.appendChild(ordiniCreaEtichettaStato(ordine.stato));
  carta.appendChild(titolo);

  let date = "Ordinato il " + formattaData(ordine.creato);
  if (ordine.avvisato_il) {
    date = date + ", avvisato il " + formattaData(ordine.avvisato_il);
  }
  if (ordine.ritirato_il) {
    date = date + ", ritirato il " + formattaData(ordine.ritirato_il);
  }
  carta.appendChild(crea("p", "carta-sotto", date));
  if (ordine.note) {
    carta.appendChild(crea("p", "carta-sotto", "Note: " + ordine.note));
  }
  return carta;
}

// Salva le modifiche della scheda
async function clientiSalvaScheda(stato, bottone) {
  const valori = clientiLeggiCampi(stato.campi);
  if (valori === null) {
    return;
  }
  bottone.disabled = true;

  // Il controllo del numero doppio solo se lei l'ha cambiato
  if (valori.telefono !== stato.cliente.telefono) {
    const uguali = await clientiCercaStessoNumero(valori.telefono, stato.cliente.id);
    if (uguali === null || clientiDeveAvvisareDoppio(stato.campi, stato, valori.telefono, uguali)) {
      bottone.disabled = false;
      return;
    }
  }

  const modifiche = {
    nome: valori.nome,
    cognome: valori.cognome,
    telefono: valori.telefono,
    note: valori.note
  };
  // Se il consenso è cambiato, salviamo anche quando
  if (valori.consenso !== stato.consensoOriginale) {
    modifiche.consenso = valori.consenso;
    modifiche.consenso_data = new Date().toISOString();
  }
  const risposta = await db().from("clienti").update(modifiche).eq("id", stato.cliente.id).select().single();
  bottone.disabled = false;
  if (controllaErrore(risposta, "Le modifiche non sono state salvate: controlla la connessione e riprova.")) {
    return;
  }
  chiudiFinestra();
  mostraMessaggio("Modifiche salvate.", "ok");
  clientiRidisegnaScheda();
}

// "Ha scritto STOP": niente più avvisi e offerte, salvato subito
async function clientiSegnaStop(stato, bottone) {
  bottone.disabled = true;
  const adesso = new Date().toISOString();
  const risposta = await db().from("clienti")
    .update({ consenso: false, consenso_data: adesso })
    .eq("id", stato.cliente.id)
    .select()
    .single();
  bottone.disabled = false;
  if (controllaErrore(risposta, "Non sono riuscito a salvare lo STOP: controlla la connessione e riprova.")) {
    return;
  }
  stato.consensoOriginale = false;
  stato.dataConsenso = adesso;
  stato.campi.consenso.checked = false;
  stato.campi.aiutoConsenso.textContent = clientiTestoConsenso(false, adesso);
  bottone.hidden = true;
  mostraMessaggio(stato.cliente.nome + " non riceverà più avvisi e offerte.", "ok");
  clientiRidisegnaScheda();
}

// "Scarica i suoi dati": un file .json con il cliente e i suoi ordini
async function clientiScaricaDati(cliente, bottone) {
  bottone.disabled = true;
  const risposta = await db().rpc("dati_cliente", { p_cliente_id: cliente.id });
  bottone.disabled = false;
  if (controllaErrore(risposta, "Non riesco a preparare i dati del cliente. Riprova.")) {
    return;
  }
  // nome neutro: il nome del cliente non deve comparire tra i file del computer
  scaricaFileJSON("dati-cliente-" + oggiTestoISO() + ".json", risposta.data);
  mostraMessaggio("File scaricato: lo trovi nella cartella dei download.", "ok");
}

// "Cancella cliente e ordini": il database cancella anche i suoi ordini
async function clientiCancella(cliente, bottone) {
  bottone.disabled = true;
  const risposta = await db().from("clienti").delete().eq("id", cliente.id);
  bottone.disabled = false;
  if (controllaErrore(risposta, "Il cliente non è stato cancellato: controlla la connessione e riprova.")) {
    return;
  }
  chiudiFinestra();
  mostraMessaggio("Hai cancellato " + clientiNomeCompleto(cliente) + " e tutti i suoi ordini.", "ok");
  clientiRidisegnaScheda();
}
