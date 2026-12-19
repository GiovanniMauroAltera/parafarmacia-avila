// impostazioni.js
// La scheda Impostazioni: negozio, WhatsApp sul PC, messaggi, frasi automatiche,
// conservazione dei dati, limite al giorno, copia di sicurezza, sicurezza,
// materiale per il bancone e informazioni.

var impostazioniVersioneApp = "1.0";

// I campi scritti ma non ancora salvati: se la scheda si ridisegna
// (per esempio ogni 60 secondi) restano come lei li ha lasciati
var impostazioniBozza = {};

// Il contenuto di prodotti/info.json, letto una volta sola
var impostazioniInfoProdotti = null;
var impostazioniInfoLetta = false;


// ---------- Aiuti ----------

// Trasforma null e undefined in "" e i numeri in testo
function impostazioniTesto(valore) {
  if (valore === null || valore === undefined) {
    return "";
  }
  return String(valore);
}

function impostazioniNuovaSezione(nome, titolo) {
  var sezione = crea("section", "sezione");
  sezione.id = "impostazioni-sezione-" + nome;
  sezione.appendChild(crea("h3", "sezione-titolo", titolo));
  return sezione;
}

// Il valore di un campo: quello non ancora salvato, se c'è, altrimenti quello salvato
function impostazioniValore(nomeCampo) {
  if (Object.prototype.hasOwnProperty.call(impostazioniBozza, nomeCampo)) {
    return impostazioniBozza[nomeCampo];
  }
  var valore = STATO.impostazioni[nomeCampo];
  if (valore === null || valore === undefined) {
    return "";
  }
  return valore;
}

// Ricorda quello che lei scrive in un campo, finché non salva
function impostazioniSegui(input, nomeCampo) {
  function ricorda() {
    if (input.type === "checkbox") {
      impostazioniBozza[nomeCampo] = input.checked;
    } else {
      impostazioniBozza[nomeCampo] = input.value;
    }
  }
  input.addEventListener("input", ricorda);
  input.addEventListener("change", ricorda);
}

function impostazioniMostraErrore(elemento, testo) {
  elemento.textContent = testo;
  elemento.hidden = (testo === "");
}

function impostazioniNuovoErrore() {
  var errore = crea("p", "campo-errore", "");
  errore.hidden = true;
  return errore;
}

// Una casella da spuntare: <label class="casella"><input type="checkbox"> testo</label>
function impostazioniCreaCasella(testo, spuntata) {
  var etichetta = crea("label", "casella");
  var input = crea("input");
  input.type = "checkbox";
  input.checked = (spuntata === true);
  etichetta.appendChild(input);
  etichetta.appendChild(document.createTextNode(" " + testo));
  return { contenitore: etichetta, input: input };
}

// Un link che si apre in una nuova scheda, senza dare accesso a questa pagina
function impostazioniCreaLink(testo, indirizzo, classe) {
  var link = crea("a", classe, testo);
  link.href = indirizzo;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

// Salva alcuni campi nella riga delle impostazioni (id = 1)
async function impostazioniSalva(campi, bottone) {
  if (bottone) {
    bottone.disabled = true;
  }
  var risposta = await db().from("impostazioni").update(campi).eq("id", 1).select().single();
  if (bottone) {
    bottone.disabled = false;
  }
  if (controllaErrore(risposta, "Non sono riuscito a salvare. Controlla la connessione e riprova.")) {
    return false;
  }
  for (var nomeCampo in campi) {
    delete impostazioniBozza[nomeCampo];
  }
  await caricaDatiComuni();
  mostraMessaggio("Salvato ✓", "ok");
  impostazioniRidisegnaRestandoQui();
  return true;
}

// Ridisegna la scheda senza far saltare la pagina in cima
function impostazioniRidisegnaRestandoQui() {
  if (STATO.schedaAttuale !== "impostazioni") {
    return;
  }
  var posizione = window.scrollY;
  disegnaImpostazioni();
  window.scrollTo(0, posizione);
}

async function impostazioniRiprova() {
  await caricaDatiComuni();
  disegnaImpostazioni();
}


// ---------- La scheda ----------

function disegnaImpostazioni() {
  var scheda = document.getElementById("scheda-impostazioni");
  if (!scheda) {
    return;
  }
  svuota(scheda);
  var barra = crea("div", "barra-strumenti");
  barra.appendChild(crea("h2", "titolo-scheda", "Impostazioni"));
  scheda.appendChild(barra);

  if (!STATO.impostazioni) {
    scheda.appendChild(crea("div", "riquadro-errore", "Non riesco a leggere le impostazioni. Controlla la connessione e riprova."));
    scheda.appendChild(creaBottone("Riprova", "bottone-principale", impostazioniRiprova));
    return;
  }

  scheda.appendChild(impostazioniSezioneNegozio());
  scheda.appendChild(impostazioniSezioneWhatsApp());
  scheda.appendChild(impostazioniSezioneMessaggi());
  scheda.appendChild(impostazioniSezioneFrasi());
  scheda.appendChild(impostazioniSezioneConservazione());
  scheda.appendChild(impostazioniSezioneLimite());
  scheda.appendChild(impostazioniSezioneCopia());
  scheda.appendChild(impostazioniSezioneSicurezza());
  scheda.appendChild(impostazioniSezioneBancone());
  scheda.appendChild(impostazioniSezioneInformazioni());
}

// Mostra la scheda Impostazioni e scorre fino a una sezione
// (nomi: negozio, whatsapp, messaggi, frasi, conservazione, limite,
// copia, sicurezza, bancone, informazioni)
function apriSezioneImpostazioni(nomeSezione) {
  mostraScheda("impostazioni");
  var sezione = document.getElementById("impostazioni-sezione-" + nomeSezione);
  if (sezione) {
    sezione.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}


// ---------- Sezioni ----------

function impostazioniSezioneNegozio() {
  var sezione = impostazioniNuovaSezione("negozio", "🏪 Il negozio");
  var modulo = crea("div", "modulo");

  var campoNome = creaCampo("Nome del negozio", "text", impostazioniValore("nome_negozio"), "Compare nei messaggi al posto di {negozio}. Per esempio «Parafarmacia Rossi».");
  campoNome.input.maxLength = 80;
  impostazioniSegui(campoNome.input, "nome_negozio");
  modulo.appendChild(campoNome.contenitore);

  // il numero salvato è solo cifre: lo mostro in modo leggibile
  var numero = impostazioniValore("numero_whatsapp");
  if (!Object.prototype.hasOwnProperty.call(impostazioniBozza, "numero_whatsapp") && numero !== "") {
    numero = telefonoLeggibile(numero);
  }
  var campoNumero = creaCampo("Numero WhatsApp del negozio", "tel", numero, "Il numero con cui mandi i messaggi, con il prefisso (per esempio +39 333 123 4567). Serve per il cartello con il QR e per l'informativa.");
  campoNumero.input.maxLength = 25;
  impostazioniSegui(campoNumero.input, "numero_whatsapp");
  modulo.appendChild(campoNumero.contenitore);

  var campoOrari = creaCampo("Orari di apertura", "text", impostazioniValore("orari"), "Compaiono nei messaggi al posto di {orari}. Per esempio «lun–sab 9–13 e 16–20».");
  campoOrari.input.maxLength = 200;
  impostazioniSegui(campoOrari.input, "orari");
  modulo.appendChild(campoOrari.contenitore);

  var errore = impostazioniNuovoErrore();
  modulo.appendChild(errore);
  var riga = crea("div", "riga-bottoni");
  var bottone = creaBottone("Salva", "bottone-principale", salva);
  riga.appendChild(bottone);
  modulo.appendChild(riga);
  sezione.appendChild(modulo);
  return sezione;

  async function salva() {
    impostazioniMostraErrore(errore, "");
    var nome = campoNome.input.value.trim();
    if (nome === "" || nome.length > 80) {
      impostazioniMostraErrore(errore, "Scrivi il nome del negozio (da 1 a 80 caratteri).");
      return;
    }
    var numeroScritto = campoNumero.input.value.trim();
    var cifre = "";
    if (numeroScritto !== "") {
      cifre = normalizzaTelefono(numeroScritto);
      if (cifre === null) {
        impostazioniMostraErrore(errore, "Il numero WhatsApp non sembra giusto. Scrivilo con il prefisso, per esempio +39 333 123 4567, oppure lascialo vuoto.");
        return;
      }
    }
    var orari = campoOrari.input.value.trim();
    if (orari.length > 200) {
      impostazioniMostraErrore(errore, "Gli orari sono troppo lunghi: al massimo 200 caratteri.");
      return;
    }
    await impostazioniSalva({ nome_negozio: nome, numero_whatsapp: cifre, orari: orari }, bottone);
  }
}

function impostazioniSezioneWhatsApp() {
  var sezione = impostazioniNuovaSezione("whatsapp", "💻 WhatsApp sul PC");
  sezione.appendChild(crea("p", "campo-aiuto", "Come si apre WhatsApp quando avvisi un cliente dal computer. Sul telefono si apre sempre l'app WhatsApp."));

  var scelte = [
    ["web", "WhatsApp Web (nel browser)", "Si apre in una scheda del browser, sempre la stessa. Non serve installare niente: la prima volta inquadri il QR con il telefono."],
    ["desktop", "App WhatsApp per il PC", "Si apre l'app WhatsApp installata sul computer. Scegli questa se la usi già."]
  ];
  var attuale = STATO.impostazioni.whatsapp_pc;
  if (attuale !== "desktop") {
    attuale = "web";
  }
  for (var i = 0; i < scelte.length; i++) {
    var etichetta = crea("label", "casella");
    var radio = crea("input");
    radio.type = "radio";
    radio.name = "impostazioni-whatsapp-pc";
    radio.value = scelte[i][0];
    radio.checked = (scelte[i][0] === attuale);
    radio.addEventListener("change", impostazioniCambiaWhatsApp);
    etichetta.appendChild(radio);
    etichetta.appendChild(document.createTextNode(" " + scelte[i][1]));
    sezione.appendChild(etichetta);
    sezione.appendChild(crea("p", "campo-aiuto", scelte[i][2]));
  }
  return sezione;
}

async function impostazioniCambiaWhatsApp(evento) {
  var valore = evento.target.value;
  if (valore !== "web" && valore !== "desktop") {
    return;
  }
  await impostazioniSalva({ whatsapp_pc: valore }, null);
}

function impostazioniSezioneMessaggi() {
  var sezione = impostazioniNuovaSezione("messaggi", "💬 I tuoi messaggi");
  var contenitore = crea("div", "");
  sezione.appendChild(contenitore);
  disegnaGestioneMessaggi(contenitore);
  return sezione;
}

function impostazioniSezioneFrasi() {
  var sezione = impostazioniNuovaSezione("frasi", "✍️ Frasi automatiche");
  var modulo = crea("div", "modulo");
  modulo.appendChild(crea("p", "campo-aiuto", "L'app le aggiunge da sola in fondo ai messaggi, separate da una riga vuota. Anche qui puoi usare {nome} e {negozio}."));

  // Frase per salvare il numero
  var casella = impostazioniCreaCasella("Aggiungi la frase per salvare il numero", impostazioniValore("frase_salva_attiva"));
  impostazioniSegui(casella.input, "frase_salva_attiva");
  modulo.appendChild(casella.contenitore);
  var campoSalva = creaCampo("Frase per salvare il numero", "textarea", impostazioniValore("frase_salva_numero"), "Si aggiunge solo al primo messaggio che mandi a ogni cliente, sia per l'ordine arrivato sia per gli avvisi. Così il cliente ti mette in rubrica e i tuoi messaggi non sembrano di uno sconosciuto.");
  campoSalva.input.maxLength = 300;
  campoSalva.input.rows = 2;
  impostazioniSegui(campoSalva.input, "frase_salva_numero");
  modulo.appendChild(campoSalva.contenitore);

  // Frase per smettere
  var campoStop = creaCampo("Frase per smettere di ricevere gli avvisi", "textarea", impostazioniValore("frase_stop"), "Si aggiunge in fondo a ogni avviso della scheda Avvisi (non all'ordine arrivato).");
  campoStop.input.maxLength = 300;
  campoStop.input.rows = 2;
  impostazioniSegui(campoStop.input, "frase_stop");
  modulo.appendChild(campoStop.contenitore);
  modulo.appendChild(crea("div", "riquadro-info", "Tienila sempre: per la legge sulla privacy chi riceve offerte e avvisi deve poter dire di no in modo semplice. Quando qualcuno risponde STOP, apri il cliente e togli «vuole ricevere avvisi»."));

  var errore = impostazioniNuovoErrore();
  modulo.appendChild(errore);
  var riga = crea("div", "riga-bottoni");
  var bottone = creaBottone("Salva", "bottone-principale", salva);
  riga.appendChild(bottone);
  modulo.appendChild(riga);
  sezione.appendChild(modulo);
  return sezione;

  async function salva() {
    impostazioniMostraErrore(errore, "");
    var attiva = casella.input.checked;
    var fraseSalva = campoSalva.input.value.trim();
    var fraseStop = campoStop.input.value.trim();
    if (fraseSalva.length > 300 || fraseStop.length > 300) {
      impostazioniMostraErrore(errore, "Ogni frase può essere lunga al massimo 300 caratteri.");
      return;
    }
    if (attiva && fraseSalva === "") {
      impostazioniMostraErrore(errore, "Scrivi la frase per salvare il numero, oppure togli la spunta.");
      return;
    }
    if (fraseStop === "") {
      impostazioniMostraErrore(errore, "La frase per smettere serve per la privacy: scrivine una, anche breve.");
      return;
    }
    await impostazioniSalva({ frase_salva_attiva: attiva, frase_salva_numero: fraseSalva, frase_stop: fraseStop }, bottone);
  }
}

// Un campo numerico con un minimo e un massimo, salvato con il suo bottone
function impostazioniSezioneNumero(nomeSezione, titolo, spiegazione, etichetta, nomeCampo, minimo, massimo, aiuto) {
  var sezione = impostazioniNuovaSezione(nomeSezione, titolo);
  var modulo = crea("div", "modulo");
  modulo.appendChild(crea("p", "", spiegazione));
  var campo = creaCampo(etichetta, "number", String(impostazioniValore(nomeCampo)), aiuto);
  campo.input.min = String(minimo);
  campo.input.max = String(massimo);
  campo.input.step = "1";
  impostazioniSegui(campo.input, nomeCampo);
  modulo.appendChild(campo.contenitore);
  var errore = impostazioniNuovoErrore();
  modulo.appendChild(errore);
  var riga = crea("div", "riga-bottoni");
  var bottone = creaBottone("Salva", "bottone-principale", salva);
  riga.appendChild(bottone);
  modulo.appendChild(riga);
  sezione.appendChild(modulo);
  return sezione;

  async function salva() {
    impostazioniMostraErrore(errore, "");
    var testo = campo.input.value.trim();
    var numero = Number(testo);
    if (testo === "" || isNaN(numero) || Math.floor(numero) !== numero || numero < minimo || numero > massimo) {
      impostazioniMostraErrore(errore, "Scrivi un numero intero tra " + minimo + " e " + massimo + ".");
      return;
    }
    var campi = {};
    campi[nomeCampo] = numero;
    await impostazioniSalva(campi, bottone);
  }
}

function impostazioniSezioneConservazione() {
  var sezione = impostazioniSezioneNumero(
    "conservazione",
    "🗂️ Conservazione dei dati",
    "La legge sulla privacy (GDPR) chiede di tenere i dati dei clienti solo finché servono, e qui ci sono anche dati sulla salute (cosa ordinano). Per questo un cliente che non ordina da questo numero di mesi viene cancellato da solo, con tutti i suoi ordini. Gli avvisi finiti si cancellano dopo 12 mesi.",
    "Mesi senza ordini prima della cancellazione",
    "mesi_conservazione",
    6,
    120,
    "Da 6 a 120 mesi. Di partenza sono 24 mesi, cioè 2 anni."
  );
  sezione.appendChild(crea("div", "riquadro-info", "Se un cliente ti chiede di cancellare i suoi dati, puoi farlo subito dalla sua scheda in Clienti."));
  return sezione;
}

function impostazioniSezioneLimite() {
  return impostazioniSezioneNumero(
    "limite",
    "📮 Messaggi al giorno",
    "Dopo questo numero di messaggi in un giorno, l'app ti consiglia di continuare il giorno dopo. WhatsApp può bloccare un numero che manda troppi messaggi tutti insieme.",
    "Limite di messaggi al giorno",
    "limite_giornaliero",
    5,
    500,
    "Da 5 a 500. Il valore di partenza, 40, è prudente."
  );
}

function impostazioniSezioneCopia() {
  var sezione = impostazioniNuovaSezione("copia", "💾 Copia di sicurezza");
  sezione.appendChild(crea("p", "", "Il database gratuito non fa copie da solo. Una volta al mese scarica una copia di tutto (clienti, ordini, messaggi e impostazioni) e tienila al sicuro, per esempio su una chiavetta. Le immagini non sono nella copia."));

  var ultima = STATO.impostazioni.ultima_copia;
  if (!ultima) {
    sezione.appendChild(crea("div", "riquadro-attenzione", "Non hai ancora mai scaricato una copia di sicurezza. Fallo adesso: ci vuole un attimo."));
  } else {
    var giorni = (Date.now() - new Date(ultima).getTime()) / 86400000;
    if (giorni > 30) {
      sezione.appendChild(crea("div", "riquadro-attenzione", "L'ultima copia è del " + formattaData(ultima) + ": sono passati più di 30 giorni. Scaricane una nuova."));
    } else {
      sezione.appendChild(crea("p", "campo-aiuto", "Ultima copia: " + formattaDataOra(ultima) + "."));
    }
  }
  sezione.appendChild(crea("div", "riquadro-info", "Il file contiene i dati dei clienti: non mandarlo per email e non lasciarlo su un computer che usano anche altri."));

  var riga = crea("div", "riga-bottoni");
  var bottone = creaBottone("⬇️ Scarica copia di tutto", "bottone-principale", scarica);
  riga.appendChild(bottone);
  sezione.appendChild(riga);
  return sezione;

  async function scarica() {
    bottone.disabled = true;
    var risposta = await db().rpc("copia_di_tutto");
    if (controllaErrore(risposta, "Non sono riuscito a preparare la copia. Controlla la connessione e riprova.")) {
      bottone.disabled = false;
      return;
    }
    scaricaFileJSON("copia-parafarmacia-" + oggiTestoISO() + ".json", risposta.data);
    mostraMessaggio("Copia scaricata ✓ Tienila al sicuro.", "ok");
    await caricaDatiComuni();
    impostazioniRidisegnaRestandoQui();
  }
}

function impostazioniSezioneSicurezza() {
  var sezione = impostazioniNuovaSezione("sicurezza", "🔒 Sicurezza");
  if (STATO.utente && STATO.utente.email) {
    sezione.appendChild(crea("p", "", "Sei entrata con " + STATO.utente.email + "."));
  }
  var riga = crea("div", "riga-bottoni");
  riga.appendChild(creaBottone("Esci da questo dispositivo", "bottone-secondario", function esciQui() {
    esci();
  }));
  sezione.appendChild(riga);

  sezione.appendChild(crea("p", "campo-aiuto", "«Esci da tutti i dispositivi» serve se perdi il telefono o se pensi che qualcuno conosca la tua password. Ti fa uscire dal PC e dal telefono: per rientrare servono la password e il codice dell'Authenticator. Poi cambia la password con «Password dimenticata?» nella schermata di accesso."));
  var rigaTutti = crea("div", "riga-bottoni");
  var bottoneTutti = creaBottone("Esci da tutti i dispositivi", "bottone-pericolo", esciDaTutti);
  rigaTutti.appendChild(bottoneTutti);
  sezione.appendChild(rigaTutti);
  return sezione;

  async function esciDaTutti() {
    if (!confermaConDoppioTocco(bottoneTutti, "Tocca ancora per uscire da tutti", "Tocca ancora: esci dal PC e dal telefono. Per rientrare servono password e codice.")) {
      return;
    }
    bottoneTutti.disabled = true;
    await esciDaTuttiIDispositivi();
  }
}

function impostazioniSezioneBancone() {
  var sezione = impostazioniNuovaSezione("bancone", "🖨️ Per il bancone");
  sezione.appendChild(crea("p", "", "Fogli da stampare e tenere al bancone."));
  var numero = impostazioniTesto(STATO.impostazioni.numero_whatsapp);
  var nome = impostazioniTesto(STATO.impostazioni.nome_negozio);

  var riga = crea("div", "riga-bottoni");
  if (numero === "") {
    sezione.appendChild(crea("div", "riquadro-attenzione", "Per il cartello con il QR serve il numero WhatsApp del negozio: scrivilo qui sopra, in «Il negozio»."));
  } else {
    var indirizzoCartello = "cartello.html?numero=" + encodeURIComponent(numero) + "&nome=" + encodeURIComponent(nome);
    riga.appendChild(impostazioniCreaLink("🖨️ Cartello con il QR", indirizzoCartello, "bottone bottone-secondario"));
  }
  // i mesi servono all'informativa per dire per quanto teniamo i dati
  var mesi = STATO.impostazioni.mesi_conservazione;
  var indirizzoPrivacy = "privacy.html?nome=" + encodeURIComponent(nome) + "&telefono=" + encodeURIComponent(numero) +
    "&mesi=" + encodeURIComponent(String(mesi));
  riga.appendChild(impostazioniCreaLink("📄 Informativa sulla privacy", indirizzoPrivacy, "bottone bottone-secondario"));
  sezione.appendChild(riga);
  sezione.appendChild(crea("p", "campo-aiuto", "Il QR del cartello apre la chat con il negozio: è il cliente a scriverti per primo."));
  return sezione;
}

function impostazioniSezioneInformazioni() {
  var sezione = impostazioniNuovaSezione("informazioni", "ℹ️ Informazioni");
  sezione.appendChild(crea("p", "", "Versione dell'app: " + impostazioniVersioneApp));
  var fonti = crea("div", "");
  fonti.appendChild(crea("p", "campo-aiuto", "Carico le informazioni sull'elenco dei prodotti…"));
  sezione.appendChild(fonti);
  impostazioniMostraFonti(fonti);
  return sezione;
}

// Legge prodotti/info.json (una volta sola). Se non c'è restituisce null.
async function impostazioniLeggiInfo() {
  if (impostazioniInfoLetta) {
    return impostazioniInfoProdotti;
  }
  try {
    var risposta = await fetch("prodotti/info.json?v=" + Date.now(), { cache: "no-store" });
    impostazioniInfoLetta = true;
    if (!risposta.ok) {
      return null;
    }
    impostazioniInfoProdotti = await risposta.json();
    return impostazioniInfoProdotti;
  } catch (errore) {
    impostazioniInfoLetta = true;
    return null;
  }
}

async function impostazioniMostraFonti(contenitore) {
  var info = await impostazioniLeggiInfo();
  svuota(contenitore);
  if (!info || !Array.isArray(info.fonti) || info.fonti.length === 0) {
    contenitore.appendChild(crea("p", "campo-aiuto", "L'elenco dei prodotti non è ancora pronto: quando ci sarà, qui troverai da dove vengono i dati."));
    return;
  }
  var totale = 0;
  for (var i = 0; i < info.fonti.length; i++) {
    var quanti = Number(info.fonti[i].quanti);
    if (!isNaN(quanti)) {
      totale = totale + quanti;
    }
  }
  var testo = "Elenco dei prodotti: " + totale.toLocaleString("it-IT") + " prodotti";
  if (info.aggiornato) {
    testo = testo + ", aggiornato il " + formattaData(info.aggiornato);
  }
  contenitore.appendChild(crea("p", "", testo + ". Si aggiorna da solo una volta al mese."));

  var elenco = crea("ul", "");
  for (var j = 0; j < info.fonti.length; j++) {
    var fonte = info.fonti[j];
    var voce = crea("li", "");
    var descrizione = impostazioniTesto(fonte.nome);
    if (fonte.licenza) {
      descrizione = descrizione + " — licenza " + fonte.licenza;
    }
    var numero = Number(fonte.quanti);
    if (!isNaN(numero)) {
      descrizione = descrizione + " — " + numero.toLocaleString("it-IT") + " prodotti";
    }
    voce.appendChild(document.createTextNode(descrizione + " "));
    // il link si mostra solo se è un indirizzo https
    if (typeof fonte.link === "string" && fonte.link.indexOf("https://") === 0) {
      voce.appendChild(impostazioniCreaLink("(fonte)", fonte.link, ""));
    }
    elenco.appendChild(voce);
  }
  contenitore.appendChild(elenco);
  contenitore.appendChild(crea("p", "campo-aiuto", "I dati vengono da elenchi pubblici e possono contenere errori: controlla sempre la confezione."));
}
