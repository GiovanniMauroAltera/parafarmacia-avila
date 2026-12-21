// giornate.js — scheda "Giornate"
//
// Le giornate speciali in negozio (per esempio "Controllo dell'udito"):
// - ogni giornata ha una data, un orario di inizio e di fine e la durata di
//   ogni visita: l'app crea da sola gli orari (9:00, 9:20, 9:40...);
// - quando un cliente si prenota (di solito risponde su WhatsApp), la
//   proprietaria lo segna qui in un orario libero;
// - da qui manda la conferma e il promemoria su WhatsApp e, il giorno
//   della giornata, segna chi è venuto.
// Le regole (orario giusto, posti pieni) le controlla anche il database.

var giornateApertaId = null;         // la giornata aperta nel dettaglio (null = elenco)
var giornateChiaveAperta = "giornate-aperta";
var giornateNumeroDisegno = 0;       // per non mescolare due ridisegni insieme
var giornateDurate = [10, 15, 20, 30, 45, 60];
var giornateTitoliPronti = ["Controllo dell'udito", "Analisi della pelle", "Misurazione della pressione", "Consulenza nutrizionale"];

var giornateTestoConferma = "Buongiorno {nome}, la sua prenotazione per «{titolo}» è confermata: {data} alle {ora} alla {negozio}. Se non può venire, ci avvisi rispondendo a questo messaggio. Grazie!";
var giornateTestoPromemoria = "Buongiorno {nome}, le ricordiamo l'appuntamento per «{titolo}» {data} alle {ora} alla {negozio}. A presto!";


// ---------- Piccoli aiuti per gli orari ----------

// "09:20:00" oppure "09:20" -> 560 minuti dalla mezzanotte
function giornateMinuti(orario) {
  var pezzi = String(orario || "").split(":");
  if (pezzi.length < 2) {
    return null;
  }
  var ore = parseInt(pezzi[0], 10);
  var minuti = parseInt(pezzi[1], 10);
  if (isNaN(ore) || isNaN(minuti)) {
    return null;
  }
  return ore * 60 + minuti;
}

// 560 -> "09:20"
function giornateTestoOra(minuti) {
  var ore = String(Math.floor(minuti / 60));
  var resto = String(minuti % 60);
  if (ore.length < 2) {
    ore = "0" + ore;
  }
  if (resto.length < 2) {
    resto = "0" + resto;
  }
  return ore + ":" + resto;
}

// Tutti gli orari della giornata: ["09:00", "09:20", "09:40"]
function giornateOrari(giornata) {
  var orari = [];
  var inizio = giornateMinuti(giornata.ora_inizio);
  var fine = giornateMinuti(giornata.ora_fine);
  var durata = Number(giornata.durata_minuti);
  if (inizio === null || fine === null || !(durata > 0)) {
    return orari;
  }
  for (var m = inizio; m + durata <= fine; m = m + durata) {
    orari.push(giornateTestoOra(m));
  }
  return orari;
}

function giornatePostiTotali(giornata) {
  return giornateOrari(giornata).length * Number(giornata.posti_per_orario || 1);
}

function giornateRiassuntoOrari(giornata) {
  return "dalle " + giornateTestoOra(giornateMinuti(giornata.ora_inizio)) +
    " alle " + giornateTestoOra(giornateMinuti(giornata.ora_fine)) +
    " · visite da " + giornata.durata_minuti + " minuti";
}

function giornateLeggiMemoria() {
  try {
    return window.sessionStorage.getItem(giornateChiaveAperta);
  } catch (errore) {
    return null;
  }
}

function giornateScriviMemoria(valore) {
  try {
    if (valore === null) {
      window.sessionStorage.removeItem(giornateChiaveAperta);
    } else {
      window.sessionStorage.setItem(giornateChiaveAperta, valore);
    }
  } catch (errore) {
    // navigazione privata: pazienza, si riparte dall'elenco
  }
}

function giornateApri(id) {
  giornateApertaId = id;
  giornateScriviMemoria(id);
  window.scrollTo(0, 0);
  disegnaGiornate();
}

function giornateTornaAllElenco() {
  giornateApertaId = null;
  giornateScriviMemoria(null);
  disegnaGiornate();
}


// ---------- La scheda ----------

async function disegnaGiornate() {
  if (giornateApertaId === null) {
    giornateApertaId = giornateLeggiMemoria();
  }
  giornateNumeroDisegno = giornateNumeroDisegno + 1;
  var numero = giornateNumeroDisegno;
  var pagina = crea("div", "");
  if (giornateApertaId) {
    await giornateDisegnaDettaglio(pagina, giornateApertaId);
  } else {
    await giornateDisegnaElenco(pagina);
  }
  // se nel frattempo è partito un altro ridisegno, vince quello
  if (numero !== giornateNumeroDisegno) {
    return;
  }
  var sezione = document.getElementById("scheda-giornate");
  svuota(sezione);
  sezione.appendChild(pagina);
}

async function giornateDisegnaElenco(pagina) {
  var barra = crea("div", "barra-strumenti");
  barra.appendChild(crea("h2", "titolo-scheda", "Giornate"));
  barra.appendChild(creaBottone("+ Nuova giornata", "bottone-principale", function () {
    giornateApriModulo(null);
  }));
  pagina.appendChild(barra);
  pagina.appendChild(crea("p", "campo-aiuto", "Le giornate speciali in negozio, per esempio il controllo gratuito dell'udito. Quando un cliente si prenota (di solito ti risponde su WhatsApp) lo segni qui nel suo orario."));

  var risposta = await db().from("giornate").select("*").order("data", { ascending: true }).order("ora_inizio", { ascending: true });
  if (controllaErrore(risposta, "Non riesco a leggere le giornate. Controlla la connessione.")) {
    return;
  }
  var giornate = risposta.data || [];
  var prenotate = await db().from("prenotazioni").select("giornata_id");
  var quante = {};
  if (!prenotate.error && prenotate.data) {
    for (var p = 0; p < prenotate.data.length; p++) {
      var chiave = prenotate.data[p].giornata_id;
      if (!quante[chiave]) {
        quante[chiave] = 0;
      }
      quante[chiave] = quante[chiave] + 1;
    }
  }

  var oggi = oggiTestoISO();
  var future = [];
  var passate = [];
  for (var i = 0; i < giornate.length; i++) {
    if (giornate[i].data >= oggi) {
      future.push(giornate[i]);
    } else {
      passate.unshift(giornate[i]);
    }
  }

  pagina.appendChild(crea("h3", "sezione-titolo", "In arrivo"));
  if (future.length === 0) {
    pagina.appendChild(crea("p", "vuoto", "Nessuna giornata in programma. Premi “+ Nuova giornata” per crearne una."));
  }
  var elenco = crea("div", "elenco");
  for (var f = 0; f < future.length; f++) {
    elenco.appendChild(giornateCarta(future[f], quante[future[f].id] || 0));
  }
  pagina.appendChild(elenco);

  if (passate.length > 0) {
    pagina.appendChild(crea("h3", "sezione-titolo", "Passate"));
    var elencoPassate = crea("div", "elenco");
    for (var v = 0; v < passate.length && v < 10; v++) {
      elencoPassate.appendChild(giornateCarta(passate[v], quante[passate[v].id] || 0));
    }
    pagina.appendChild(elencoPassate);
  }
}

function giornateCarta(giornata, prenotati) {
  var carta = crea("div", "carta");
  var titolo = crea("div", "carta-titolo", giornata.titolo);
  if (giornata.annullata) {
    titolo.appendChild(document.createTextNode(" "));
    titolo.appendChild(crea("span", "etichetta-stato stato-annullato", "Annullata"));
  }
  carta.appendChild(titolo);
  carta.appendChild(crea("div", "carta-sotto", formattaDataLunga(giornata.data) + " · " + giornateRiassuntoOrari(giornata)));
  var posti = giornatePostiTotali(giornata);
  var liberi = posti - prenotati;
  if (liberi < 0) {
    liberi = 0;
  }
  var testoPosti = prenotati + " prenotati su " + posti + " posti";
  if (liberi === 0 && posti > 0) {
    testoPosti = testoPosti + " · completa";
  } else {
    testoPosti = testoPosti + " · " + liberi + " liberi";
  }
  carta.appendChild(crea("span", "pillola", testoPosti));
  var azioni = crea("div", "carta-azioni");
  azioni.appendChild(creaBottone("Apri la lista", "bottone-principale bottone-piccolo", function () {
    giornateApri(giornata.id);
  }));
  carta.appendChild(azioni);
  return carta;
}


// ---------- Il dettaglio di una giornata: orari e prenotati ----------

async function giornateDisegnaDettaglio(pagina, id) {
  var barra = crea("div", "barra-strumenti");
  barra.appendChild(creaBottone("← Tutte le giornate", "bottone-secondario bottone-piccolo", giornateTornaAllElenco));
  pagina.appendChild(barra);

  var risposta = await db().from("giornate").select("*").eq("id", id).maybeSingle();
  if (controllaErrore(risposta, "Non riesco a leggere la giornata. Controlla la connessione.")) {
    return;
  }
  var giornata = risposta.data;
  if (!giornata) {
    // cancellata dall'altro dispositivo
    giornateApertaId = null;
    giornateScriviMemoria(null);
    pagina.appendChild(crea("p", "vuoto", "Questa giornata non c'è più."));
    return;
  }

  var rispostaPrenotazioni = await db().from("prenotazioni").select("*").eq("giornata_id", id).order("orario", { ascending: true });
  if (controllaErrore(rispostaPrenotazioni, "Non riesco a leggere le prenotazioni.")) {
    return;
  }
  var prenotazioni = rispostaPrenotazioni.data || [];
  var idClienti = [];
  for (var i = 0; i < prenotazioni.length; i++) {
    idClienti.push(prenotazioni[i].cliente_id);
  }
  var clienti = {};
  if (idClienti.length > 0) {
    var rispostaClienti = await db().from("clienti").select("*").in("id", idClienti);
    if (controllaErrore(rispostaClienti, "Non riesco a leggere i clienti prenotati.")) {
      return;
    }
    for (var c = 0; c < rispostaClienti.data.length; c++) {
      clienti[rispostaClienti.data[c].id] = rispostaClienti.data[c];
    }
  }

  // intestazione
  var testa = crea("div", "carta");
  var titolo = crea("h2", "titolo-scheda", giornata.titolo);
  testa.appendChild(titolo);
  testa.appendChild(crea("div", "carta-sotto", formattaDataLunga(giornata.data) + " · " + giornateRiassuntoOrari(giornata)));
  if (giornata.posti_per_orario > 1) {
    testa.appendChild(crea("div", "carta-sotto", giornata.posti_per_orario + " persone per ogni orario"));
  }
  if (giornata.note) {
    testa.appendChild(crea("p", "", giornata.note));
  }
  var posti = giornatePostiTotali(giornata);
  testa.appendChild(crea("span", "pillola", prenotazioni.length + " prenotati su " + posti + " posti"));
  if (giornata.annullata) {
    testa.appendChild(crea("div", "riquadro-attenzione", "Questa giornata è annullata: avvisa i prenotati con il tasto 💬 accanto a ognuno."));
  }
  var azioniTesta = crea("div", "carta-azioni");
  azioniTesta.appendChild(creaBottone("Modifica", "bottone-secondario bottone-piccolo", function () {
    giornateApriModulo(giornata);
  }));
  var testoAnnulla = "Annulla la giornata";
  if (giornata.annullata) {
    testoAnnulla = "Rimettila in programma";
  }
  var bottoneAnnulla = creaBottone(testoAnnulla, "bottone-secondario bottone-piccolo", function () {
    if (!giornata.annullata && !confermaConDoppioTocco(bottoneAnnulla, "Tocca ancora per annullarla", "La giornata resta nell'elenco come annullata, con i suoi prenotati.")) {
      return;
    }
    giornateCambiaAnnullata(giornata, !giornata.annullata);
  });
  azioniTesta.appendChild(bottoneAnnulla);
  var bottoneElimina = creaBottone("Elimina", "bottone-pericolo bottone-piccolo", function () {
    if (!confermaConDoppioTocco(bottoneElimina, "Tocca ancora per eliminarla", "Cancella la giornata e tutte le sue prenotazioni. Non si può annullare.")) {
      return;
    }
    giornateElimina(giornata);
  });
  azioniTesta.appendChild(bottoneElimina);
  testa.appendChild(azioniTesta);
  pagina.appendChild(testa);

  // un riquadro per ogni orario
  var orari = giornateOrari(giornata);
  var perOrario = {};
  var fuoriOrario = [];
  for (var k = 0; k < orari.length; k++) {
    perOrario[orari[k]] = [];
  }
  for (var p = 0; p < prenotazioni.length; p++) {
    var ora = String(prenotazioni[p].orario).substring(0, 5);
    if (perOrario[ora]) {
      perOrario[ora].push(prenotazioni[p]);
    } else {
      fuoriOrario.push(prenotazioni[p]);
    }
  }

  var elenco = crea("div", "elenco");
  for (var o = 0; o < orari.length; o++) {
    elenco.appendChild(giornateRigaOrario(giornata, orari[o], perOrario[orari[o]], clienti, orari));
  }
  pagina.appendChild(elenco);

  if (fuoriOrario.length > 0) {
    pagina.appendChild(crea("div", "riquadro-attenzione", "Queste prenotazioni non sono più in un orario della giornata (hai cambiato gli orari): spostale con “Sposta”."));
    var elencoFuori = crea("div", "elenco");
    for (var x = 0; x < fuoriOrario.length; x++) {
      var cartaFuori = crea("div", "carta");
      cartaFuori.appendChild(crea("div", "carta-titolo", String(fuoriOrario[x].orario).substring(0, 5)));
      cartaFuori.appendChild(giornatePrenotato(giornata, fuoriOrario[x], clienti[fuoriOrario[x].cliente_id], orari));
      elencoFuori.appendChild(cartaFuori);
    }
    pagina.appendChild(elencoFuori);
  }
}

function giornateRigaOrario(giornata, orario, prenotati, clienti, orari) {
  var carta = crea("div", "carta giornate-orario");
  carta.appendChild(crea("div", "carta-titolo", orario));
  for (var i = 0; i < prenotati.length; i++) {
    carta.appendChild(giornatePrenotato(giornata, prenotati[i], clienti[prenotati[i].cliente_id], orari));
  }
  var liberi = Number(giornata.posti_per_orario || 1) - prenotati.length;
  if (liberi > 0 && !giornata.annullata) {
    var testo = "+ Prenota";
    if (liberi > 1 && prenotati.length > 0) {
      testo = "+ Prenota (" + liberi + " posti liberi)";
    }
    carta.appendChild(creaBottone(testo, "bottone-secondario bottone-piccolo", function () {
      giornateApriPrenotazione(giornata, orario);
    }));
  } else if (liberi <= 0) {
    carta.appendChild(crea("span", "pillola", "Pieno"));
  }
  return carta;
}

// Una persona prenotata, con i suoi bottoni
function giornatePrenotato(giornata, prenotazione, cliente, orari) {
  var riga = crea("div", "giornate-prenotato");
  if (!cliente) {
    riga.appendChild(crea("p", "campo-aiuto", "Cliente non trovato (forse cancellato)."));
    return riga;
  }
  riga.appendChild(crea("strong", "", clientiNomeCompleto(cliente)));
  riga.appendChild(crea("div", "carta-sotto", telefonoLeggibile(cliente.telefono)));
  var stati = crea("div", "");
  if (prenotazione.confermata_il) {
    stati.appendChild(crea("span", "pillola", "Conferma mandata ✓"));
  }
  if (prenotazione.promemoria_il) {
    stati.appendChild(crea("span", "pillola", "Promemoria mandato ✓"));
  }
  if (prenotazione.presente === true) {
    stati.appendChild(crea("span", "etichetta-stato stato-arrivato", "Presente"));
  }
  if (prenotazione.presente === false) {
    stati.appendChild(crea("span", "etichetta-stato stato-annullato", "Assente"));
  }
  riga.appendChild(stati);
  if (prenotazione.note) {
    riga.appendChild(crea("div", "campo-aiuto", prenotazione.note));
  }

  var azioni = crea("div", "carta-azioni");
  azioni.appendChild(creaBottone("Conferma", "bottone-whatsapp bottone-piccolo", function () {
    giornateApriMessaggio(giornata, prenotazione, cliente, "conferma");
  }));
  azioni.appendChild(creaBottone("Promemoria", "bottone-whatsapp bottone-piccolo", function () {
    giornateApriMessaggio(giornata, prenotazione, cliente, "promemoria");
  }));
  // il giorno della giornata (o dopo) si segna chi è venuto e chi no
  if (giornata.data <= oggiTestoISO()) {
    azioni.appendChild(creaBottone("✓ Presente", "bottone-secondario bottone-piccolo", function () {
      giornateSegnaPresenza(prenotazione, true);
    }));
    azioni.appendChild(creaBottone("✗ Assente", "bottone-secondario bottone-piccolo", function () {
      giornateSegnaPresenza(prenotazione, false);
    }));
  }
  azioni.appendChild(creaBottone("Sposta", "bottone-secondario bottone-piccolo", function () {
    giornateApriSposta(giornata, prenotazione, cliente, orari);
  }));
  var bottoneTogli = creaBottone("Togli", "bottone-pericolo bottone-piccolo", function () {
    if (!confermaConDoppioTocco(bottoneTogli, "Tocca ancora per togliere", "Il posto torna libero.")) {
      return;
    }
    giornateTogli(prenotazione);
  });
  azioni.appendChild(bottoneTogli);
  riga.appendChild(azioni);
  return riga;
}


// ---------- Nuova giornata / modifica ----------

function giornateApriModulo(giornata) {
  var titoloFinestra = "Nuova giornata";
  if (giornata) {
    titoloFinestra = "Modifica la giornata";
  }
  var corpo = apriFinestra(titoloFinestra);
  var modulo = crea("div", "modulo");

  var valoreTitolo = "";
  var valoreData = oggiTestoISO();
  var valoreInizio = "09:00";
  var valoreFine = "13:00";
  var valoreDurata = 20;
  var valorePosti = 1;
  var valoreNote = "";
  if (giornata) {
    valoreTitolo = giornata.titolo;
    valoreData = giornata.data;
    valoreInizio = String(giornata.ora_inizio).substring(0, 5);
    valoreFine = String(giornata.ora_fine).substring(0, 5);
    valoreDurata = giornata.durata_minuti;
    valorePosti = giornata.posti_per_orario;
    valoreNote = giornata.note || "";
  }

  var campoTitolo = creaCampo("Che giornata è?", "text", valoreTitolo, "Per esempio «Controllo dell'udito».");
  campoTitolo.input.maxLength = 100;
  modulo.appendChild(campoTitolo.contenitore);
  var pronti = crea("div", "riga-bottoni");
  for (var i = 0; i < giornateTitoliPronti.length; i++) {
    pronti.appendChild(giornateBottoneTitolo(giornateTitoliPronti[i], campoTitolo.input));
  }
  modulo.appendChild(pronti);

  var campoData = creaCampo("Data", "date", valoreData);
  modulo.appendChild(campoData.contenitore);
  var campoInizio = creaCampo("Dalle", "time", valoreInizio);
  modulo.appendChild(campoInizio.contenitore);
  var campoFine = creaCampo("Alle", "time", valoreFine);
  modulo.appendChild(campoFine.contenitore);

  var campoDurata = creaCampo("Quanto dura ogni visita", "select", "");
  for (var d = 0; d < giornateDurate.length; d++) {
    var opzione = crea("option", "", giornateDurate[d] + " minuti");
    opzione.value = String(giornateDurate[d]);
    campoDurata.input.appendChild(opzione);
  }
  campoDurata.input.value = String(valoreDurata);
  if (campoDurata.input.value !== String(valoreDurata)) {
    // una durata che non è nell'elenco (giornata vecchia): la aggiungo
    var altra = crea("option", "", valoreDurata + " minuti");
    altra.value = String(valoreDurata);
    campoDurata.input.appendChild(altra);
    campoDurata.input.value = String(valoreDurata);
  }
  modulo.appendChild(campoDurata.contenitore);

  var campoPosti = creaCampo("Quante persone per ogni orario", "number", valorePosti, "Di solito 1. Metti 2 se ci sono due persone che fanno le visite.");
  campoPosti.input.min = "1";
  campoPosti.input.max = "20";
  modulo.appendChild(campoPosti.contenitore);

  var campoNote = creaCampo("Note (le vedi solo tu)", "textarea", valoreNote, "Per esempio chi fa le visite o cosa portare.");
  campoNote.input.maxLength = 500;
  modulo.appendChild(campoNote.contenitore);

  var anteprima = crea("p", "riquadro-info", "");
  modulo.appendChild(anteprima);
  var errore = crea("p", "campo-errore", "");
  modulo.appendChild(errore);

  function aggiornaAnteprima() {
    var prova = {
      ora_inizio: campoInizio.input.value,
      ora_fine: campoFine.input.value,
      durata_minuti: Number(campoDurata.input.value),
      posti_per_orario: Number(campoPosti.input.value) || 1
    };
    var orari = giornateOrari(prova);
    if (orari.length === 0) {
      anteprima.textContent = "Con questi orari non c'è posto per nessuna visita.";
      return;
    }
    anteprima.textContent = "Orari: " + orari.join(", ") + " — in tutto " + (orari.length * prova.posti_per_orario) + " posti.";
  }
  campoInizio.input.addEventListener("input", aggiornaAnteprima);
  campoFine.input.addEventListener("input", aggiornaAnteprima);
  campoDurata.input.addEventListener("change", aggiornaAnteprima);
  campoPosti.input.addEventListener("input", aggiornaAnteprima);
  aggiornaAnteprima();

  var riga = crea("div", "riga-bottoni");
  var bottoneSalva = creaBottone("Salva", "bottone-principale", async function () {
    errore.textContent = "";
    var campi = {
      titolo: campoTitolo.input.value.trim(),
      data: campoData.input.value,
      ora_inizio: campoInizio.input.value,
      ora_fine: campoFine.input.value,
      durata_minuti: Number(campoDurata.input.value),
      posti_per_orario: Number(campoPosti.input.value),
      note: campoNote.input.value.trim()
    };
    if (campi.titolo === "") {
      errore.textContent = "Scrivi che giornata è.";
      return;
    }
    if (!campi.data) {
      errore.textContent = "Scegli la data.";
      return;
    }
    if (giornateOrari(campi).length === 0) {
      errore.textContent = "Controlla gli orari: la fine deve venire dopo l'inizio e deve starci almeno una visita.";
      return;
    }
    if (!(campi.posti_per_orario >= 1 && campi.posti_per_orario <= 20)) {
      errore.textContent = "Le persone per ogni orario vanno da 1 a 20.";
      return;
    }
    bottoneSalva.disabled = true;
    var risposta;
    if (giornata) {
      risposta = await db().from("giornate").update(campi).eq("id", giornata.id).select().single();
    } else {
      risposta = await db().from("giornate").insert(campi).select().single();
    }
    bottoneSalva.disabled = false;
    if (controllaErrore(risposta, "La giornata non è stata salvata. Controlla la connessione e riprova.")) {
      return;
    }
    chiudiFinestra();
    mostraMessaggio("Giornata salvata ✓", "ok");
    giornateApri(risposta.data.id);
  });
  riga.appendChild(bottoneSalva);
  riga.appendChild(creaBottone("Annulla", "bottone-secondario", chiudiFinestra));
  modulo.appendChild(riga);
  corpo.appendChild(modulo);
  campoTitolo.input.focus();
}

function giornateBottoneTitolo(testo, input) {
  return creaBottone(testo, "filtro", function () {
    input.value = testo;
    input.focus();
  });
}

async function giornateCambiaAnnullata(giornata, annullata) {
  var risposta = await db().from("giornate").update({ annullata: annullata }).eq("id", giornata.id).select().single();
  if (controllaErrore(risposta, "Non sono riuscito a cambiare la giornata. Riprova.")) {
    return;
  }
  if (annullata) {
    mostraMessaggio("Giornata annullata. Ricordati di avvisare i prenotati.", "info");
  } else {
    mostraMessaggio("La giornata è di nuovo in programma.", "ok");
  }
  disegnaGiornate();
}

async function giornateElimina(giornata) {
  var risposta = await db().from("giornate").delete().eq("id", giornata.id);
  if (controllaErrore(risposta, "La giornata non è stata eliminata. Riprova.")) {
    return;
  }
  mostraMessaggio("Giornata eliminata.", "ok");
  giornateTornaAllElenco();
}


// ---------- Prenotare un cliente in un orario ----------

async function giornateApriPrenotazione(giornata, orario) {
  var corpo = apriFinestra("Prenota alle " + orario);
  corpo.appendChild(crea("p", "campo-aiuto", giornata.titolo + " · " + formattaDataLunga(giornata.data)));
  var clienti = await clientiTutti();

  var campo = creaCampo("Cliente", "text", "", "Scrivi nome, cognome o telefono e scegli dall'elenco.");
  corpo.appendChild(campo.contenitore);
  var tendina = crea("div", "suggerimenti");
  campo.contenitore.appendChild(tendina);
  var scelto = null;
  var riquadroScelto = crea("p", "riquadro-info", "");
  riquadroScelto.hidden = true;
  corpo.appendChild(riquadroScelto);

  function scegli(cliente) {
    scelto = cliente;
    campo.input.value = clientiNomeCompleto(cliente);
    svuota(tendina);
    riquadroScelto.hidden = false;
    riquadroScelto.textContent = "Prenoti " + clientiNomeCompleto(cliente) + " (" + telefonoLeggibile(cliente.telefono) + ") alle " + orario + ".";
  }

  function aggiornaTendina() {
    svuota(tendina);
    scelto = null;
    riquadroScelto.hidden = true;
    var cercato = normalizzaTesto(campo.input.value);
    if (cercato.length < 2) {
      return;
    }
    var parole = cercato.split(" ");
    var trovati = 0;
    for (var i = 0; i < clienti.length && trovati < 8; i++) {
      var pagliaio = normalizzaTesto(clienti[i].nome + " " + (clienti[i].cognome || "") + " " + clienti[i].telefono);
      var tutte = true;
      for (var p = 0; p < parole.length; p++) {
        if (parole[p] !== "" && pagliaio.indexOf(parole[p].replace(/[\s+-]/g, "")) < 0 && pagliaio.indexOf(parole[p]) < 0) {
          tutte = false;
        }
      }
      if (tutte) {
        tendina.appendChild(giornateSuggerimento(clienti[i], scegli));
        trovati = trovati + 1;
      }
    }
    if (trovati === 0) {
      tendina.appendChild(crea("div", "suggerimento", "Nessun cliente trovato: usa “+ Nuovo cliente”."));
    }
  }
  campo.input.addEventListener("input", aggiornaTendina);

  var campoNote = creaCampo("Note (facoltative)", "text", "", "Per esempio «porta gli esami precedenti».");
  campoNote.input.maxLength = 300;
  corpo.appendChild(campoNote.contenitore);

  var riga = crea("div", "riga-bottoni");
  var bottonePrenota = creaBottone("Prenota", "bottone-principale", async function () {
    if (!scelto) {
      mostraMessaggio("Scegli il cliente dall'elenco (o creane uno nuovo).", "errore");
      return;
    }
    bottonePrenota.disabled = true;
    var fatto = await giornateSalvaPrenotazione(giornata, scelto, orario, campoNote.input.value.trim());
    bottonePrenota.disabled = false;
    if (fatto) {
      chiudiFinestra();
      disegnaGiornate();
    }
  });
  riga.appendChild(bottonePrenota);
  riga.appendChild(creaBottone("+ Nuovo cliente", "bottone-secondario", function () {
    apriNuovoCliente(async function (cliente) {
      var fatto = await giornateSalvaPrenotazione(giornata, cliente, orario, "");
      if (fatto) {
        chiudiFinestra();
      }
      disegnaGiornate();
    }, campo.input.value);
  }));
  corpo.appendChild(riga);
  campo.input.focus();
}

function giornateSuggerimento(cliente, alClick) {
  var voce = crea("div", "suggerimento");
  voce.appendChild(crea("strong", "", clientiNomeCompleto(cliente)));
  voce.appendChild(crea("small", "", " " + telefonoLeggibile(cliente.telefono)));
  voce.addEventListener("click", function () {
    alClick(cliente);
  });
  return voce;
}

async function giornateSalvaPrenotazione(giornata, cliente, orario, note) {
  var risposta = await db().from("prenotazioni").insert({
    giornata_id: giornata.id,
    cliente_id: cliente.id,
    orario: orario,
    note: note
  }).select().single();
  if (risposta.error) {
    var testo = String(risposta.error.message || "");
    if (testo.indexOf("prenotazioni_una_per_cliente") >= 0) {
      mostraMessaggio(clientiNomeCompleto(cliente) + " ha già una prenotazione per questa giornata: usa “Sposta” per cambiare orario.", "errore");
      return false;
    }
    if (testo.indexOf("già occupato") >= 0) {
      mostraMessaggio("Questo orario si è appena riempito (forse dall'altro dispositivo). Scegline un altro.", "errore");
      return false;
    }
    controllaErrore(risposta, "La prenotazione non è stata salvata. Controlla la connessione e riprova.");
    return false;
  }
  mostraMessaggio("Prenotazione fatta: " + clientiNomeCompleto(cliente) + " alle " + orario + " ✓ Ora puoi mandare la conferma.", "ok");
  return true;
}

function giornateApriSposta(giornata, prenotazione, cliente, orari) {
  var corpo = apriFinestra("Sposta " + cliente.nome);
  var campo = creaCampo("Nuovo orario", "select", "");
  for (var i = 0; i < orari.length; i++) {
    var opzione = crea("option", "", orari[i]);
    opzione.value = orari[i];
    campo.input.appendChild(opzione);
  }
  campo.input.value = String(prenotazione.orario).substring(0, 5);
  corpo.appendChild(campo.contenitore);
  corpo.appendChild(crea("p", "campo-aiuto", "Se l'orario è pieno l'app te lo dice. Dopo lo spostamento rimanda la conferma con il nuovo orario."));
  var riga = crea("div", "riga-bottoni");
  var bottone = creaBottone("Sposta", "bottone-principale", async function () {
    bottone.disabled = true;
    var risposta = await db().from("prenotazioni").update({ orario: campo.input.value, confermata_il: null, promemoria_il: null }).eq("id", prenotazione.id).select().single();
    bottone.disabled = false;
    if (risposta.error && String(risposta.error.message || "").indexOf("già occupato") >= 0) {
      mostraMessaggio("Quell'orario è pieno: scegline un altro.", "errore");
      return;
    }
    if (controllaErrore(risposta, "Non sono riuscito a spostarlo. Riprova.")) {
      return;
    }
    chiudiFinestra();
    mostraMessaggio(cliente.nome + " ora è alle " + campo.input.value + ". Ricordati di rimandare la conferma.", "ok");
    disegnaGiornate();
  });
  riga.appendChild(bottone);
  riga.appendChild(creaBottone("Annulla", "bottone-secondario", chiudiFinestra));
  corpo.appendChild(riga);
}

async function giornateTogli(prenotazione) {
  var risposta = await db().from("prenotazioni").delete().eq("id", prenotazione.id);
  if (controllaErrore(risposta, "Non sono riuscito a togliere la prenotazione. Riprova.")) {
    return;
  }
  mostraMessaggio("Prenotazione tolta: il posto è di nuovo libero.", "ok");
  disegnaGiornate();
}

async function giornateSegnaPresenza(prenotazione, presente) {
  var risposta = await db().from("prenotazioni").update({ presente: presente }).eq("id", prenotazione.id).select().single();
  if (controllaErrore(risposta, "Non sono riuscito a segnarlo. Riprova.")) {
    return;
  }
  disegnaGiornate();
}


// ---------- Conferma e promemoria su WhatsApp ----------

function giornateComponi(testo, giornata, prenotazione, cliente) {
  var conOra = testo.split("{titolo}").join(giornata.titolo).split("{ora}").join(String(prenotazione.orario).substring(0, 5));
  return componiMessaggio(conOra, cliente, null, {
    data: giornata.data,
    conFraseSalva: deveAvereFraseSalva(cliente),
    conFraseStop: false
  });
}

function giornateApriMessaggio(giornata, prenotazione, cliente, cosa) {
  var titoloFinestra = "Conferma a " + cliente.nome;
  var testoBase = giornateTestoConferma;
  if (cosa === "promemoria") {
    titoloFinestra = "Promemoria a " + cliente.nome;
    testoBase = giornateTestoPromemoria;
  }
  if (giornata.annullata) {
    titoloFinestra = "Avvisa " + cliente.nome + " che è annullata";
    testoBase = "Buongiorno {nome}, purtroppo la giornata «{titolo}» di {data} alla {negozio} è annullata. Ci scusiamo: la avviseremo appena ci sarà una nuova data.";
  }
  var corpo = apriFinestra(titoloFinestra);
  if (normalizzaTelefono(cliente.telefono) === null) {
    corpo.appendChild(crea("div", "riquadro-errore", "Il numero di " + cliente.nome + " non va bene: correggilo nella scheda Clienti."));
    return;
  }
  var conFraseSalva = deveAvereFraseSalva(cliente);
  var campo = creaCampo("Testo che arriverà a " + cliente.nome + " (puoi ancora cambiarlo)", "textarea", giornateComponi(testoBase, giornata, prenotazione, cliente));
  campo.input.rows = 7;
  corpo.appendChild(campo.contenitore);
  var anteprima = crea("div", "anteprima-messaggio", campo.input.value);
  corpo.appendChild(anteprima);
  campo.input.addEventListener("input", function () {
    anteprima.textContent = campo.input.value;
  });

  var zona = crea("div", "riga-bottoni");
  var apri = creaBottone("Apri WhatsApp", "bottone-whatsapp", function () {
    var aperta = apriWhatsApp(cliente.telefono, campo.input.value);
    if (aperta === false) {
      return;
    }
    svuota(zona);
    zona.appendChild(creaBottone("✓ Fatto, l'ho mandato", "bottone-principale", async function () {
      var campi = { confermata_il: new Date().toISOString() };
      if (cosa === "promemoria") {
        campi = { promemoria_il: new Date().toISOString() };
      }
      if (!giornata.annullata) {
        var risposta = await db().from("prenotazioni").update(campi).eq("id", prenotazione.id).select().single();
        controllaErrore(risposta, "Il messaggio è partito, ma non sono riuscito a segnarlo.");
      }
      // la frase "salvi il numero" è andata: non la rimettiamo più
      if (conFraseSalva && campo.input.value.indexOf(String(STATO.impostazioni.frase_salva_numero || "").substring(0, 20)) >= 0) {
        await db().rpc("segna_cliente_invitato", { p_cliente_id: cliente.id });
      }
      chiudiFinestra();
      disegnaGiornate();
    }));
    zona.appendChild(creaBottone("Non è partito, riprova", "bottone-secondario", function () {
      apriWhatsApp(cliente.telefono, campo.input.value);
    }));
  });
  zona.appendChild(apri);
  corpo.appendChild(zona);
}
