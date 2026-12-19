// messaggi.js
// I messaggi che la proprietaria manda ai clienti:
// - i pezzi automatici {nome}, {negozio}, {orari}, {data}, {prodotto};
// - le frasi aggiunte da sole in fondo (salvare il numero, smettere);
// - la finestra "Avvisa …" per scegliere il messaggio e aprire WhatsApp;
// - la gestione di tipi e modelli dentro Impostazioni → Messaggi.
// Il testo dei messaggi va nella pagina sempre con textContent, mai come HTML.

// ---------- Valori fissi ----------

// Lunghezze massime (le stesse del database)
var messaggiTestoMassimo = 2000;
var messaggiNomeMassimo = 60;

// Il contenitore dove è disegnata la gestione dei messaggi:
// serve per ridisegnarla dopo ogni modifica
var messaggiContenitoreGestione = null;

// Il cliente e l'ordine "finti" usati nell'anteprima della gestione
var messaggiClienteEsempio = { nome: "Maria", invitato_a_salvare: false };
var messaggiOrdineEsempio = { prodotto: "Crema mani 75 ml", quantita: 1 };

// Il testo di partenza quando lei sceglie "Scrivo al momento"
var messaggiTestoLibero = "Buongiorno {nome}, ";


// ---------- Piccoli aiuti ----------

// Trasforma null e undefined in "" e i numeri in testo
function messaggiTesto(valore) {
  if (valore === null || valore === undefined) {
    return "";
  }
  return String(valore);
}

// Le impostazioni del negozio (o un oggetto vuoto se non sono ancora caricate)
function messaggiImpostazioni() {
  if (typeof STATO !== "undefined" && STATO && STATO.impostazioni) {
    return STATO.impostazioni;
  }
  return {};
}

// Un elenco di STATO ("tipi" o "modelli"), sempre come array
function messaggiElenco(nome) {
  if (typeof STATO !== "undefined" && STATO && Array.isArray(STATO[nome])) {
    return STATO[nome];
  }
  return [];
}

// Toglie gli spazi in fondo a ogni riga e le righe vuote in fondo al testo
function messaggiTogliSpaziInFondo(testo) {
  var righe = messaggiTesto(testo).split("\r\n").join("\n").split("\n");
  for (var i = 0; i < righe.length; i++) {
    righe[i] = righe[i].replace(/[ \t]+$/, "");
  }
  return righe.join("\n").replace(/\s+$/, "");
}

// Aggiunge una frase in fondo, separata da una riga vuota
function messaggiAggiungiInFondo(testo, frase) {
  if (testo === "") {
    return frase;
  }
  return testo + "\n\n" + frase;
}

// Sostituisce i pezzi {nome}, {negozio}… con i valori dati.
// Legge il testo una volta sola da sinistra a destra: così se il nome
// del cliente contiene per caso "{negozio}", non viene sostituito a sua volta.
// I pezzi che non sono in "valori" restano come sono.
function messaggiSostituisciPezzi(testo, valori) {
  var risultato = "";
  var posizione = 0;
  while (posizione < testo.length) {
    var apertura = testo.indexOf("{", posizione);
    if (apertura === -1) {
      risultato = risultato + testo.substring(posizione);
      break;
    }
    var chiusura = testo.indexOf("}", apertura + 1);
    if (chiusura === -1) {
      risultato = risultato + testo.substring(posizione);
      break;
    }
    var chiave = testo.substring(apertura + 1, chiusura);
    if (Object.prototype.hasOwnProperty.call(valori, chiave)) {
      risultato = risultato + testo.substring(posizione, apertura) + valori[chiave];
      posizione = chiusura + 1;
    } else {
      // non è un pezzo conosciuto: copio la graffa e vado avanti
      risultato = risultato + testo.substring(posizione, apertura + 1);
      posizione = apertura + 1;
    }
  }
  return risultato;
}

// Restituisce i pezzi tra graffe che l'app non sa riempire (per esempio {Nome})
function messaggiPezziSconosciuti(testo, ammessi) {
  var trovati = [];
  var posizione = 0;
  while (posizione < testo.length) {
    var apertura = testo.indexOf("{", posizione);
    if (apertura === -1) {
      break;
    }
    var chiusura = testo.indexOf("}", apertura + 1);
    if (chiusura === -1) {
      break;
    }
    var chiave = testo.substring(apertura + 1, chiusura);
    if (chiave.indexOf("{") !== -1) {
      // per esempio "{{nome}": riparto dalla graffa successiva
      posizione = apertura + 1;
      continue;
    }
    var pezzo = "{" + chiave + "}";
    if (ammessi.indexOf(chiave) === -1 && trovati.indexOf(pezzo) === -1 && chiave.indexOf("\n") === -1) {
      trovati.push(pezzo);
    }
    posizione = chiusura + 1;
  }
  return trovati;
}

// I pezzi che si possono usare in un tipo di messaggio
function messaggiPezziAmmessi(eOrdineArrivato) {
  var ammessi = ["nome", "negozio", "orari", "data"];
  if (eOrdineArrivato) {
    ammessi.push("prodotto");
  }
  return ammessi;
}

// Le prime lettere di un testo, su una riga sola
function messaggiInizioTesto(testo, quanti) {
  var unaRiga = messaggiTesto(testo).split("\n").join(" ");
  if (unaRiga.length > quanti) {
    return unaRiga.substring(0, quanti) + "…";
  }
  return unaRiga;
}

// Scrive un testo in un elemento rispettando gli a capo (senza HTML)
function messaggiScriviTesto(elemento, testo) {
  svuota(elemento);
  var righe = messaggiTesto(testo).split("\n");
  for (var i = 0; i < righe.length; i++) {
    if (i > 0) {
      elemento.appendChild(crea("br"));
    }
    elemento.appendChild(document.createTextNode(righe[i]));
  }
}

// Il fumetto dell'anteprima: immagine sopra, testo sotto
function messaggiCreaAnteprima() {
  var contenitore = crea("div", "anteprima-messaggio");
  var immagine = crea("img", "anteprima-immagine");
  immagine.alt = "Immagine da incollare nella chat";
  immagine.hidden = true;
  var testo = crea("div", "");
  contenitore.appendChild(immagine);
  contenitore.appendChild(testo);
  return { contenitore: contenitore, immagine: immagine, testo: testo };
}

// Spiega a parole chi riceve un tipo di messaggio
function messaggiDescriviDestinatari(destinatari) {
  if (destinatari === "singolo") {
    return "un cliente alla volta, dalla scheda Ordini, quando arriva il suo ordine.";
  }
  if (destinatari === "consenso_e_ordini") {
    return "i clienti che hanno detto sì agli avvisi, più chi ha un ordine da ritirare.";
  }
  if (destinatari === "scelta") {
    return "li scegli tu ogni volta, sempre tra chi ha detto sì agli avvisi.";
  }
  return "solo i clienti che hanno detto sì agli avvisi.";
}

// Confronta due nomi senza badare a maiuscole e accenti
function messaggiConfrontaNomi(a, b) {
  return messaggiTesto(a).localeCompare(messaggiTesto(b), "it", { sensitivity: "base" });
}

// Ordine dei modelli: prima il preferito, poi per nome
function messaggiConfrontaModelli(a, b) {
  if (a.preferito === true && b.preferito !== true) {
    return -1;
  }
  if (b.preferito === true && a.preferito !== true) {
    return 1;
  }
  return messaggiConfrontaNomi(a.nome, b.nome);
}

// Ordine dei tipi: prima quelli di base, poi per "ordine" e per nome
function messaggiConfrontaTipi(a, b) {
  if (a.di_base === true && b.di_base !== true) {
    return -1;
  }
  if (b.di_base === true && a.di_base !== true) {
    return 1;
  }
  var ordineA = Number(a.ordine);
  var ordineB = Number(b.ordine);
  if (isNaN(ordineA)) {
    ordineA = 100;
  }
  if (isNaN(ordineB)) {
    ordineB = 100;
  }
  if (ordineA !== ordineB) {
    return ordineA - ordineB;
  }
  return messaggiConfrontaNomi(a.nome, b.nome);
}

function messaggiTipiOrdinati() {
  var tipi = messaggiElenco("tipi");
  var copia = [];
  for (var i = 0; i < tipi.length; i++) {
    copia.push(tipi[i]);
  }
  copia.sort(messaggiConfrontaTipi);
  return copia;
}

// Mostra o nasconde il messaggio d'errore di un modulo
function messaggiMostraErrore(elemento, testo) {
  elemento.textContent = testo;
  elemento.hidden = (testo === "");
}


// ---------- Funzioni pubbliche di lettura ----------

// Restituisce il testo finale del messaggio per un cliente.
// opzioni = { data: "AAAA-MM-GG" o null, conFraseSalva: boolean, conFraseStop: boolean }
// "ordine" può essere null. Il risultato è testo semplice, non HTML.
function componiMessaggio(testo, cliente, ordine, opzioni) {
  if (!opzioni) {
    opzioni = {};
  }
  var impostazioni = messaggiImpostazioni();

  // I valori dei pezzi automatici
  var valori = {};
  valori.negozio = messaggiTesto(impostazioni.nome_negozio).trim();
  valori.orari = messaggiTesto(impostazioni.orari).trim();
  if (cliente) {
    valori.nome = messaggiTesto(cliente.nome).trim();
  }
  if (ordine) {
    valori.prodotto = messaggiTesto(ordine.prodotto).trim();
  }
  // {data}: per l'ordine arrivato è oggi, negli avvisi è la data scelta
  var dataISO = null;
  if (ordine) {
    dataISO = oggiTestoISO();
  } else if (opzioni.data) {
    dataISO = opzioni.data;
  }
  if (dataISO) {
    valori.data = formattaDataLunga(dataISO);
  }

  var risultato = messaggiTogliSpaziInFondo(messaggiSostituisciPezzi(messaggiTesto(testo), valori));

  // Le frasi automatiche in fondo (anche lì si possono usare i pezzi)
  if (opzioni.conFraseSalva) {
    var fraseSalva = messaggiTogliSpaziInFondo(messaggiSostituisciPezzi(messaggiTesto(impostazioni.frase_salva_numero), valori)).trim();
    if (fraseSalva !== "") {
      risultato = messaggiAggiungiInFondo(risultato, fraseSalva);
    }
  }
  if (opzioni.conFraseStop) {
    var fraseStop = messaggiTogliSpaziInFondo(messaggiSostituisciPezzi(messaggiTesto(impostazioni.frase_stop), valori)).trim();
    if (fraseStop !== "") {
      risultato = messaggiAggiungiInFondo(risultato, fraseStop);
    }
  }
  return risultato;
}

// True se al cliente va aggiunta la frase per salvare il numero:
// la frase è accesa, non è vuota e il cliente non l'ha ancora ricevuta
function deveAvereFraseSalva(cliente) {
  var impostazioni = messaggiImpostazioni();
  if (!cliente) {
    return false;
  }
  if (impostazioni.frase_salva_attiva !== true) {
    return false;
  }
  if (messaggiTesto(impostazioni.frase_salva_numero).trim() === "") {
    return false;
  }
  if (cliente.invitato_a_salvare === true) {
    return false;
  }
  return true;
}

// I modelli di un tipo: prima il preferito, poi per nome
function modelliDelTipo(tipoId) {
  var modelli = messaggiElenco("modelli");
  var risultato = [];
  for (var i = 0; i < modelli.length; i++) {
    if (modelli[i].tipo_id === tipoId) {
      risultato.push(modelli[i]);
    }
  }
  risultato.sort(messaggiConfrontaModelli);
  return risultato;
}

function tipoDaChiave(chiave) {
  var tipi = messaggiElenco("tipi");
  for (var i = 0; i < tipi.length; i++) {
    if (chiave && tipi[i].chiave === chiave) {
      return tipi[i];
    }
  }
  return null;
}

function tipoDaId(id) {
  var tipi = messaggiElenco("tipi");
  for (var i = 0; i < tipi.length; i++) {
    if (tipi[i].id === id) {
      return tipi[i];
    }
  }
  return null;
}


// ---------- Finestra "Avvisa …" ----------

// Apre la finestra per scegliere il messaggio e aprire la chat del cliente.
// Quando lei conferma di averlo mandato, chiama
// alMandato({ testo, modelloId, conFraseSalva }): chi chiama aggiorna lo stato.
function scegliMessaggio(chiaveTipo, cliente, ordine, alMandato) {
  if (!cliente) {
    mostraMessaggio("Manca il cliente da avvisare.", "errore");
    return;
  }
  var nomeCliente = messaggiTesto(cliente.nome).trim();
  var telefono = normalizzaTelefono(messaggiTesto(cliente.telefono));
  if (telefono === null) {
    mostraMessaggio("Il numero di " + nomeCliente + " non va bene (" + messaggiTesto(cliente.telefono) + "), quindi WhatsApp non si può aprire. Correggilo nella scheda Clienti e riprova.", "errore");
    return;
  }
  var tipo = tipoDaChiave(chiaveTipo);
  if (!tipo) {
    tipo = tipoDaId(chiaveTipo);
  }
  if (!tipo) {
    mostraMessaggio("Non trovo questo tipo di messaggio. Ricarica la pagina e riprova.", "errore");
    return;
  }

  var modelli = modelliDelTipo(tipo.id);
  var conFraseSalva = deveAvereFraseSalva(cliente);
  var opzioni = { data: oggiTestoISO(), conFraseSalva: conFraseSalva, conFraseStop: false };
  var scelto = { modello: null };

  var corpo = apriFinestra("Avvisa " + nomeCliente);

  // A chi scrivo e per cosa
  corpo.appendChild(crea("p", "campo-aiuto", "WhatsApp: " + telefonoLeggibile(telefono)));
  if (ordine && ordine.prodotto) {
    var testoOrdine = "Ordine: " + ordine.prodotto;
    if (Number(ordine.quantita) > 1) {
      testoOrdine = testoOrdine + " × " + ordine.quantita;
    }
    corpo.appendChild(crea("p", "campo-aiuto", testoOrdine));
  }

  var modulo = crea("div", "modulo");
  corpo.appendChild(modulo);

  // 1. Quale messaggio
  var campoModello = creaCampo("Quale messaggio?", "select", "");
  for (var i = 0; i < modelli.length; i++) {
    var testoOpzione = modelli[i].nome;
    if (modelli[i].preferito === true) {
      testoOpzione = testoOpzione + " ⭐";
    }
    if (modelli[i].immagine) {
      testoOpzione = testoOpzione + " 🖼";
    }
    var opzione = crea("option", "", testoOpzione);
    opzione.value = modelli[i].id;
    campoModello.input.appendChild(opzione);
  }
  var opzioneLibera = crea("option", "", "✏️ Scrivo al momento");
  opzioneLibera.value = "";
  campoModello.input.appendChild(opzioneLibera);
  if (modelli.length > 0) {
    campoModello.input.value = modelli[0].id;
  } else {
    campoModello.input.value = "";
  }
  modulo.appendChild(campoModello.contenitore);

  // 2. Il testo, che si può ancora cambiare
  var campoTesto = creaCampo("Testo che arriverà a " + nomeCliente + " (puoi ancora cambiarlo)", "textarea", "");
  campoTesto.input.rows = 8;
  modulo.appendChild(campoTesto.contenitore);

  var avvisoPrivacy = crea("div", "riquadro-attenzione", "Attenzione alla privacy: nel testo c'è il nome del prodotto. Si vede anche nella notifica sul telefono bloccato del cliente, e chi gli sta vicino può leggerlo. Per i farmaci è meglio scrivere solo «il suo ordine».");
  avvisoPrivacy.hidden = true;
  modulo.appendChild(avvisoPrivacy);

  var avvisoOrari = crea("div", "riquadro-attenzione", "Non hai ancora scritto gli orari del negozio: nel messaggio resterebbe uno spazio vuoto. Scrivili in Impostazioni → Il negozio, oppure togli gli orari dal testo.");
  avvisoOrari.hidden = true;
  modulo.appendChild(avvisoOrari);

  // 3. L'anteprima
  modulo.appendChild(crea("p", "campo-etichetta", "Anteprima"));
  var anteprima = messaggiCreaAnteprima();
  modulo.appendChild(anteprima.contenitore);

  // 4. Apri WhatsApp, poi "Fatto" o "Riprova"
  var bottoneApri = creaBottone("Apri WhatsApp", "bottone-whatsapp", apri);
  corpo.appendChild(bottoneApri);

  var dopo = crea("div", "riquadro-info");
  dopo.hidden = true;
  var istruzioni = crea("p", "", "");
  dopo.appendChild(istruzioni);
  var rigaDopo = crea("div", "riga-bottoni");
  var bottoneFatto = creaBottone("✓ Fatto, l'ho mandato", "bottone-principale", fatto);
  var bottoneRiprova = creaBottone("Non è partito, riprova", "bottone-secondario", apri);
  rigaDopo.appendChild(bottoneFatto);
  rigaDopo.appendChild(bottoneRiprova);
  dopo.appendChild(rigaDopo);
  corpo.appendChild(dopo);

  // Link per cambiare i messaggi salvati
  var rigaLink = crea("p", "campo-aiuto");
  var link = crea("a", "", "Gestisci i messaggi");
  link.href = "#";
  link.addEventListener("click", gestisci);
  rigaLink.appendChild(link);
  corpo.appendChild(rigaLink);

  campoModello.input.addEventListener("change", usaModello);
  campoTesto.input.addEventListener("input", aggiornaAnteprima);
  usaModello();

  // Mette nel testo il modello scelto, già con il nome del cliente
  function usaModello() {
    var id = campoModello.input.value;
    scelto.modello = null;
    for (var j = 0; j < modelli.length; j++) {
      if (modelli[j].id === id) {
        scelto.modello = modelli[j];
      }
    }
    var testoBase = messaggiTestoLibero;
    if (scelto.modello) {
      testoBase = scelto.modello.testo;
    }
    campoTesto.input.value = componiMessaggio(testoBase, cliente, ordine, opzioni);

    var percorso = null;
    if (scelto.modello && scelto.modello.immagine) {
      percorso = scelto.modello.immagine;
    }
    mostraImmagine(percorso, anteprima.immagine);
    if (percorso) {
      // la preparo subito, così al click la copia è immediata
      preparaImmagine(percorso);
    }

    avvisoOrari.hidden = true;
    if (testoBase.indexOf("{orari}") !== -1 && messaggiTesto(messaggiImpostazioni().orari).trim() === "") {
      avvisoOrari.hidden = false;
    }

    if (!scelto.modello) {
      // scrive lei: metto uno spazio e il cursore dopo il saluto
      var saluto = componiMessaggio(messaggiTestoLibero, cliente, ordine, { data: opzioni.data, conFraseSalva: false, conFraseStop: false });
      var valore = campoTesto.input.value;
      campoTesto.input.value = saluto + " " + valore.substring(saluto.length);
      campoTesto.input.focus();
      campoTesto.input.setSelectionRange(saluto.length + 1, saluto.length + 1);
    }
    aggiornaAnteprima();
  }

  function aggiornaAnteprima() {
    messaggiScriviTesto(anteprima.testo, campoTesto.input.value);
    // se nel testo c'è il nome del prodotto, avviso della privacy
    var mostraPrivacy = false;
    if (ordine && ordine.prodotto) {
      var prodotto = normalizzaTesto(ordine.prodotto);
      if (prodotto !== "" && normalizzaTesto(campoTesto.input.value).indexOf(prodotto) !== -1) {
        mostraPrivacy = true;
      }
    }
    avvisoPrivacy.hidden = !mostraPrivacy;
  }

  async function apri() {
    var testoFinale = messaggiTogliSpaziInFondo(campoTesto.input.value);
    if (testoFinale.trim() === "") {
      mostraMessaggio("Scrivi il messaggio prima di aprire WhatsApp.", "errore");
      campoTesto.input.focus();
      return;
    }
    var percorso = null;
    if (scelto.modello && scelto.modello.immagine) {
      percorso = scelto.modello.immagine;
    }
    // Attenzione: va chiamata subito, senza "await" prima, perché copiare
    // l'immagine e aprire WhatsApp funziona solo dentro il click.
    var promessa = copiaImmagineEApriChat(percorso, cliente.telefono, testoFinale);
    bottoneApri.hidden = true;
    dopo.hidden = false;
    if (percorso) {
      istruzioni.textContent = "Nella chat incolla l'immagine (sul PC Ctrl+V, sul telefono tieni premuto nella casella → Incolla), poi premi Invio. Torna qui e premi «Fatto».";
    } else {
      istruzioni.textContent = "Nella chat di WhatsApp premi Invio, poi torna qui e premi «Fatto».";
    }
    var esito = await promessa;
    if (!esito.aperta) {
      bottoneApri.hidden = false;
      dopo.hidden = true;
    }
  }

  async function fatto() {
    bottoneFatto.disabled = true;
    var testoFinale = messaggiTogliSpaziInFondo(campoTesto.input.value);
    // la frase per salvare il numero conta solo se è rimasta nel testo
    var fraseMessa = false;
    if (conFraseSalva) {
      var frase = componiMessaggio("", cliente, ordine, { data: opzioni.data, conFraseSalva: true, conFraseStop: false });
      if (frase !== "" && testoFinale.indexOf(frase) !== -1) {
        fraseMessa = true;
      }
    }
    var modelloId = null;
    if (scelto.modello) {
      modelloId = scelto.modello.id;
    }
    // chiudo prima, così chi chiama può ridisegnare la sua scheda
    chiudiFinestra();
    if (typeof alMandato === "function") {
      try {
        await alMandato({ testo: testoFinale, modelloId: modelloId, conFraseSalva: fraseMessa });
      } catch (errore) {
        console.error(errore);
        mostraMessaggio("Il messaggio è partito, ma non sono riuscito a segnarlo. Riprova dalla scheda Ordini.", "errore");
      }
    }
  }

  function gestisci(evento) {
    evento.preventDefault();
    chiudiFinestra();
    apriSezioneImpostazioni("messaggi");
  }
}


// ---------- Gestione di tipi e modelli (Impostazioni → Messaggi) ----------

function disegnaGestioneMessaggi(contenitore) {
  if (!contenitore) {
    return;
  }
  messaggiContenitoreGestione = contenitore;
  svuota(contenitore);
  contenitore.appendChild(crea("p", "campo-aiuto", "Qui decidi i testi che mandi ai clienti. Ogni tipo può avere più messaggi: quello con la ⭐ è già scelto quando avvisi qualcuno."));

  var tipi = messaggiTipiOrdinati();
  if (tipi.length === 0) {
    contenitore.appendChild(crea("p", "vuoto", "Non trovo i tipi di messaggio. Controlla la connessione e ricarica la pagina."));
  }
  var elenco = crea("div", "elenco");
  for (var i = 0; i < tipi.length; i++) {
    elenco.appendChild(messaggiCreaCartaTipo(tipi[i]));
  }
  contenitore.appendChild(elenco);

  var riga = crea("div", "riga-bottoni");
  riga.appendChild(creaBottone("+ Nuovo tipo di messaggio", "bottone-principale", messaggiNuovoTipo));
  contenitore.appendChild(riga);
}

// Ridisegna la gestione, se è ancora nella pagina
function messaggiRidisegna() {
  if (messaggiContenitoreGestione && document.body.contains(messaggiContenitoreGestione)) {
    disegnaGestioneMessaggi(messaggiContenitoreGestione);
  }
}

// La carta di un tipo, con i suoi modelli e i bottoni
function messaggiCreaCartaTipo(tipo) {
  var carta = crea("div", "carta messaggi-tipo");
  var titolo = crea("div", "carta-titolo", tipo.nome + " ");
  if (tipo.di_base === true) {
    titolo.appendChild(crea("span", "pillola", "di base"));
  } else {
    titolo.appendChild(crea("span", "pillola", "creato da te"));
  }
  carta.appendChild(titolo);
  carta.appendChild(crea("div", "carta-sotto", "Chi lo riceve: " + messaggiDescriviDestinatari(tipo.destinatari)));

  var modelli = modelliDelTipo(tipo.id);
  if (modelli.length === 0) {
    carta.appendChild(crea("p", "vuoto", "Ancora nessun messaggio di questo tipo."));
  }
  for (var i = 0; i < modelli.length; i++) {
    carta.appendChild(messaggiCreaRigaModello(tipo, modelli[i]));
  }

  var azioni = crea("div", "carta-azioni");
  azioni.appendChild(creaBottone("+ Nuovo messaggio", "bottone-secondario bottone-piccolo", function nuovoMessaggio() {
    messaggiApriEditor(tipo, null);
  }));
  if (tipo.di_base !== true) {
    azioni.appendChild(creaBottone("Rinomina", "bottone-secondario bottone-piccolo", function rinomina() {
      messaggiApriFinestraTipo(tipo, "nome");
    }));
    if (!tipo.di_base) {
      azioni.appendChild(creaBottone("Cambia chi lo riceve", "bottone-secondario bottone-piccolo", function cambiaDestinatari() {
        messaggiApriFinestraTipo(tipo, "destinatari");
      }));
    }
    var bottoneElimina = creaBottone("Elimina tipo", "bottone-pericolo bottone-piccolo", function eliminaTipo() {
      messaggiEliminaTipo(tipo, bottoneElimina);
    });
    azioni.appendChild(bottoneElimina);
  }
  carta.appendChild(azioni);
  return carta;
}

// Una riga per ogni modello: nome, ⭐, 🖼, inizio del testo, Modifica
function messaggiCreaRigaModello(tipo, modello) {
  var riga = crea("div", "messaggi-modello");
  var nome = modello.nome;
  if (modello.preferito === true) {
    nome = nome + " ⭐";
  }
  if (modello.immagine) {
    nome = nome + " 🖼";
  }
  riga.appendChild(crea("strong", "", nome));
  riga.appendChild(crea("div", "campo-aiuto", messaggiInizioTesto(modello.testo, 90)));
  riga.appendChild(creaBottone("Modifica", "bottone-secondario bottone-piccolo", function modifica() {
    messaggiApriEditor(tipo, modello);
  }));
  return riga;
}

function messaggiNuovoTipo() {
  messaggiApriFinestraTipo(null, "tutto");
}

// Finestra per un tipo: nuovo ("tutto"), "nome" (rinomina) o "destinatari"
function messaggiApriFinestraTipo(tipo, cosa) {
  var titolo = "Nuovo tipo di messaggio";
  if (tipo && cosa === "nome") {
    titolo = "Rinomina «" + tipo.nome + "»";
  } else if (tipo) {
    titolo = "Chi riceve «" + tipo.nome + "»";
  }
  var corpo = apriFinestra(titolo);
  var modulo = crea("div", "modulo");
  corpo.appendChild(modulo);

  var campoNome = null;
  var campoChi = null;
  var spiegazioneChi = null;

  if (cosa === "tutto" || cosa === "nome") {
    var nomeAttuale = "";
    if (tipo) {
      nomeAttuale = tipo.nome;
    }
    campoNome = creaCampo("Nome del tipo", "text", nomeAttuale, "Per esempio «Auguri di Natale» o «Giornata della prevenzione». Massimo 60 caratteri.");
    campoNome.input.maxLength = messaggiNomeMassimo;
    modulo.appendChild(campoNome.contenitore);
  }

  // Chi lo riceve si sceglie solo per i tipi creati da lei. Per la privacy le
  // pubblicità vanno solo a chi ha detto sì: la regola "più chi ha un ordine
  // da ritirare" resta solo al tipo di base "Chiusura" (è un avviso di servizio).
  if ((cosa === "tutto" || cosa === "destinatari") && !(tipo && tipo.di_base)) {
    campoChi = creaCampo("Chi lo riceve", "select", "");
    var scelte = [
      ["consenso", "Solo chi ha detto sì agli avvisi"],
      ["scelta", "Li scelgo io ogni volta (sempre tra chi ha detto sì)"]
    ];
    for (var i = 0; i < scelte.length; i++) {
      var opzione = crea("option", "", scelte[i][1]);
      opzione.value = scelte[i][0];
      campoChi.input.appendChild(opzione);
    }
    campoChi.input.value = "consenso";
    if (tipo) {
      campoChi.input.value = tipo.destinatari;
    }
    modulo.appendChild(campoChi.contenitore);
    spiegazioneChi = crea("p", "campo-aiuto", "");
    modulo.appendChild(spiegazioneChi);
    campoChi.input.addEventListener("change", aggiornaSpiegazione);
    aggiornaSpiegazione();
  }

  var errore = crea("p", "campo-errore", "");
  errore.hidden = true;
  modulo.appendChild(errore);

  var riga = crea("div", "riga-bottoni");
  var bottoneSalva = creaBottone("Salva", "bottone-principale", salva);
  riga.appendChild(bottoneSalva);
  riga.appendChild(creaBottone("Annulla", "bottone-secondario", chiudiFinestra));
  modulo.appendChild(riga);

  if (campoNome) {
    campoNome.input.focus();
  }

  function aggiornaSpiegazione() {
    spiegazioneChi.textContent = "Lo ricevono " + messaggiDescriviDestinatari(campoChi.input.value);
  }

  async function salva() {
    messaggiMostraErrore(errore, "");
    var campi = {};
    if (campoNome) {
      var nome = campoNome.input.value.trim();
      if (nome === "" || nome.length > messaggiNomeMassimo) {
        messaggiMostraErrore(errore, "Scrivi un nome lungo da 1 a 60 caratteri.");
        return;
      }
      // il nome deve essere diverso da quello degli altri tipi
      var tipi = messaggiElenco("tipi");
      for (var j = 0; j < tipi.length; j++) {
        var stessoTipo = tipo && tipi[j].id === tipo.id;
        if (!stessoTipo && normalizzaTesto(tipi[j].nome) === normalizzaTesto(nome)) {
          messaggiMostraErrore(errore, "Esiste già un tipo che si chiama «" + tipi[j].nome + "». Scegli un altro nome.");
          return;
        }
      }
      campi.nome = nome;
    }
    if (campoChi) {
      var chi = campoChi.input.value;
      if (chi !== "consenso" && chi !== "scelta") {
        messaggiMostraErrore(errore, "Scegli chi riceve questo tipo di messaggio.");
        return;
      }
      campi.destinatari = chi;
    }

    bottoneSalva.disabled = true;
    var risposta;
    if (tipo) {
      risposta = await db().from("tipi_messaggio").update(campi).eq("id", tipo.id).select().single();
    } else {
      risposta = await db().from("tipi_messaggio").insert(campi).select().single();
    }
    if (risposta.error && risposta.error.code === "23505") {
      console.error(risposta.error);
      messaggiMostraErrore(errore, "Esiste già un tipo con questo nome. Scegli un altro nome.");
      bottoneSalva.disabled = false;
      return;
    }
    if (controllaErrore(risposta, "Non sono riuscito a salvare il tipo di messaggio. Controlla la connessione e riprova.")) {
      bottoneSalva.disabled = false;
      return;
    }
    await caricaDatiComuni();
    messaggiRidisegna();
    chiudiFinestra();
    if (tipo) {
      mostraMessaggio("Salvato ✓", "ok");
      return;
    }
    // tipo nuovo: si passa subito a scrivere il suo primo messaggio
    var tipoNuovo = tipoDaId(risposta.data.id);
    if (!tipoNuovo) {
      tipoNuovo = risposta.data;
    }
    mostraMessaggio("Tipo creato ✓ Ora scrivi il suo primo messaggio.", "ok");
    messaggiApriEditor(tipoNuovo, null);
  }
}

// Elimina un tipo creato da lei, con i suoi messaggi (doppio tocco)
async function messaggiEliminaTipo(tipo, bottone) {
  var modelli = modelliDelTipo(tipo.id);
  var spiegazione = "Tocca ancora per eliminare il tipo «" + tipo.nome + "»";
  if (modelli.length === 1) {
    spiegazione = spiegazione + " e il suo messaggio";
  } else if (modelli.length > 1) {
    spiegazione = spiegazione + " e i suoi " + modelli.length + " messaggi";
  }
  spiegazione = spiegazione + ". Non si può tornare indietro.";
  if (!confermaConDoppioTocco(bottone, "Tocca ancora per eliminare", spiegazione)) {
    return;
  }
  bottone.disabled = true;

  // mi segno le immagini dei suoi messaggi prima di cancellarli
  var percorsi = [];
  for (var i = 0; i < modelli.length; i++) {
    if (modelli[i].immagine && percorsi.indexOf(modelli[i].immagine) === -1) {
      percorsi.push(modelli[i].immagine);
    }
  }

  // cancellando il tipo, il database cancella anche i suoi messaggi
  var risposta = await db().from("tipi_messaggio").delete().eq("id", tipo.id);
  if (controllaErrore(risposta, "Non sono riuscito a eliminare il tipo. Controlla la connessione e riprova.")) {
    bottone.disabled = false;
    return;
  }
  // poi tolgo le immagini che non servono più a nessuno
  for (var j = 0; j < percorsi.length; j++) {
    await messaggiEliminaImmagineSeNonUsata(percorsi[j]);
  }
  await caricaDatiComuni();
  messaggiRidisegna();
  mostraMessaggio("Tipo «" + tipo.nome + "» eliminato.", "ok");
}

// Cancella un'immagine solo se nessun modello e nessun avviso in corso la usa.
// Nel dubbio (errore di lettura) la lascia: occupa solo un po' di spazio.
async function messaggiEliminaImmagineSeNonUsata(percorso) {
  if (!percorso) {
    return;
  }
  var rispostaModelli = await db().from("modelli").select("id").eq("immagine", percorso).limit(1);
  if (rispostaModelli.error) {
    console.error("Controllo dell'immagine non riuscito:", rispostaModelli.error);
    return;
  }
  if (rispostaModelli.data && rispostaModelli.data.length > 0) {
    return;
  }
  var rispostaAvvisi = await db().from("avvisi").select("id").eq("immagine", percorso).eq("stato", "in_corso").limit(1);
  if (rispostaAvvisi.error) {
    console.error("Controllo dell'immagine non riuscito:", rispostaAvvisi.error);
    return;
  }
  if (rispostaAvvisi.data && rispostaAvvisi.data.length > 0) {
    return;
  }
  await eliminaImmagine(percorso);
}

// Un bottone che inserisce un pezzo automatico nel punto del cursore
function messaggiBottonePezzo(etichetta, pezzo, area, dopo) {
  return creaBottone(etichetta, "bottone-secondario bottone-piccolo", function inserisciPezzo() {
    messaggiInserisciPezzo(area, pezzo);
    dopo();
  });
}

function messaggiInserisciPezzo(area, pezzo) {
  var inizio = area.selectionStart;
  var fine = area.selectionEnd;
  if (typeof inizio !== "number" || typeof fine !== "number") {
    inizio = area.value.length;
    fine = inizio;
  }
  var nuovo = area.value.substring(0, inizio) + pezzo + area.value.substring(fine);
  if (nuovo.length > messaggiTestoMassimo) {
    mostraMessaggio("Il testo è già lungo 2000 caratteri: accorcialo prima di aggiungere altro.", "errore");
    return;
  }
  area.value = nuovo;
  area.focus();
  var cursore = inizio + pezzo.length;
  area.setSelectionRange(cursore, cursore);
}

// Finestra per scrivere o cambiare un modello (modello = null per uno nuovo)
function messaggiApriEditor(tipo, modello) {
  var nuovo = false;
  if (!modello) {
    nuovo = true;
  }
  var eOrdineArrivato = (tipo.chiave === "ordine_arrivato");
  var impostazioni = messaggiImpostazioni();
  var fraseSalvaAttiva = (impostazioni.frase_salva_attiva === true && messaggiTesto(impostazioni.frase_salva_numero).trim() !== "");

  var titolo = "Modifica messaggio";
  if (nuovo) {
    titolo = "Nuovo messaggio: " + tipo.nome;
  }
  var corpo = apriFinestra(titolo);

  // L'immagine: quella salvata e quella caricata in questa finestra
  var immagineIniziale = null;
  if (modello && modello.immagine) {
    immagineIniziale = modello.immagine;
  }
  var stato = { immagine: immagineIniziale, caricataQui: null, salvato: false, chiusa: false };

  // Se lei chiude senza salvare, l'immagine caricata qui non serve più
  STATO.allaChiusuraFinestra = function allaChiusuraEditor() {
    stato.chiusa = true;
    if (!stato.salvato && stato.caricataQui) {
      eliminaImmagine(stato.caricataQui);
      stato.caricataQui = null;
    }
  };

  var modulo = crea("div", "modulo");
  corpo.appendChild(modulo);
  modulo.appendChild(crea("p", "campo-aiuto", "Tipo: " + tipo.nome + ". Lo ricevono " + messaggiDescriviDestinatari(tipo.destinatari)));

  // Nome
  var nomeIniziale = "";
  if (modello) {
    nomeIniziale = modello.nome;
  }
  var campoNome = creaCampo("Nome del messaggio (lo vedi solo tu)", "text", nomeIniziale, "Per esempio «Avviso breve». Massimo 60 caratteri.");
  campoNome.input.maxLength = messaggiNomeMassimo;
  modulo.appendChild(campoNome.contenitore);

  // Testo
  var testoIniziale = messaggiTestoLibero;
  if (modello) {
    testoIniziale = modello.testo;
  }
  var campoTesto = creaCampo("Testo", "textarea", testoIniziale, "I pezzi tra graffe, come {nome}, li riempie l'app per ogni cliente.");
  var area = campoTesto.input;
  area.maxLength = messaggiTestoMassimo;
  area.rows = 7;
  modulo.appendChild(campoTesto.contenitore);
  var contatore = crea("p", "campo-aiuto", "");
  modulo.appendChild(contatore);

  // Bottoni dei pezzi automatici
  var pezzi = crea("div", "riga-bottoni");
  pezzi.appendChild(messaggiBottonePezzo("+ nome del cliente", "{nome}", area, aggiorna));
  pezzi.appendChild(messaggiBottonePezzo("+ nome del negozio", "{negozio}", area, aggiorna));
  pezzi.appendChild(messaggiBottonePezzo("+ data", "{data}", area, aggiorna));
  pezzi.appendChild(messaggiBottonePezzo("+ orari", "{orari}", area, aggiorna));
  if (eOrdineArrivato) {
    pezzi.appendChild(messaggiBottonePezzo("+ prodotto", "{prodotto}", area, aggiorna));
  }
  modulo.appendChild(pezzi);

  var avvisoPrivacy = crea("div", "riquadro-attenzione", "Attenzione alla privacy: con {prodotto} il nome del farmaco si vede anche nella notifica, sul telefono bloccato del cliente, e chi gli sta vicino può leggerlo. Per i farmaci è meglio scrivere solo «il suo ordine».");
  avvisoPrivacy.hidden = true;
  modulo.appendChild(avvisoPrivacy);
  var avvisoPezzi = crea("div", "riquadro-attenzione", "");
  avvisoPezzi.hidden = true;
  modulo.appendChild(avvisoPezzi);

  // Immagine
  var bloccoImmagine = crea("div", "campo");
  bloccoImmagine.appendChild(crea("span", "campo-etichetta", "Immagine (facoltativa)"));
  bloccoImmagine.appendChild(crea("p", "campo-aiuto", "Per esempio il volantino o la foto delle offerte. Quando avvisi, l'app la copia e tu la incolli nella chat."));
  var rigaImmagine = crea("div", "riga-bottoni");
  var bottoneImmagine = creaBottone("🖼 Aggiungi immagine", "bottone-secondario bottone-piccolo", scegliImmagine);
  var bottoneTogli = creaBottone("Togli immagine", "bottone-secondario bottone-piccolo", togliImmagine);
  rigaImmagine.appendChild(bottoneImmagine);
  rigaImmagine.appendChild(bottoneTogli);
  bloccoImmagine.appendChild(rigaImmagine);
  modulo.appendChild(bloccoImmagine);

  // Preferito
  var casella = crea("label", "casella");
  var spunta = crea("input");
  spunta.type = "checkbox";
  if (modello) {
    spunta.checked = (modello.preferito === true);
  } else {
    spunta.checked = (modelliDelTipo(tipo.id).length === 0);
  }
  casella.appendChild(spunta);
  casella.appendChild(document.createTextNode(" Preferito per questo tipo: è già scelto quando avvisi"));
  modulo.appendChild(casella);

  // Anteprima dal vivo
  modulo.appendChild(crea("p", "campo-etichetta", "Anteprima: così la riceve un cliente di nome Maria"));
  var anteprima = messaggiCreaAnteprima();
  modulo.appendChild(anteprima.contenitore);
  var notaFrasi = crea("p", "campo-aiuto", "");
  modulo.appendChild(notaFrasi);

  var errore = crea("p", "campo-errore", "");
  errore.hidden = true;
  modulo.appendChild(errore);

  // Salva, Annulla, Elimina
  var riga = crea("div", "riga-bottoni");
  var bottoneSalva = creaBottone("Salva", "bottone-principale", salva);
  riga.appendChild(bottoneSalva);
  riga.appendChild(creaBottone("Annulla", "bottone-secondario", chiudiFinestra));
  var bottoneElimina = null;
  if (!nuovo) {
    bottoneElimina = creaBottone("Elimina", "bottone-pericolo", elimina);
    riga.appendChild(bottoneElimina);
  }
  modulo.appendChild(riga);

  area.addEventListener("input", aggiorna);
  aggiornaImmagine();
  aggiorna();

  function aggiorna() {
    var testo = area.value;
    contatore.textContent = testo.length + " / " + messaggiTestoMassimo + " caratteri";

    var ordineEsempio = null;
    if (eOrdineArrivato) {
      ordineEsempio = messaggiOrdineEsempio;
    }
    var opzioni = { data: oggiTestoISO(), conFraseSalva: fraseSalvaAttiva, conFraseStop: !eOrdineArrivato };
    messaggiScriviTesto(anteprima.testo, componiMessaggio(testo, messaggiClienteEsempio, ordineEsempio, opzioni));

    avvisoPrivacy.hidden = !(eOrdineArrivato && testo.indexOf("{prodotto}") !== -1);

    var sconosciuti = messaggiPezziSconosciuti(testo, messaggiPezziAmmessi(eOrdineArrivato));
    if (sconosciuti.length > 0) {
      var spiegazione = "Questi pezzi non li conosco e arriverebbero scritti così: " + sconosciuti.join(", ") + ". Usa i bottoni qui sopra per inserirli giusti.";
      if (!eOrdineArrivato && sconosciuti.indexOf("{prodotto}") !== -1) {
        spiegazione = spiegazione + " {prodotto} funziona solo nei messaggi «Ordine arrivato».";
      }
      avvisoPezzi.textContent = spiegazione;
      avvisoPezzi.hidden = false;
    } else {
      avvisoPezzi.hidden = true;
    }

    // Spiego le frasi che l'app aggiunge da sola
    var nota = "";
    if (fraseSalvaAttiva) {
      nota = "La frase per salvare il numero si aggiunge solo al primo avviso a ogni cliente.";
    } else {
      nota = "La frase per salvare il numero è spenta (Impostazioni → Frasi automatiche).";
    }
    if (!eOrdineArrivato) {
      nota = nota + " La frase per smettere si aggiunge sempre in fondo agli avvisi.";
      if (testo.indexOf("{data}") !== -1) {
        nota = nota + " Qui {data} è la data di oggi: quando mandi l'avviso scegli tu la data.";
      }
    }
    notaFrasi.textContent = nota;
  }

  function aggiornaImmagine() {
    if (stato.immagine) {
      bottoneImmagine.textContent = "🖼 Cambia immagine";
      bottoneTogli.hidden = false;
    } else {
      bottoneImmagine.textContent = "🖼 Aggiungi immagine";
      bottoneTogli.hidden = true;
    }
    mostraImmagine(stato.immagine, anteprima.immagine);
  }

  function scegliImmagine() {
    scegliECaricaImmagine("modelli", function immagineCaricata(percorso) {
      if (stato.chiusa) {
        // la finestra è stata chiusa mentre caricava: l'immagine non serve
        eliminaImmagine(percorso);
        return;
      }
      if (stato.caricataQui && stato.caricataQui !== percorso) {
        // una caricata prima in questa finestra e mai salvata
        eliminaImmagine(stato.caricataQui);
      }
      stato.caricataQui = percorso;
      stato.immagine = percorso;
      aggiornaImmagine();
    });
  }

  function togliImmagine() {
    if (stato.caricataQui && stato.caricataQui === stato.immagine) {
      eliminaImmagine(stato.caricataQui);
      stato.caricataQui = null;
    }
    stato.immagine = null;
    aggiornaImmagine();
  }

  async function salva() {
    messaggiMostraErrore(errore, "");
    var nome = campoNome.input.value.trim();
    var testo = area.value;
    if (nome === "" || nome.length > messaggiNomeMassimo) {
      messaggiMostraErrore(errore, "Scrivi un nome per il messaggio, da 1 a 60 caratteri.");
      return;
    }
    if (testo.trim() === "") {
      messaggiMostraErrore(errore, "Scrivi il testo del messaggio.");
      return;
    }
    if (testo.length > messaggiTestoMassimo) {
      messaggiMostraErrore(errore, "Il testo è troppo lungo: al massimo 2000 caratteri.");
      return;
    }
    var campi = { nome: nome, testo: testo, immagine: stato.immagine, preferito: spunta.checked };

    bottoneSalva.disabled = true;
    var risposta;
    if (nuovo) {
      campi.tipo_id = tipo.id;
      risposta = await db().from("modelli").insert(campi).select().single();
    } else {
      risposta = await db().from("modelli").update(campi).eq("id", modello.id).select().single();
    }
    if (controllaErrore(risposta, "Non sono riuscito a salvare il messaggio. Controlla la connessione e riprova.")) {
      bottoneSalva.disabled = false;
      return;
    }
    stato.salvato = true;
    chiudiFinestra();
    // l'immagine di prima, se è cambiata, si cancella solo se non serve ad altri
    if (immagineIniziale && immagineIniziale !== stato.immagine) {
      await messaggiEliminaImmagineSeNonUsata(immagineIniziale);
    }
    await caricaDatiComuni();
    messaggiRidisegna();
    mostraMessaggio("Messaggio salvato ✓", "ok");
  }

  async function elimina() {
    if (!confermaConDoppioTocco(bottoneElimina, "Tocca ancora per eliminare", "Tocca ancora per eliminare il messaggio «" + modello.nome + "». Non si può tornare indietro.")) {
      return;
    }
    bottoneElimina.disabled = true;
    var risposta = await db().from("modelli").delete().eq("id", modello.id);
    if (controllaErrore(risposta, "Non sono riuscito a eliminare il messaggio. Controlla la connessione e riprova.")) {
      bottoneElimina.disabled = false;
      return;
    }
    // chiudendo, si cancella anche un'immagine caricata qui e mai salvata
    chiudiFinestra();
    if (immagineIniziale) {
      await messaggiEliminaImmagineSeNonUsata(immagineIniziale);
    }
    await caricaDatiComuni();
    messaggiRidisegna();
    mostraMessaggio("Messaggio eliminato.", "ok");
  }
}
