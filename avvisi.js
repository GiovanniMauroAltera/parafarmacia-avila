// =====================================================================
// avvisi.js: la scheda "Avvisi"
// ---------------------------------------------------------------------
// Qui la proprietaria manda offerte, chiusure e altri avvisi ai clienti.
// Ogni avviso arriva come chat personale su WhatsApp, un cliente alla volta:
//   1. "+ Nuovo avviso" apre un percorso in 4 passi (tipo, messaggio,
//      destinatari, anteprima);
//   2. alla fine il database crea la "coda": una riga in avvisi e una riga
//      in invii per ogni cliente;
//   3. nella vista della coda si apre la chat del prossimo cliente con il
//      testo già scritto. Lei preme Invio su WhatsApp, torna qui e preme
//      "Fatto, avanti".
// Il punto a cui è arrivata sta nel database: può iniziare dal PC e finire
// dal telefono.
// Funzione pubblica: disegnaAvvisi(). Tutto il resto inizia con "avvisi".
// =====================================================================


// ---------- Variabili del file ----------

// id dell'avviso di cui è aperta la vista della coda (null = si vede l'elenco)
var avvisiCodaAperta = null;

// Dopo il click su "Apri la chat": { avvisoId, invioId, conFraseSalva }.
// Serve a non perdere i bottoni "Fatto / riprova" quando la scheda viene
// ridisegnata (per esempio quando lei torna da WhatsApp).
var avvisiChatAperta = null;

// Frase di festa da mostrare in cima all'elenco quando una coda finisce
var avvisiFesta = null;

// Ogni disegno della scheda ha un numero: se nel frattempo ne parte un altro,
// quello vecchio si ferma e non mescola le cose.
var avvisiNumeroDisegno = 0;

// Conteggi degli avvisi passati: non cambiano più, quindi si leggono una volta
var avvisiMemoriaConteggi = {};

// Dati del percorso "Nuovo avviso" (null quando la finestra è chiusa)
var avvisiNuovo = null;

// Quante volte è stato aperto il percorso: dopo un'attesa serve a capire
// se la finestra è ancora la stessa
var avvisiNumeroPercorso = 0;

// true mentre si aspetta il database dopo "Fatto" o "Salta" (niente doppi click)
var avvisiStoSegnando = false;

var avvisiMassimoTesto = 2000;
var avvisiChiaveCoda = "avvisi-coda-aperta";
var avvisiChiaveChat = "avvisi-chat-aperta";
var avvisiNomiPassi = ["Tipo", "Messaggio", "Destinatari", "Anteprima"];

// I pezzi automatici che si possono inserire nel testo ({prodotto} no:
// negli avvisi non c'è un ordine)
var avvisiPezzi = [
  { etichetta: "+ nome del cliente", pezzo: "{nome}" },
  { etichetta: "+ nome del negozio", pezzo: "{negozio}" },
  { etichetta: "+ orari", pezzo: "{orari}" },
  { etichetta: "+ data", pezzo: "{data}" }
];


// ---------- Memoria della scheda del browser (sessionStorage) ----------

function avvisiLeggiMemoria(chiave) {
  try {
    var testo = window.sessionStorage.getItem(chiave);
    if (testo === null) {
      return null;
    }
    return JSON.parse(testo);
  } catch (errore) {
    return null;
  }
}

function avvisiScriviMemoria(chiave, valore) {
  try {
    if (valore === null) {
      window.sessionStorage.removeItem(chiave);
    } else {
      window.sessionStorage.setItem(chiave, JSON.stringify(valore));
    }
  } catch (errore) {
    // Navigazione privata o memoria piena: l'app funziona lo stesso,
    // solo che dopo un ricaricamento della pagina si riparte dall'elenco.
  }
}

// Controlla che un valore sia un id del database (uuid)
function avvisiEUuid(valore) {
  if (typeof valore !== "string") {
    return false;
  }
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(valore);
}

// Se la pagina è stata ricaricata, riprende la coda e la chat aperte prima
function avvisiRecuperaMemoria() {
  if (avvisiCodaAperta === null) {
    var codaSalvata = avvisiLeggiMemoria(avvisiChiaveCoda);
    if (avvisiEUuid(codaSalvata)) {
      avvisiCodaAperta = codaSalvata;
    }
  }
  if (avvisiChatAperta === null && avvisiCodaAperta !== null) {
    var chatSalvata = avvisiLeggiMemoria(avvisiChiaveChat);
    if (chatSalvata !== null && typeof chatSalvata === "object" &&
        chatSalvata.avvisoId === avvisiCodaAperta && avvisiEUuid(chatSalvata.invioId)) {
      avvisiChatAperta = {
        avvisoId: chatSalvata.avvisoId,
        invioId: chatSalvata.invioId,
        conFraseSalva: chatSalvata.conFraseSalva === true
      };
    }
  }
}

function avvisiImpostaChatAperta(valore) {
  avvisiChatAperta = valore;
  avvisiScriviMemoria(avvisiChiaveChat, valore);
}

function avvisiApriCoda(avvisoId) {
  avvisiCodaAperta = avvisoId;
  avvisiScriviMemoria(avvisiChiaveCoda, avvisoId);
  if (avvisiChatAperta !== null && avvisiChatAperta.avvisoId !== avvisoId) {
    avvisiImpostaChatAperta(null);
  }
  disegnaAvvisi();
  window.scrollTo(0, 0);
}

function avvisiChiudiCoda() {
  avvisiCodaAperta = null;
  avvisiScriviMemoria(avvisiChiaveCoda, null);
  avvisiImpostaChatAperta(null);
}


// ---------- Piccoli aiuti per i testi ----------

function avvisiNomeCompleto(cliente) {
  var nome = cliente.nome || "";
  if (cliente.cognome) {
    nome = nome + " " + cliente.cognome;
  }
  return nome;
}

// Il nome del tipo dell'avviso (se il tipo è stato cancellato, la copia salvata)
function avvisiNomeTipo(avviso) {
  if (avviso.tipo_id) {
    var tipo = tipoDaId(avviso.tipo_id);
    if (tipo) {
      return tipo.nome;
    }
  }
  if (avviso.tipo_nome) {
    return avviso.tipo_nome;
  }
  return "Avviso";
}

// Le prime parole del testo, su una riga sola
function avvisiInizioTesto(testo, quanti) {
  var pulito = String(testo || "").replace(/\s+/g, " ").trim();
  if (pulito.length <= quanti) {
    return pulito;
  }
  return pulito.substring(0, quanti).trim() + "…";
}

// "1 saltato" oppure "3 saltati"
function avvisiContaParola(numero, singolare, plurale) {
  if (numero === 1) {
    return "1 " + singolare;
  }
  return numero + " " + plurale;
}

function avvisiClienti(numero) {
  return avvisiContaParola(numero, "cliente", "clienti");
}

function avvisiLimiteGiornaliero() {
  var limite = 40;
  if (STATO.impostazioni && Number(STATO.impostazioni.limite_giornaliero) > 0) {
    limite = Number(STATO.impostazioni.limite_giornaliero);
  }
  return limite;
}

function avvisiContienePezzo(testo, pezzo) {
  return String(testo || "").indexOf(pezzo) !== -1;
}

// Quanti giorni servono per mandare "quanti" messaggi con il limite al giorno
function avvisiGiorniNecessari(quanti, limite) {
  if (limite < 1) {
    limite = 1;
  }
  return Math.ceil(quanti / limite);
}

function avvisiTrovaPerId(elenco, id) {
  for (var i = 0; i < elenco.length; i++) {
    if (elenco[i].id === id) {
      return elenco[i];
    }
  }
  return null;
}


// ---------- Logica dei destinatari e dei conteggi (senza grafica) ----------

// I tipi che si possono usare negli avvisi: tutti tranne "ordine arrivato"
function avvisiTipiPerAvvisi() {
  var tipi = [];
  for (var i = 0; i < STATO.tipi.length; i++) {
    if (STATO.tipi[i].destinatari !== "singolo") {
      tipi.push(STATO.tipi[i]);
    }
  }
  return tipi;
}

function avvisiSpiegaRegola(regola) {
  if (regola === "consenso") {
    return "Lo riceveranno tutti i clienti che hanno detto sì agli avvisi.";
  }
  if (regola === "consenso_e_ordini") {
    return "Lo riceveranno i clienti che hanno detto sì agli avvisi e anche chi ha un ordine da ritirare (in attesa o arrivato).";
  }
  if (regola === "scelta") {
    return "Scegli tu a chi mandarlo, tra i clienti che hanno detto sì agli avvisi.";
  }
  return "";
}

function avvisiModelliDelTipo(tipoId) {
  var modelli = modelliDelTipo(tipoId);
  if (!modelli) {
    return [];
  }
  return modelli;
}

// Il modello preferito del tipo; se non c'è, il primo; se non ce ne sono, null
function avvisiModelloPreferito(tipoId) {
  var modelli = avvisiModelliDelTipo(tipoId);
  for (var i = 0; i < modelli.length; i++) {
    if (modelli[i].preferito === true) {
      return modelli[i];
    }
  }
  if (modelli.length > 0) {
    return modelli[0];
  }
  return null;
}

// Dagli ordini aperti fa un oggetto { id del cliente: true }
function avvisiMappaOrdiniAperti(ordini) {
  var mappa = {};
  for (var i = 0; i < ordini.length; i++) {
    var stato = ordini[i].stato;
    if (stato === "in_attesa" || stato === "arrivato") {
      mappa[ordini[i].cliente_id] = true;
    }
  }
  return mappa;
}

// Applica la regola del tipo a tutti i clienti.
// Restituisce:
//   candidati: chi può ricevere l'avviso (per "scelta", quelli tra cui scegliere)
//   esclusi:   chi lo riceverebbe ma ha il numero di telefono che non va bene
//   perOrdine: quanti entrano solo perché hanno un ordine da ritirare
function avvisiCalcolaDestinatari(clienti, ordiniAperti, regola) {
  var risultato = { candidati: [], esclusi: [], perOrdine: 0 };
  for (var i = 0; i < clienti.length; i++) {
    var cliente = clienti[i];
    var haConsenso = cliente.consenso === true;
    var haOrdine = ordiniAperti[cliente.id] === true;
    var entra = false;
    if (regola === "consenso" || regola === "scelta") {
      entra = haConsenso;
    } else if (regola === "consenso_e_ordini") {
      entra = haConsenso || haOrdine;
    }
    if (!entra) {
      continue;
    }
    if (normalizzaTelefono(cliente.telefono) === null) {
      risultato.esclusi.push(cliente);
      continue;
    }
    risultato.candidati.push(cliente);
    if (!haConsenso) {
      risultato.perOrdine = risultato.perOrdine + 1;
    }
  }
  return risultato;
}

// Per la regola "scelta": tiene solo i candidati spuntati, nell'ordine dell'elenco
function avvisiApplicaScelta(candidati, scelti) {
  var risultato = [];
  for (var i = 0; i < candidati.length; i++) {
    if (scelti[candidati[i].id] === true) {
      risultato.push(candidati[i]);
    }
  }
  return risultato;
}

// Ricerca per nome, cognome o telefono
function avvisiFiltraRicerca(clienti, ricerca) {
  var cerca = normalizzaTesto(ricerca || "");
  if (cerca === "") {
    return clienti;
  }
  var trovati = [];
  for (var i = 0; i < clienti.length; i++) {
    var testo = normalizzaTesto(avvisiNomeCompleto(clienti[i]) + " " + (clienti[i].telefono || ""));
    if (testo.indexOf(cerca) !== -1) {
      trovati.push(clienti[i]);
    }
  }
  return trovati;
}

// Conta le righe di invii di una coda
function avvisiContaInvii(invii) {
  var conteggio = { totale: 0, mandati: 0, saltati: 0, fatti: 0, mancano: 0 };
  for (var i = 0; i < invii.length; i++) {
    conteggio.totale = conteggio.totale + 1;
    if (invii[i].inviato_il) {
      conteggio.mandati = conteggio.mandati + 1;
    } else if (invii[i].saltato === true) {
      conteggio.saltati = conteggio.saltati + 1;
    }
  }
  conteggio.fatti = conteggio.mandati + conteggio.saltati;
  conteggio.mancano = conteggio.totale - conteggio.fatti;
  return conteggio;
}

// "10 mandati, 2 saltati, ne mancano 28"
function avvisiDettaglioConteggio(conteggio) {
  var testo = avvisiContaParola(conteggio.mandati, "mandato", "mandati");
  if (conteggio.saltati > 0) {
    testo = testo + ", " + avvisiContaParola(conteggio.saltati, "saltato", "saltati");
  }
  if (conteggio.mancano === 1) {
    testo = testo + ", ne manca 1";
  } else if (conteggio.mancano > 1) {
    testo = testo + ", ne mancano " + conteggio.mancano;
  }
  return testo;
}


// ---------- Pezzi di grafica usati in più punti ----------

function avvisiCreaBarra(fatti, totale) {
  var barra = crea("div", "barra-avanzamento");
  var pieno = crea("div", "barra-avanzamento-pieno");
  var percento = 0;
  if (totale > 0) {
    percento = Math.round((fatti * 100) / totale);
  }
  pieno.style.width = percento + "%";
  barra.setAttribute("role", "progressbar");
  barra.setAttribute("aria-valuemin", "0");
  barra.setAttribute("aria-valuemax", String(totale));
  barra.setAttribute("aria-valuenow", String(fatti));
  barra.appendChild(pieno);
  return barra;
}

// Il fumetto come in WhatsApp: l'immagine sopra (se c'è) e il testo sotto
function avvisiCreaAnteprima(percorso, testo) {
  var fumetto = crea("div", "anteprima-messaggio");
  if (percorso) {
    var foto = crea("img", "anteprima-immagine");
    foto.alt = "Immagine del messaggio";
    fumetto.appendChild(foto);
    mostraImmagine(percorso, foto);
  }
  fumetto.appendChild(crea("p", "", testo));
  return fumetto;
}

// Riga con "Indietro" (se serve) e il bottone principale
function avvisiCreaRigaBottoni(alIndietro, testoAvanti, alAvanti) {
  var riga = crea("div", "riga-bottoni");
  if (alIndietro) {
    riga.appendChild(creaBottone("Indietro", "bottone-secondario", alIndietro));
  }
  var avanti = creaBottone(testoAvanti, "bottone-principale", alAvanti);
  riga.appendChild(avanti);
  return { riga: riga, avanti: avanti };
}


// =====================================================================
// La scheda: elenco oppure vista della coda
// =====================================================================

async function disegnaAvvisi() {
  var scheda = document.getElementById("scheda-avvisi");
  if (!scheda) {
    return;
  }
  avvisiNumeroDisegno = avvisiNumeroDisegno + 1;
  var numero = avvisiNumeroDisegno;
  avvisiRecuperaMemoria();

  // La prima volta la scheda è vuota: si scrive che sta caricando
  if (scheda.childNodes.length === 0) {
    scheda.appendChild(crea("p", "vuoto", "Carico gli avvisi…"));
  }

  // Si prepara tutto in un contenitore a parte e lo si mette nella scheda
  // solo alla fine: così la pagina non salta e due disegni non si mescolano.
  var pagina = crea("div", "");
  try {
    if (avvisiCodaAperta !== null) {
      await avvisiDisegnaCoda(pagina, numero);
    } else {
      await avvisiDisegnaElenco(pagina, numero);
    }
  } catch (errore) {
    console.error(errore);
    if (numero !== avvisiNumeroDisegno) {
      return;
    }
    svuota(pagina);
    pagina.appendChild(crea("div", "riquadro-errore", "Qualcosa non ha funzionato nel caricare gli avvisi. Controlla la connessione e riprova."));
    var riga = crea("div", "riga-bottoni");
    riga.appendChild(creaBottone("Riprova", "bottone-principale", function () {
      disegnaAvvisi();
    }));
    if (avvisiCodaAperta !== null) {
      riga.appendChild(creaBottone("Torna agli avvisi", "bottone-secondario", function () {
        avvisiChiudiCoda();
        disegnaAvvisi();
      }));
    }
    pagina.appendChild(riga);
  }
  if (numero !== avvisiNumeroDisegno) {
    return;
  }
  svuota(scheda);
  scheda.appendChild(pagina);
  // La festa si mostra una volta sola, nell'elenco
  if (avvisiCodaAperta === null) {
    avvisiFesta = null;
  }
}


// ---------- Elenco: code in corso, "+ Nuovo avviso", avvisi passati ----------

async function avvisiDisegnaElenco(pagina, numero) {
  var barra = crea("div", "barra-strumenti");
  barra.appendChild(crea("h2", "titolo-scheda", "Avvisi"));
  barra.appendChild(creaBottone("+ Nuovo avviso", "bottone-principale", function () {
    avvisiApriNuovo();
  }));
  pagina.appendChild(barra);

  if (avvisiFesta !== null) {
    var festa = crea("div", "riquadro-info");
    festa.appendChild(crea("p", "contatore", "🎉"));
    festa.appendChild(crea("p", "", avvisiFesta));
    pagina.appendChild(festa);
  }

  // Code in corso (possono essere più di una), la più recente prima
  var rispostaInCorso = await db().from("avvisi").select("*").eq("stato", "in_corso").order("creato", { ascending: false });
  if (numero !== avvisiNumeroDisegno) {
    return;
  }
  if (controllaErrore(rispostaInCorso, "Non riesco a leggere gli avvisi.")) {
    pagina.appendChild(crea("div", "riquadro-errore", "Non riesco a leggere gli avvisi. Controlla la connessione e riprova tra poco."));
    return;
  }
  var inCorso = rispostaInCorso.data || [];

  if (inCorso.length > 0) {
    var conteggiInCorso = await avvisiLeggiConteggi(inCorso, false);
    if (numero !== avvisiNumeroDisegno) {
      return;
    }
    var sezioneInCorso = crea("div", "sezione");
    var titolo = "Coda in corso";
    if (inCorso.length > 1) {
      titolo = "Code in corso";
    }
    sezioneInCorso.appendChild(crea("h3", "sezione-titolo", titolo));
    var elencoInCorso = crea("div", "elenco");
    for (var i = 0; i < inCorso.length; i++) {
      elencoInCorso.appendChild(avvisiCreaCartaInCorso(inCorso[i], conteggiInCorso[inCorso[i].id]));
    }
    sezioneInCorso.appendChild(elencoInCorso);
    pagina.appendChild(sezioneInCorso);
  } else {
    pagina.appendChild(crea("p", "campo-aiuto", "Con “+ Nuovo avviso” mandi un'offerta, una chiusura o un altro messaggio ai clienti. Arriva come chat personale su WhatsApp, un cliente alla volta."));
  }

  // Gli ultimi 20 avvisi finiti o interrotti
  var rispostaPassati = await db().from("avvisi").select("*").neq("stato", "in_corso").order("creato", { ascending: false }).limit(20);
  if (numero !== avvisiNumeroDisegno) {
    return;
  }
  if (controllaErrore(rispostaPassati, "Non riesco a leggere gli avvisi passati.")) {
    return;
  }
  var passati = rispostaPassati.data || [];
  var sezionePassati = crea("div", "sezione");
  sezionePassati.appendChild(crea("h3", "sezione-titolo", "Avvisi passati"));
  if (passati.length === 0) {
    sezionePassati.appendChild(crea("p", "vuoto", "Non hai ancora finito nessun avviso."));
  } else {
    var conteggiPassati = await avvisiLeggiConteggi(passati, true);
    if (numero !== avvisiNumeroDisegno) {
      return;
    }
    var elencoPassati = crea("div", "elenco");
    for (var j = 0; j < passati.length; j++) {
      elencoPassati.appendChild(avvisiCreaCartaPassata(passati[j], conteggiPassati[passati[j].id]));
    }
    sezionePassati.appendChild(elencoPassati);
  }
  pagina.appendChild(sezionePassati);
}

// Legge i conteggi degli invii di più avvisi: { id dell'avviso: conteggio }.
// Una richiesta per avviso (così non si supera il limite di righe di Supabase).
async function avvisiLeggiConteggi(avvisi, usaMemoria) {
  var conteggi = {};
  var daLeggere = [];
  var richieste = [];
  for (var i = 0; i < avvisi.length; i++) {
    var id = avvisi[i].id;
    if (usaMemoria && avvisiMemoriaConteggi[id]) {
      conteggi[id] = avvisiMemoriaConteggi[id];
    } else {
      daLeggere.push(id);
      richieste.push(db().from("invii").select("inviato_il, saltato").eq("avviso_id", id));
    }
  }
  // Le richieste partono tutte insieme: si aspetta una volta sola
  var risposte = await Promise.all(richieste);
  var errore = false;
  for (var j = 0; j < risposte.length; j++) {
    if (risposte[j].error) {
      console.error(risposte[j].error);
      errore = true;
      continue;
    }
    var conteggio = avvisiContaInvii(risposte[j].data || []);
    conteggi[daLeggere[j]] = conteggio;
    if (usaMemoria) {
      avvisiMemoriaConteggi[daLeggere[j]] = conteggio;
    }
  }
  if (errore) {
    mostraMessaggio("Non riesco a contare tutti i messaggi mandati.", "errore");
  }
  return conteggi;
}

function avvisiCreaCartaInCorso(avviso, conteggio) {
  var carta = crea("div", "carta");
  carta.appendChild(crea("div", "carta-titolo", avvisiNomeTipo(avviso)));
  carta.appendChild(crea("div", "carta-sotto", "Iniziato " + formattaDataOra(avviso.creato)));
  carta.appendChild(crea("p", "", avvisiInizioTesto(avviso.testo, 90)));
  if (conteggio) {
    var numeri = conteggio.mandati + " di " + conteggio.totale + " mandati";
    if (conteggio.saltati > 0) {
      numeri = numeri + " (" + avvisiContaParola(conteggio.saltati, "saltato", "saltati") + ")";
    }
    carta.appendChild(crea("p", "carta-sotto", numeri));
    carta.appendChild(avvisiCreaBarra(conteggio.fatti, conteggio.totale));
  }
  var azioni = crea("div", "carta-azioni");
  azioni.appendChild(creaBottone("Continua", "bottone-principale", function () {
    avvisiApriCoda(avviso.id);
  }));
  var interrompi = creaBottone("Interrompi", "bottone-secondario", function () {
    if (!confermaConDoppioTocco(interrompi, "Tocca ancora per interrompere", "I clienti che mancano non riceveranno questo avviso.")) {
      return;
    }
    avvisiInterrompi(interrompi, avviso.id);
  });
  azioni.appendChild(interrompi);
  carta.appendChild(azioni);
  return carta;
}

function avvisiCreaCartaPassata(avviso, conteggio) {
  var carta = crea("div", "carta");
  var titolo = crea("div", "carta-titolo", avvisiNomeTipo(avviso) + " ");
  var etichetta = "Finito";
  if (avviso.stato === "annullato") {
    etichetta = "Interrotto";
  }
  titolo.appendChild(crea("span", "pillola", etichetta));
  carta.appendChild(titolo);
  var quando = avviso.finito_il || avviso.creato;
  var riga = formattaData(quando);
  if (conteggio) {
    riga = riga + " · " + avvisiContaParola(conteggio.mandati, "mandato", "mandati");
    if (conteggio.saltati > 0) {
      riga = riga + ", " + avvisiContaParola(conteggio.saltati, "saltato", "saltati");
    }
    if (conteggio.mancano > 0) {
      riga = riga + ", " + conteggio.mancano + " non mandati";
    }
  }
  carta.appendChild(crea("div", "carta-sotto", riga));
  carta.appendChild(crea("p", "", avvisiInizioTesto(avviso.testo, 90)));
  return carta;
}

async function avvisiInterrompi(bottone, avvisoId) {
  bottone.disabled = true;
  var risposta = await db().from("avvisi").update({ stato: "annullato", finito_il: new Date().toISOString() }).eq("id", avvisoId).select().single();
  if (controllaErrore(risposta, "Non sono riuscito a interrompere la coda. Riprova.")) {
    bottone.disabled = false;
    return;
  }
  if (avvisiCodaAperta === avvisoId) {
    avvisiChiudiCoda();
  }
  mostraMessaggio("Coda interrotta.", "ok");
  disegnaAvvisi();
}


// ---------- Vista della coda: "invia al prossimo" ----------

async function avvisiDisegnaCoda(pagina, numero) {
  var avvisoId = avvisiCodaAperta;

  var rispostaAvviso = await db().from("avvisi").select("*").eq("id", avvisoId).maybeSingle();
  if (numero !== avvisiNumeroDisegno) {
    return;
  }
  if (controllaErrore(rispostaAvviso, "Non riesco a leggere la coda.")) {
    avvisiDisegnaErroreCoda(pagina);
    return;
  }
  var avviso = rispostaAvviso.data;
  if (!avviso || avviso.stato !== "in_corso") {
    // Finita o interrotta (magari dall'altro dispositivo): si torna all'elenco
    if (avviso && avviso.stato === "finito") {
      mostraMessaggio("Questa coda è già finita.", "info");
    }
    if (avviso && avviso.stato === "annullato") {
      mostraMessaggio("Questa coda è stata interrotta.", "info");
    }
    avvisiChiudiCoda();
    await avvisiDisegnaElenco(pagina, numero);
    return;
  }

  // Quanti sono, quanti fatti
  var rispostaInvii = await db().from("invii").select("inviato_il, saltato").eq("avviso_id", avviso.id);
  if (numero !== avvisiNumeroDisegno) {
    return;
  }
  if (controllaErrore(rispostaInvii, "Non riesco a leggere la coda.")) {
    avvisiDisegnaErroreCoda(pagina);
    return;
  }
  var conteggio = avvisiContaInvii(rispostaInvii.data || []);

  // Il prossimo si rilegge sempre dal database: così funziona anche se
  // un pezzo della coda è stato fatto dall'altro dispositivo
  var prossimo = await avvisiLeggiProssimo(avviso.id);
  if (numero !== avvisiNumeroDisegno) {
    return;
  }
  if (prossimo.errore) {
    avvisiDisegnaErroreCoda(pagina);
    return;
  }
  var invio = prossimo.invio;
  if (invio === null) {
    // Non resta nessuno: la coda è finita
    await avvisiSegnaFinitoSeServe(avviso);
    if (numero !== avvisiNumeroDisegno) {
      return;
    }
    await avvisiCodaFinita(avviso.id);
    return;
  }

  // Se la chat aperta era di un altro invio (fatto dall'altro dispositivo), si dimentica
  if (avvisiChatAperta !== null && avvisiChatAperta.invioId !== invio.id) {
    avvisiImpostaChatAperta(null);
  }

  var rispostaCliente = await db().from("clienti").select("*").eq("id", invio.cliente_id).maybeSingle();
  if (numero !== avvisiNumeroDisegno) {
    return;
  }
  if (controllaErrore(rispostaCliente, "Non riesco a leggere il cliente.")) {
    avvisiDisegnaErroreCoda(pagina);
    return;
  }
  var cliente = rispostaCliente.data;

  // Messaggi mandati oggi (non è grave se non si riesce a leggerlo)
  var mandatiOggi = null;
  var rispostaOggi = await db().rpc("invii_di_oggi");
  if (numero !== avvisiNumeroDisegno) {
    return;
  }
  if (rispostaOggi.error) {
    console.error(rispostaOggi.error);
  } else {
    mandatiOggi = Number(rispostaOggi.data);
  }
  var limite = avvisiLimiteGiornaliero();

  // In alto: titolo, numeri, barra
  var barra = crea("div", "barra-strumenti");
  barra.appendChild(crea("h2", "titolo-scheda", "📣 " + avvisiNomeTipo(avviso)));
  barra.appendChild(creaBottone("Torna agli avvisi", "bottone-secondario", function () {
    avvisiChiudiCoda();
    disegnaAvvisi();
  }));
  pagina.appendChild(barra);

  var riquadroNumeri = crea("div", "carta");
  riquadroNumeri.appendChild(crea("div", "contatore", conteggio.fatti + " / " + conteggio.totale));
  riquadroNumeri.appendChild(crea("p", "carta-sotto", avvisiDettaglioConteggio(conteggio)));
  riquadroNumeri.appendChild(avvisiCreaBarra(conteggio.fatti, conteggio.totale));
  if (mandatiOggi !== null) {
    riquadroNumeri.appendChild(crea("p", "carta-sotto", "Mandati oggi: " + mandatiOggi + " di " + limite));
  }
  pagina.appendChild(riquadroNumeri);

  var oltreLimite = false;
  if (mandatiOggi !== null && mandatiOggi >= limite) {
    oltreLimite = true;
    pagina.appendChild(crea("div", "riquadro-attenzione", "Oggi hai già mandato " + mandatiOggi + " messaggi. Per non rischiare il blocco di WhatsApp è meglio continuare domani: il punto resta salvato."));
  }

  var contesto = {
    avviso: avviso,
    invio: invio,
    cliente: cliente,
    testo: "",
    conFraseSalva: false,
    oltreLimite: oltreLimite
  };

  var carta = crea("div", "carta");
  if (!cliente) {
    // Non dovrebbe succedere: cancellando un cliente si cancellano anche i suoi invii
    carta.appendChild(crea("div", "riquadro-errore", "Non trovo il cliente di questo invio: forse è stato cancellato. Saltalo per andare avanti."));
    carta.appendChild(avvisiBottoneSalta(contesto));
    pagina.appendChild(carta);
    return;
  }

  // Il testo personalizzato per questo cliente
  var conFraseSalva = deveAvereFraseSalva(cliente);
  if (avvisiChatAperta !== null && avvisiChatAperta.invioId === invio.id) {
    // la chat è già stata aperta: vale il testo che è stato mandato
    conFraseSalva = avvisiChatAperta.conFraseSalva === true;
  }
  contesto.conFraseSalva = conFraseSalva;
  contesto.testo = componiMessaggio(avviso.testo, cliente, null, {
    data: avviso.data_avviso || null,
    conFraseSalva: conFraseSalva,
    conFraseStop: true
  });

  // L'immagine si prepara subito, così al click la copia è immediata
  if (avviso.immagine) {
    preparaImmagine(avviso.immagine);
  }

  carta.appendChild(crea("div", "carta-titolo", "Prossimo: " + avvisiNomeCompleto(cliente)));
  carta.appendChild(crea("div", "carta-sotto", telefonoLeggibile(cliente.telefono)));
  if (conFraseSalva) {
    carta.appendChild(crea("span", "pillola", "Primo messaggio: c'è la frase per salvare il numero"));
  }
  carta.appendChild(avvisiCreaAnteprima(avviso.immagine, contesto.testo));

  var zona = crea("div", "");
  if (normalizzaTelefono(cliente.telefono) === null) {
    zona.appendChild(crea("div", "riquadro-errore", "Il numero di " + cliente.nome + " non va bene: correggilo nella scheda Clienti oppure salta questo cliente."));
  } else {
    avvisiDisegnaBottoniInvio(zona, contesto);
  }
  carta.appendChild(zona);
  carta.appendChild(avvisiBottoneSalta(contesto));
  pagina.appendChild(carta);
}

// La prima riga di invii non ancora mandata e non saltata, in ordine di posizione.
// Restituisce { errore: boolean, invio: riga oppure null }.
async function avvisiLeggiProssimo(avvisoId) {
  var risposta = await db().from("invii").select("*")
    .eq("avviso_id", avvisoId)
    .is("inviato_il", null)
    .eq("saltato", false)
    .order("posizione", { ascending: true })
    .limit(1);
  if (controllaErrore(risposta, "Non riesco a leggere il prossimo cliente.")) {
    return { errore: true, invio: null };
  }
  var righe = risposta.data || [];
  if (righe.length === 0) {
    return { errore: false, invio: null };
  }
  return { errore: false, invio: righe[0] };
}

function avvisiDisegnaErroreCoda(pagina) {
  pagina.appendChild(crea("div", "riquadro-errore", "Non riesco a leggere la coda. Controlla la connessione e riprova."));
  var riga = crea("div", "riga-bottoni");
  riga.appendChild(creaBottone("Riprova", "bottone-principale", function () {
    disegnaAvvisi();
  }));
  riga.appendChild(creaBottone("Torna agli avvisi", "bottone-secondario", function () {
    avvisiChiudiCoda();
    disegnaAvvisi();
  }));
  pagina.appendChild(riga);
}

// Prima del click: "Apri la chat di Maria". Dopo il click: "Fatto, avanti" e "riprova".
function avvisiDisegnaBottoniInvio(zona, contesto) {
  svuota(zona);
  var chatAperta = avvisiChatAperta !== null && avvisiChatAperta.invioId === contesto.invio.id;

  if (!chatAperta) {
    // (il 💬 davanti lo mette lo stile della classe bottone-whatsapp)
    var testoBottone = "Apri la chat di " + contesto.cliente.nome;
    if (contesto.oltreLimite) {
      testoBottone = "Continua lo stesso";
    }
    var bottoneChat = creaBottone(testoBottone, "bottone-whatsapp", function () {
      if (contesto.oltreLimite) {
        if (!confermaConDoppioTocco(bottoneChat, "Tocca ancora per aprire la chat", "Oggi hai già superato il numero consigliato di messaggi.")) {
          return;
        }
      }
      avvisiApriChat(zona, contesto);
    });
    zona.appendChild(bottoneChat);
    return;
  }

  if (contesto.avviso.immagine) {
    zona.appendChild(crea("div", "riquadro-info", "Nella chat incolla l'immagine (Ctrl+V sul PC, tieni premuto → Incolla sul telefono), poi Invio."));
  } else {
    zona.appendChild(crea("div", "riquadro-info", "Nella chat premi Invio, poi torna qui e premi “Fatto, avanti”."));
  }
  var riga = crea("div", "riga-bottoni");
  var fatto = creaBottone("✓ Fatto, avanti", "bottone-principale", function () {
    avvisiSegnaInvio(fatto, contesto, false);
  });
  riga.appendChild(fatto);
  riga.appendChild(creaBottone("Non è partito, riprova", "bottone-secondario", function () {
    avvisiApriChat(zona, contesto);
  }));
  zona.appendChild(riga);
}

function avvisiBottoneSalta(contesto) {
  var salta = creaBottone("Salta questo cliente", "bottone-secondario bottone-piccolo", function () {
    if (!confermaConDoppioTocco(salta, "Tocca ancora per saltarlo", "Questo cliente non riceverà l'avviso.")) {
      return;
    }
    avvisiSegnaInvio(salta, contesto, true);
  });
  return salta;
}

async function avvisiApriChat(zona, contesto) {
  // Va chiamata subito, dentro il click: copiare l'immagine negli appunti
  // funziona solo durante il click
  var promessa = copiaImmagineEApriChat(contesto.avviso.immagine, contesto.cliente.telefono, contesto.testo);
  avvisiImpostaChatAperta({
    avvisoId: contesto.avviso.id,
    invioId: contesto.invio.id,
    conFraseSalva: contesto.conFraseSalva
  });
  avvisiDisegnaBottoniInvio(zona, contesto);

  var esito = null;
  try {
    esito = await promessa;
  } catch (errore) {
    console.error(errore);
  }
  if (esito && esito.aperta === false) {
    // La chat non si è aperta: si torna al bottone di prima
    if (avvisiChatAperta !== null && avvisiChatAperta.invioId === contesto.invio.id) {
      avvisiImpostaChatAperta(null);
    }
    avvisiDisegnaBottoniInvio(zona, contesto);
    mostraMessaggio("Non riesco ad aprire la chat di " + contesto.cliente.nome + ": controlla il numero nella scheda Clienti.", "errore");
  }
}

// "Fatto" (saltato = false) oppure "Salta" (saltato = true)
async function avvisiSegnaInvio(bottone, contesto, saltato) {
  if (avvisiStoSegnando) {
    return;
  }
  avvisiStoSegnando = true;
  bottone.disabled = true;

  var conFraseSalva = false;
  if (!saltato && avvisiChatAperta !== null && avvisiChatAperta.invioId === contesto.invio.id) {
    conFraseSalva = avvisiChatAperta.conFraseSalva === true;
  }

  var risposta = null;
  try {
    risposta = await db().rpc("segna_invio", {
      p_invio_id: contesto.invio.id,
      p_saltato: saltato,
      p_con_frase_salva: conFraseSalva
    });
  } catch (errore) {
    console.error(errore);
    risposta = { error: errore };
  }
  avvisiStoSegnando = false;
  // Il cliente ha detto STOP mentre la coda era aperta (magari dall'altro
  // dispositivo): il database l'ha già saltato, si passa al prossimo
  if (risposta && risposta.error && String(risposta.error.message || "").indexOf("non ricevere più avvisi") >= 0) {
    mostraMessaggio(contesto.cliente.nome + " ha chiesto di non ricevere più avvisi: l'ho saltato. Se la chat è già partita, scusati con un messaggio.", "info");
    avvisiChatAperta = null;
    avvisiScriviMemoria(avvisiChiaveChat, null);
    disegnaAvvisi();
    return;
  }
  if (controllaErrore(risposta, "Non sono riuscito a segnarlo. Controlla la connessione e riprova.")) {
    bottone.disabled = false;
    return;
  }

  avvisiImpostaChatAperta(null);
  var esito = risposta.data;
  if (esito && esito.finito === true) {
    await avvisiCodaFinita(contesto.avviso.id);
    return;
  }
  if (saltato && contesto.cliente) {
    mostraMessaggio(avvisiNomeCompleto(contesto.cliente) + ": saltato.", "info");
  }
  disegnaAvvisi();
}

// Se non resta nessuno ma l'avviso risulta ancora in corso, lo chiude
async function avvisiSegnaFinitoSeServe(avviso) {
  if (avviso.stato !== "in_corso") {
    return;
  }
  var risposta = await db().from("avvisi").update({ stato: "finito", finito_il: new Date().toISOString() }).eq("id", avviso.id).select().single();
  if (risposta.error) {
    console.error(risposta.error);
  }
}

// La coda è finita: festa e ritorno all'elenco
async function avvisiCodaFinita(avvisoId) {
  var testo = "Fatto! Hai finito la coda.";
  var risposta = await db().from("invii").select("inviato_il, saltato").eq("avviso_id", avvisoId);
  if (!risposta.error) {
    var conteggio = avvisiContaInvii(risposta.data || []);
    testo = "Fatto! Hai avvisato " + avvisiClienti(conteggio.mandati);
    if (conteggio.saltati > 0) {
      testo = testo + " (" + avvisiContaParola(conteggio.saltati, "saltato", "saltati") + ")";
    }
  }
  avvisiChiudiCoda();
  avvisiFesta = testo;
  mostraMessaggio(testo, "ok");
  disegnaAvvisi();
}


// =====================================================================
// "+ Nuovo avviso": percorso guidato nella finestra
// =====================================================================

async function avvisiApriNuovo() {
  avvisiNumeroPercorso = avvisiNumeroPercorso + 1;
  var numero = avvisiNumeroPercorso;
  avvisiNuovo = {
    numero: numero,
    corpo: null,
    passo: 1,
    tipoId: null,
    tipoDelTesto: null,     // il tipo per cui sono stati preparati testo e immagine
    modelloId: "",          // "" = "Scrivo al momento"
    testo: "",
    immagine: null,
    data: oggiTestoISO(),
    scelti: {},             // regola "scelta": { id del cliente: true }
    ricerca: "",
    destinatari: [],        // i clienti a cui andrà l'avviso
    immaginiCaricate: [],   // immagini caricate in questo percorso
    immaginiDaTenere: {}    // quelle usate da un modello o dalla coda: non vanno cancellate
  };
  avvisiNuovo.corpo = apriFinestra("Nuovo avviso");
  STATO.allaChiusuraFinestra = avvisiAllaChiusuraNuovo;
  avvisiNuovo.corpo.appendChild(crea("p", "vuoto", "Un attimo…"));

  // Rilegge tipi e modelli: magari ne hai creati di nuovi dall'altro dispositivo
  try {
    await caricaDatiComuni();
  } catch (errore) {
    console.error(errore);
  }
  if (!avvisiPercorsoAttivo(numero)) {
    return;
  }
  var tipi = avvisiTipiPerAvvisi();
  if (tipi.length > 0) {
    avvisiNuovo.tipoId = tipi[0].id;
  }
  avvisiDisegnaPasso();
}

// true se la finestra del percorso numero "numero" è ancora aperta
function avvisiPercorsoAttivo(numero) {
  return avvisiNuovo !== null && avvisiNuovo.numero === numero && finestraAperta();
}

// Alla chiusura della finestra: cancella le immagini caricate e non usate
function avvisiAllaChiusuraNuovo() {
  if (avvisiNuovo === null) {
    return;
  }
  var caricate = avvisiNuovo.immaginiCaricate;
  for (var i = 0; i < caricate.length; i++) {
    if (avvisiNuovo.immaginiDaTenere[caricate[i]] !== true) {
      avvisiTogliImmagineNonUsata(caricate[i]);
    }
  }
  avvisiNuovo = null;
}

async function avvisiTogliImmagineNonUsata(percorso) {
  try {
    await eliminaImmagine(percorso);
  } catch (errore) {
    console.error(errore);
  }
}

function avvisiDisegnaPasso() {
  if (avvisiNuovo === null) {
    return;
  }
  var corpo = avvisiNuovo.corpo;
  svuota(corpo);
  var passo = avvisiNuovo.passo;
  corpo.appendChild(crea("p", "campo-aiuto", "Passo " + passo + " di 4: " + avvisiNomiPassi[passo - 1]));
  if (passo === 1) {
    avvisiPassoTipo(corpo);
  } else if (passo === 2) {
    avvisiPassoMessaggio(corpo);
  } else if (passo === 3) {
    avvisiPassoDestinatari(corpo);
  } else {
    avvisiPassoAnteprima(corpo);
  }
  corpo.scrollTop = 0;
  if (corpo.parentNode) {
    corpo.parentNode.scrollTop = 0;
  }
}

function avvisiVaiAlPasso(passo) {
  avvisiNuovo.passo = passo;
  avvisiDisegnaPasso();
}


// ---------- Passo 1: tipo ----------

function avvisiBottoneNuovoTipo() {
  return creaBottone("Crea un nuovo tipo", "bottone-secondario bottone-piccolo", function () {
    chiudiFinestra();
    mostraScheda("impostazioni");
  });
}

function avvisiPassoTipo(corpo) {
  var tipi = avvisiTipiPerAvvisi();
  if (tipi.length === 0) {
    corpo.appendChild(crea("div", "riquadro-errore", "Non ci sono tipi di messaggio da usare negli avvisi. Creane uno in Impostazioni → Messaggi."));
    corpo.appendChild(avvisiBottoneNuovoTipo());
    return;
  }
  if (avvisiTrovaPerId(tipi, avvisiNuovo.tipoId) === null) {
    avvisiNuovo.tipoId = tipi[0].id;
  }

  var modulo = crea("div", "modulo");
  var campoTipo = creaCampo("Che avviso vuoi mandare?", "select", "");
  for (var i = 0; i < tipi.length; i++) {
    var opzione = crea("option", "", tipi[i].nome);
    opzione.value = tipi[i].id;
    campoTipo.input.appendChild(opzione);
  }
  campoTipo.input.value = avvisiNuovo.tipoId;
  modulo.appendChild(campoTipo.contenitore);

  // Sotto, in piccolo, chi lo riceverà
  var regola = crea("p", "campo-aiuto", "");
  avvisiMostraRegola(regola);
  campoTipo.input.addEventListener("change", function () {
    avvisiNuovo.tipoId = campoTipo.input.value;
    avvisiMostraRegola(regola);
  });
  modulo.appendChild(regola);

  modulo.appendChild(crea("p", "campo-aiuto", "Ti serve un tipo che non c'è, per esempio “Auguri di Natale”?"));
  modulo.appendChild(avvisiBottoneNuovoTipo());
  corpo.appendChild(modulo);

  var bottoni = avvisiCreaRigaBottoni(null, "Avanti", function () {
    avvisiVaiAlPasso(2);
  });
  corpo.appendChild(bottoni.riga);
}

function avvisiMostraRegola(elemento) {
  var tipo = tipoDaId(avvisiNuovo.tipoId);
  if (tipo) {
    elemento.textContent = avvisiSpiegaRegola(tipo.destinatari);
  } else {
    elemento.textContent = "";
  }
}


// ---------- Passo 2: messaggio ----------

// Mette nel percorso testo e immagine di un modello (null = "Scrivo al momento")
function avvisiUsaModello(modello) {
  if (modello) {
    avvisiNuovo.modelloId = modello.id;
    avvisiNuovo.testo = modello.testo || "";
    avvisiNuovo.immagine = modello.immagine || null;
  } else {
    avvisiNuovo.modelloId = "";
    avvisiNuovo.testo = "";
    avvisiNuovo.immagine = null;
  }
}

function avvisiPassoMessaggio(corpo) {
  var tipo = tipoDaId(avvisiNuovo.tipoId);
  if (!tipo) {
    avvisiVaiAlPasso(1);
    return;
  }
  // Se il tipo è cambiato si riparte dal modello preferito del nuovo tipo
  if (avvisiNuovo.tipoDelTesto !== avvisiNuovo.tipoId) {
    avvisiNuovo.tipoDelTesto = avvisiNuovo.tipoId;
    avvisiUsaModello(avvisiModelloPreferito(avvisiNuovo.tipoId));
  }

  var modulo = crea("div", "modulo");

  // Quale modello
  var modelli = avvisiModelliDelTipo(avvisiNuovo.tipoId);
  if (avvisiNuovo.modelloId !== "" && avvisiTrovaPerId(modelli, avvisiNuovo.modelloId) === null) {
    avvisiNuovo.modelloId = "";
  }
  var campoModello = creaCampo("Quale messaggio?", "select", "", "Se cambi messaggio, il testo qui sotto viene sostituito.");
  for (var i = 0; i < modelli.length; i++) {
    var nomeModello = modelli[i].nome;
    if (modelli[i].preferito === true) {
      nomeModello = nomeModello + " (preferito)";
    }
    var opzione = crea("option", "", nomeModello);
    opzione.value = modelli[i].id;
    campoModello.input.appendChild(opzione);
  }
  var opzioneLibera = crea("option", "", "Scrivo al momento");
  opzioneLibera.value = "";
  campoModello.input.appendChild(opzioneLibera);
  campoModello.input.value = avvisiNuovo.modelloId;
  campoModello.input.addEventListener("change", function () {
    avvisiUsaModello(avvisiTrovaPerId(modelli, campoModello.input.value));
    avvisiDisegnaPasso();
  });
  modulo.appendChild(campoModello.contenitore);

  // Il testo
  var campoTesto = creaCampo("Testo del messaggio", "textarea", avvisiNuovo.testo, "I pezzi tra graffe, come {nome}, li riempie l'app per ogni cliente. In fondo l'app aggiunge da sola la frase per smettere di ricevere i messaggi.");
  var area = campoTesto.input;
  area.value = avvisiNuovo.testo;
  area.maxLength = avvisiMassimoTesto;
  area.rows = 7;
  modulo.appendChild(campoTesto.contenitore);

  var parti = {
    area: area,
    contaCaratteri: crea("p", "campo-aiuto", ""),
    erroreTesto: crea("p", "campo-errore", ""),
    zonaData: crea("div", ""),
    campoData: creaCampo("Quale data?", "date", avvisiNuovo.data),
    letturaData: crea("p", "campo-aiuto", "")
  };
  parti.erroreTesto.hidden = true;
  modulo.appendChild(parti.contaCaratteri);
  modulo.appendChild(parti.erroreTesto);

  // Bottoni dei pezzi automatici, inseriti nel punto del cursore
  var rigaPezzi = crea("div", "riga-bottoni");
  for (var p = 0; p < avvisiPezzi.length; p++) {
    rigaPezzi.appendChild(avvisiCreaBottonePezzo(avvisiPezzi[p], parti));
  }
  modulo.appendChild(rigaPezzi);

  // La data compare solo se il testo contiene {data}
  parti.campoData.input.value = avvisiNuovo.data;
  parti.zonaData.appendChild(parti.campoData.contenitore);
  parti.zonaData.appendChild(parti.letturaData);
  modulo.appendChild(parti.zonaData);

  area.addEventListener("input", function () {
    avvisiNuovo.testo = area.value;
    avvisiAggiornaMessaggio(parti);
  });
  parti.campoData.input.addEventListener("change", function () {
    avvisiNuovo.data = parti.campoData.input.value;
    avvisiAggiornaMessaggio(parti);
  });
  avvisiAggiornaMessaggio(parti);

  // L'immagine
  var zonaImmagine = crea("div", "");
  modulo.appendChild(zonaImmagine);
  avvisiDisegnaZonaImmagine(zonaImmagine);

  // "Salva come nuovo modello"
  var zonaModello = crea("div", "");
  modulo.appendChild(zonaModello);
  avvisiDisegnaSalvaModello(zonaModello);

  corpo.appendChild(modulo);

  var bottoni = avvisiCreaRigaBottoni(function () {
    avvisiVaiAlPasso(1);
  }, "Avanti", function () {
    if (avvisiControllaMessaggio(parti)) {
      avvisiNuovo.ricerca = "";
      avvisiVaiAlPasso(3);
    }
  });
  corpo.appendChild(bottoni.riga);
}

function avvisiAggiornaMessaggio(parti) {
  parti.contaCaratteri.textContent = parti.area.value.length + " caratteri su " + avvisiMassimoTesto;
  parti.erroreTesto.hidden = true;
  var serveData = avvisiContienePezzo(avvisiNuovo.testo, "{data}");
  parti.zonaData.hidden = !serveData;
  if (serveData && avvisiNuovo.data) {
    parti.letturaData.textContent = "Nel messaggio si leggerà: " + formattaDataLunga(avvisiNuovo.data);
  } else {
    parti.letturaData.textContent = "";
  }
}

function avvisiCreaBottonePezzo(voce, parti) {
  return creaBottone(voce.etichetta, "bottone-secondario bottone-piccolo", function () {
    avvisiInserisciPezzo(parti.area, voce.pezzo);
    avvisiNuovo.testo = parti.area.value;
    avvisiAggiornaMessaggio(parti);
  });
}

// Inserisce il pezzo dove c'è il cursore (o al posto del testo selezionato)
function avvisiInserisciPezzo(area, pezzo) {
  var testo = area.value;
  var inizio = testo.length;
  var fine = testo.length;
  if (typeof area.selectionStart === "number") {
    inizio = area.selectionStart;
    fine = area.selectionEnd;
  }
  var nuovo = testo.substring(0, inizio) + pezzo + testo.substring(fine);
  if (nuovo.length > avvisiMassimoTesto) {
    mostraMessaggio("Il messaggio può avere al massimo " + avvisiMassimoTesto + " caratteri.", "errore");
    return;
  }
  area.value = nuovo;
  area.focus();
  var dopo = inizio + pezzo.length;
  area.setSelectionRange(dopo, dopo);
}

// Controlla il testo prima di andare avanti
function avvisiControllaMessaggio(parti) {
  var testo = avvisiNuovo.testo.trim();
  var errore = "";
  if (testo === "") {
    errore = "Scrivi il testo del messaggio.";
  } else if (testo.length > avvisiMassimoTesto) {
    errore = "Il messaggio è troppo lungo: al massimo " + avvisiMassimoTesto + " caratteri.";
  } else if (avvisiContienePezzo(testo, "{prodotto}")) {
    errore = "Negli avvisi non c'è un ordine: togli {prodotto} dal testo.";
  } else if (avvisiContienePezzo(testo, "{data}") && !avvisiNuovo.data) {
    errore = "Scegli la data che va al posto di {data}.";
  }
  if (errore !== "") {
    parti.erroreTesto.textContent = errore;
    parti.erroreTesto.hidden = false;
    return false;
  }
  avvisiNuovo.testo = testo;
  return true;
}

// La data da mettere nell'avviso: solo se il testo contiene {data}
function avvisiDataDelTesto() {
  if (avvisiContienePezzo(avvisiNuovo.testo, "{data}") && avvisiNuovo.data) {
    return avvisiNuovo.data;
  }
  return null;
}

function avvisiDisegnaZonaImmagine(zona) {
  svuota(zona);
  zona.appendChild(crea("p", "campo-etichetta", "Immagine (facoltativa)"));
  var bottoni = crea("div", "riga-bottoni");
  if (avvisiNuovo.immagine) {
    var foto = crea("img", "anteprima-immagine");
    foto.alt = "Immagine dell'avviso";
    zona.appendChild(foto);
    mostraImmagine(avvisiNuovo.immagine, foto);
    bottoni.appendChild(creaBottone("Cambia immagine", "bottone-secondario bottone-piccolo", function () {
      avvisiScegliImmagine(zona);
    }));
    bottoni.appendChild(creaBottone("Togli immagine", "bottone-secondario bottone-piccolo", function () {
      avvisiNuovo.immagine = null;
      avvisiDisegnaZonaImmagine(zona);
    }));
  } else {
    bottoni.appendChild(creaBottone("Aggiungi immagine", "bottone-secondario bottone-piccolo", function () {
      avvisiScegliImmagine(zona);
    }));
  }
  zona.appendChild(bottoni);
  zona.appendChild(crea("p", "campo-aiuto", "Per esempio la foto delle offerte o il volantino della giornata. Quando apri la chat l'app copia l'immagine e tu la incolli nella chat."));
}

function avvisiScegliImmagine(zona) {
  var numero = avvisiNuovo.numero;
  scegliECaricaImmagine("avvisi", function (percorso) {
    if (!percorso) {
      return;
    }
    if (!avvisiPercorsoAttivo(numero)) {
      // Nel frattempo la finestra è stata chiusa: l'immagine non serve più
      avvisiTogliImmagineNonUsata(percorso);
      return;
    }
    avvisiNuovo.immaginiCaricate.push(percorso);
    avvisiNuovo.immagine = percorso;
    if (avvisiNuovo.passo === 2) {
      avvisiDisegnaZonaImmagine(zona);
    }
  });
}

function avvisiDisegnaSalvaModello(zona) {
  svuota(zona);
  zona.appendChild(creaBottone("Salva come nuovo modello", "bottone-secondario bottone-piccolo", function () {
    svuota(zona);
    var campoNome = creaCampo("Nome del nuovo modello", "text", "", "Lo ritrovi tra i messaggi di questo tipo, anche in Impostazioni.");
    campoNome.input.maxLength = 60;
    var errore = crea("p", "campo-errore", "");
    errore.hidden = true;
    var riga = crea("div", "riga-bottoni");
    var salva = creaBottone("Salva il modello", "bottone-principale bottone-piccolo", function () {
      avvisiSalvaModello(campoNome.input, errore, salva);
    });
    riga.appendChild(salva);
    riga.appendChild(creaBottone("Annulla", "bottone-secondario bottone-piccolo", function () {
      avvisiDisegnaSalvaModello(zona);
    }));
    zona.appendChild(campoNome.contenitore);
    zona.appendChild(errore);
    zona.appendChild(riga);
    campoNome.input.focus();
  }));
}

async function avvisiSalvaModello(inputNome, errore, bottone) {
  var nome = inputNome.value.trim();
  var testo = avvisiNuovo.testo.trim();
  var problema = "";
  if (nome === "") {
    problema = "Scrivi un nome per il modello.";
  } else if (nome.length > 60) {
    problema = "Il nome può avere al massimo 60 caratteri.";
  } else if (testo === "") {
    problema = "Prima scrivi il testo del messaggio.";
  } else if (testo.length > avvisiMassimoTesto) {
    problema = "Il messaggio è troppo lungo: al massimo " + avvisiMassimoTesto + " caratteri.";
  }
  if (problema !== "") {
    errore.textContent = problema;
    errore.hidden = false;
    return;
  }
  errore.hidden = true;
  bottone.disabled = true;

  var numero = avvisiNuovo.numero;
  var immagine = avvisiNuovo.immagine;
  // L'immagine adesso serve al modello: la si segna subito, così non viene
  // cancellata se la finestra si chiude mentre si aspetta il database
  var eraDaTenere = false;
  if (immagine) {
    eraDaTenere = avvisiNuovo.immaginiDaTenere[immagine] === true;
    avvisiNuovo.immaginiDaTenere[immagine] = true;
  }
  var risposta = await db().from("modelli").insert({
    tipo_id: avvisiNuovo.tipoId,
    nome: nome,
    testo: testo,
    immagine: immagine
  }).select().single();
  if (controllaErrore(risposta, "Non sono riuscito a salvare il modello.")) {
    if (avvisiPercorsoAttivo(numero)) {
      if (immagine && !eraDaTenere) {
        avvisiNuovo.immaginiDaTenere[immagine] = false;
      }
      bottone.disabled = false;
    }
    return;
  }
  await caricaDatiComuni();
  mostraMessaggio("Modello “" + nome + "” salvato.", "ok");
  if (!avvisiPercorsoAttivo(numero)) {
    return;
  }
  avvisiNuovo.modelloId = risposta.data.id;
  avvisiNuovo.testo = testo;
  avvisiDisegnaPasso();
}


// ---------- Passo 3: destinatari ----------

// Legge tutti i clienti e chi ha un ordine aperto. null se qualcosa va storto.
async function avvisiCaricaClientiEOrdini() {
  var clienti = null;
  try {
    clienti = await clientiTutti();
  } catch (errore) {
    console.error(errore);
    clienti = null;
  }
  if (!clienti) {
    return null;
  }
  var risposta = await db().from("ordini").select("cliente_id, stato").in("stato", ["in_attesa", "arrivato"]);
  if (controllaErrore(risposta, "Non riesco a leggere gli ordini da ritirare.")) {
    return null;
  }
  return { clienti: clienti, ordiniAperti: avvisiMappaOrdiniAperti(risposta.data || []) };
}

// Perché non c'è nessuno a cui mandarlo
function avvisiPercheNessuno(regola, quantiClienti) {
  if (quantiClienti === 0) {
    return "Non hai ancora nessun cliente nella rubrica. Aggiungili dalla scheda Clienti o quando segni un ordine.";
  }
  if (regola === "consenso_e_ordini") {
    return "Nessun cliente ha detto sì agli avvisi e nessuno ha un ordine da ritirare: non c'è nessuno da avvisare.";
  }
  if (regola === "consenso" || regola === "scelta") {
    return "Nessun cliente ha detto sì agli avvisi. Quando un cliente te lo chiede, segnalo nella sua scheda (Clienti → vuole ricevere avvisi e offerte).";
  }
  return "Questo tipo di messaggio non si può mandare dagli avvisi.";
}

async function avvisiPassoDestinatari(corpo) {
  var numero = avvisiNuovo.numero;
  var tipo = tipoDaId(avvisiNuovo.tipoId);
  if (!tipo) {
    avvisiVaiAlPasso(1);
    return;
  }
  var regola = tipo.destinatari;
  corpo.appendChild(crea("p", "", avvisiSpiegaRegola(regola)));
  var attesa = crea("p", "vuoto", "Cerco i clienti…");
  corpo.appendChild(attesa);

  var dati = await avvisiCaricaClientiEOrdini();
  if (!avvisiPercorsoAttivo(numero) || avvisiNuovo.passo !== 3) {
    return;
  }
  if (attesa.parentNode === corpo) {
    corpo.removeChild(attesa);
  }
  if (dati === null) {
    corpo.appendChild(crea("div", "riquadro-errore", "Non riesco a leggere i clienti. Controlla la connessione e riprova."));
    var rigaErrore = avvisiCreaRigaBottoni(function () {
      avvisiVaiAlPasso(2);
    }, "Riprova", function () {
      avvisiDisegnaPasso();
    });
    corpo.appendChild(rigaErrore.riga);
    return;
  }

  var calcolo = avvisiCalcolaDestinatari(dati.clienti, dati.ordiniAperti, regola);
  var bottoni = avvisiCreaRigaBottoni(function () {
    avvisiVaiAlPasso(2);
  }, "Avanti", function () {
    var destinatari = calcolo.candidati;
    if (regola === "scelta") {
      destinatari = avvisiApplicaScelta(calcolo.candidati, avvisiNuovo.scelti);
    }
    if (destinatari.length === 0) {
      return;
    }
    avvisiNuovo.destinatari = destinatari;
    avvisiVaiAlPasso(4);
  });

  if (regola === "scelta") {
    avvisiDisegnaScelta(corpo, calcolo, dati.clienti.length, bottoni.avanti);
  } else {
    avvisiDisegnaElencoDestinatari(corpo, calcolo, regola, dati.clienti.length, bottoni.avanti);
  }
  avvisiDisegnaEsclusi(corpo, calcolo.esclusi);
  corpo.appendChild(bottoni.riga);
}

// Regole "consenso" e "consenso_e_ordini": quanti sono e l'elenco dei nomi
function avvisiDisegnaElencoDestinatari(corpo, calcolo, regola, quantiClienti, avanti) {
  var candidati = calcolo.candidati;
  if (candidati.length === 0) {
    corpo.appendChild(crea("div", "riquadro-info", avvisiPercheNessuno(regola, quantiClienti)));
    avanti.disabled = true;
    return;
  }
  corpo.appendChild(crea("p", "contatore", avvisiClienti(candidati.length)));
  var spiega = "Lo riceveranno questi clienti:";
  if (calcolo.perOrdine > 0) {
    spiega = "Lo riceveranno questi clienti (" + calcolo.perOrdine + " solo perché hanno un ordine da ritirare):";
  }
  corpo.appendChild(crea("p", "", spiega));
  var elenco = crea("ul", "");
  for (var i = 0; i < candidati.length; i++) {
    var voce = crea("li", "", avvisiNomeCompleto(candidati[i]) + " ");
    if (candidati[i].consenso !== true) {
      voce.appendChild(crea("span", "pillola", "ha un ordine da ritirare"));
    }
    elenco.appendChild(voce);
  }
  corpo.appendChild(elenco);
}

// Chi resta fuori perché il numero di telefono non va bene
function avvisiDisegnaEsclusi(corpo, esclusi) {
  if (esclusi.length === 0) {
    return;
  }
  var nomi = "";
  for (var i = 0; i < esclusi.length; i++) {
    if (i > 0) {
      nomi = nomi + ", ";
    }
    nomi = nomi + avvisiNomeCompleto(esclusi[i]);
  }
  var verbo = "non riceveranno";
  if (esclusi.length === 1) {
    verbo = "non riceverà";
  }
  corpo.appendChild(crea("div", "riquadro-attenzione", avvisiClienti(esclusi.length) + " " + verbo + " l'avviso perché il numero di telefono non va bene: " + nomi + ". Puoi correggerlo nella scheda Clienti."));
}

// Regola "scelta": caselle da spuntare, con ricerca e "Seleziona tutti / Nessuno"
function avvisiDisegnaScelta(corpo, calcolo, quantiClienti, avanti) {
  if (calcolo.candidati.length === 0) {
    corpo.appendChild(crea("div", "riquadro-info", avvisiPercheNessuno("scelta", quantiClienti)));
    avanti.disabled = true;
    return;
  }
  var scelta = {
    candidati: calcolo.candidati,
    contatore: crea("p", "contatore", ""),
    nessuno: crea("p", "campo-aiuto", "Spunta almeno un cliente per andare avanti."),
    elenco: crea("div", ""),
    avanti: avanti
  };
  corpo.appendChild(scelta.contatore);

  var cerca = crea("input", "campo-cerca");
  cerca.type = "search";
  cerca.placeholder = "Cerca per nome o telefono";
  cerca.setAttribute("aria-label", "Cerca un cliente");
  cerca.value = avvisiNuovo.ricerca;
  cerca.addEventListener("input", function () {
    avvisiNuovo.ricerca = cerca.value;
    avvisiDisegnaCaselle(scelta);
  });
  corpo.appendChild(cerca);

  var riga = crea("div", "riga-bottoni");
  riga.appendChild(creaBottone("Seleziona tutti", "bottone-secondario bottone-piccolo", function () {
    avvisiSegnaVisibili(scelta, true);
  }));
  riga.appendChild(creaBottone("Nessuno", "bottone-secondario bottone-piccolo", function () {
    avvisiSegnaVisibili(scelta, false);
  }));
  corpo.appendChild(riga);
  corpo.appendChild(scelta.elenco);
  corpo.appendChild(scelta.nessuno);
  avvisiDisegnaCaselle(scelta);
}

// Spunta o toglie la spunta a tutti quelli che si vedono (con la ricerca attuale)
function avvisiSegnaVisibili(scelta, valore) {
  var visibili = avvisiFiltraRicerca(scelta.candidati, avvisiNuovo.ricerca);
  for (var i = 0; i < visibili.length; i++) {
    if (valore) {
      avvisiNuovo.scelti[visibili[i].id] = true;
    } else {
      delete avvisiNuovo.scelti[visibili[i].id];
    }
  }
  avvisiDisegnaCaselle(scelta);
}

function avvisiDisegnaCaselle(scelta) {
  svuota(scelta.elenco);
  var visibili = avvisiFiltraRicerca(scelta.candidati, avvisiNuovo.ricerca);
  if (visibili.length === 0) {
    scelta.elenco.appendChild(crea("p", "vuoto", "Nessun cliente trovato con questa ricerca."));
  }
  for (var i = 0; i < visibili.length; i++) {
    scelta.elenco.appendChild(avvisiCreaCasella(visibili[i], scelta));
  }
  avvisiAggiornaScelta(scelta);
}

function avvisiCreaCasella(cliente, scelta) {
  var etichetta = crea("label", "casella");
  var casella = crea("input", "");
  casella.type = "checkbox";
  casella.checked = avvisiNuovo.scelti[cliente.id] === true;
  casella.addEventListener("change", function () {
    if (casella.checked) {
      avvisiNuovo.scelti[cliente.id] = true;
    } else {
      delete avvisiNuovo.scelti[cliente.id];
    }
    avvisiAggiornaScelta(scelta);
  });
  etichetta.appendChild(casella);
  etichetta.appendChild(document.createTextNode(" " + avvisiNomeCompleto(cliente) + " · " + telefonoLeggibile(cliente.telefono)));
  return etichetta;
}

function avvisiAggiornaScelta(scelta) {
  var quanti = avvisiApplicaScelta(scelta.candidati, avvisiNuovo.scelti).length;
  scelta.contatore.textContent = "Scelti: " + quanti + " di " + scelta.candidati.length;
  scelta.avanti.disabled = quanti === 0;
  scelta.nessuno.hidden = quanti > 0;
}


// ---------- Passo 4: anteprima e creazione della coda ----------

function avvisiPassoAnteprima(corpo) {
  var destinatari = avvisiNuovo.destinatari;
  if (destinatari.length === 0) {
    avvisiVaiAlPasso(3);
    return;
  }
  var primo = destinatari[0];
  var testoFinale = componiMessaggio(avvisiNuovo.testo, primo, null, {
    data: avvisiDataDelTesto(),
    conFraseSalva: deveAvereFraseSalva(primo),
    conFraseStop: true
  });
  corpo.appendChild(crea("p", "", "Ecco come lo vedrà " + primo.nome + ":"));
  corpo.appendChild(avvisiCreaAnteprima(avvisiNuovo.immagine, testoFinale));
  var aiuto = "Per ogni cliente cambia il nome.";
  if (STATO.impostazioni && STATO.impostazioni.frase_salva_attiva) {
    aiuto = aiuto + " La frase per salvare il numero c'è solo per chi non l'ha ancora ricevuta.";
  }
  corpo.appendChild(crea("p", "campo-aiuto", aiuto));

  var quanti = destinatari.length;
  corpo.appendChild(crea("p", "", "Verrà mandato a " + avvisiClienti(quanti) + ", uno alla volta: per ognuno si apre la sua chat con il messaggio già scritto e tu premi Invio."));
  var limite = avvisiLimiteGiornaliero();
  if (quanti > limite) {
    var giorni = avvisiGiorniNecessari(quanti, limite);
    corpo.appendChild(crea("div", "riquadro-info", "Per non rischiare il blocco di WhatsApp è meglio mandare al massimo " + limite + " messaggi al giorno: ci vorranno circa " + giorni + " giorni. Ogni giorno riparti da dove eri arrivata: il punto resta salvato."));
  }
  if (avvisiNuovo.immagine) {
    corpo.appendChild(crea("div", "riquadro-info", "Ogni volta che apri una chat l'app copia l'immagine: nella chat incollala (Ctrl+V sul PC, tieni premuto → Incolla sul telefono) e poi premi Invio."));
  }

  var bottoni = avvisiCreaRigaBottoni(function () {
    avvisiVaiAlPasso(3);
  }, "Crea la coda", function () {
    avvisiCreaCoda(bottoni.avanti);
  });
  corpo.appendChild(bottoni.riga);
}

async function avvisiCreaCoda(bottone) {
  if (avvisiNuovo === null || bottone.disabled) {
    return;
  }
  var numero = avvisiNuovo.numero;
  var immagine = avvisiNuovo.immagine;
  var ids = [];
  for (var i = 0; i < avvisiNuovo.destinatari.length; i++) {
    ids.push(avvisiNuovo.destinatari[i].id);
  }
  bottone.disabled = true;
  bottone.textContent = "Creo la coda…";

  // L'immagine serve alla coda: la si segna subito, così non viene cancellata
  // se la finestra si chiude mentre si aspetta il database
  var eraDaTenere = false;
  if (immagine) {
    eraDaTenere = avvisiNuovo.immaginiDaTenere[immagine] === true;
    avvisiNuovo.immaginiDaTenere[immagine] = true;
  }

  // Il database ricontrolla che ogni cliente rispetti la regola del tipo
  var risposta = await db().rpc("crea_coda_avviso", {
    p_tipo_id: avvisiNuovo.tipoId,
    p_testo: avvisiNuovo.testo,
    p_immagine: immagine,
    p_data: avvisiDataDelTesto(),
    p_clienti: ids
  });
  if (controllaErrore(risposta, "Non sono riuscito a creare la coda. Forse un cliente ha cambiato idea sugli avvisi: torna indietro e riprova.")) {
    if (avvisiPercorsoAttivo(numero)) {
      if (immagine && !eraDaTenere) {
        avvisiNuovo.immaginiDaTenere[immagine] = false;
      }
      bottone.disabled = false;
      bottone.textContent = "Crea la coda";
    }
    return;
  }
  var avvisoId = risposta.data;
  if (avvisiPercorsoAttivo(numero)) {
    chiudiFinestra();
  }
  mostraMessaggio("La coda è pronta: ora mandalo un cliente alla volta.", "ok");
  if (avvisiEUuid(avvisoId)) {
    avvisiApriCoda(avvisoId);
  } else {
    disegnaAvvisi();
  }
}
