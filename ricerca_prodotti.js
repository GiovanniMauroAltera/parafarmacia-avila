// ricerca_prodotti.js
// La ricerca dei prodotti mentre si scrive l'ordine: "tachi" -> Tachipirina.
//
// Funzioni pubbliche (vedi accordi.md §8):
//   collegaRicercaProdotti(input, alScelto)  mette la tendina dei suggerimenti sotto il campo
//   registraProdottoUsato(nome, codice, aMano)  ricorda il prodotto tra "I miei prodotti"
//   caricaElencoProdotti()  scarica l'elenco la prima volta che serve
//
// L'elenco sta in prodotti/farmaci.json e prodotti/dispositivi.json (li prepara
// prepara_elenco_prodotti.py). Si scarica una volta sola e si tiene in memoria,
// con i testi già "normalizzati": così a ogni tasto si fa solo un confronto veloce.

var prodottiStato = {
  promessaElenco: null,   // il caricamento dei file JSON (si fa una volta sola)
  elenco: [],             // tutti i prodotti dell'elenco, già preparati per la ricerca
  elencoPronto: false,
  elencoNonDisponibile: false,
  miei: [],               // "I miei prodotti" letti dal database
  promessaMiei: null,
  mieiLettiIl: 0          // quando li abbiamo letti l'ultima volta (millisecondi)
};

var prodottiMassimoRisultati = 30;
var prodottiRitardo = 150;            // millisecondi di attesa dopo l'ultimo tasto
var prodottiMinimoLettere = 2;
var prodottiRileggiMieiDopo = 60000;  // rilegge "I miei prodotti" dopo un minuto
var prodottiLunghezzaMassima = 200;   // come la colonna ordini.prodotto
var prodottiContatoreTendine = 0;


// ---------------------------------------------------------------------------
// Testo
// ---------------------------------------------------------------------------

// Minuscole, senza accenti, spazi ripuliti (usa normalizzaTesto di comune.js)
function prodottiNormalizza(testo) {
  if (typeof normalizzaTesto === "function") {
    return normalizzaTesto(testo);
  }
  if (testo === null || testo === undefined) {
    return "";
  }
  var risultato = String(testo).toLowerCase();
  risultato = risultato.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  risultato = risultato.replace(/\s+/g, " ");
  return risultato.trim();
}

// Le parole cercate, già normalizzate e senza quelle vuote
function prodottiParole(testo) {
  var pezzi = prodottiNormalizza(testo).split(" ");
  var parole = [];
  for (var i = 0; i < pezzi.length; i++) {
    if (pezzi[i] !== "") {
      parole.push(pezzi[i]);
    }
  }
  return parole;
}

// true se nel testo ci sono tutte le parole cercate
function prodottiContieneTutte(testo, parole) {
  for (var i = 0; i < parole.length; i++) {
    if (testo.indexOf(parole[i]) === -1) {
      return false;
    }
  }
  return true;
}

// Il testo che finisce nell'ordine: "Nome – confezione", al massimo 200 caratteri
function prodottiTestoDaSalvare(nome, seconda) {
  var testo = nome;
  if (seconda) {
    testo = nome + " – " + seconda;
  }
  if (testo.length > prodottiLunghezzaMassima) {
    testo = testo.substring(0, prodottiLunghezzaMassima);
  }
  return testo.trim();
}


// ---------------------------------------------------------------------------
// Caricamento dell'elenco e di "I miei prodotti"
// ---------------------------------------------------------------------------

// Scarica l'elenco (una volta sola) e "I miei prodotti" (se sono vecchi di più di un minuto)
async function caricaElencoProdotti() {
  if (prodottiStato.promessaElenco === null) {
    prodottiStato.promessaElenco = prodottiScaricaElenco();
  }
  var promessaMiei = prodottiCaricaMiei();
  await prodottiStato.promessaElenco;
  await promessaMiei;
}

async function prodottiLeggiJSON(indirizzo, opzioni) {
  var risposta = await fetch(indirizzo, opzioni);
  if (!risposta.ok) {
    throw new Error("Non riesco a scaricare " + indirizzo + " (" + risposta.status + ")");
  }
  return await risposta.json();
}

async function prodottiScaricaElenco() {
  try {
    // info.json è piccolo: lo chiediamo sempre fresco, e la sua data fa da "versione"
    // per gli altri due file, così il browser li riscarica solo quando cambiano.
    var versione = "1";
    try {
      var info = await prodottiLeggiJSON("prodotti/info.json", { cache: "no-cache" });
      if (info && info.aggiornato) {
        versione = String(info.aggiornato);
      }
    } catch (erroreInfo) {
      console.error(erroreInfo);
    }
    var parametro = "?v=" + encodeURIComponent(versione);
    var risultati = await Promise.all([
      prodottiLeggiJSON("prodotti/farmaci.json" + parametro),
      prodottiLeggiJSON("prodotti/dispositivi.json" + parametro)
    ]);
    var elenco = [];
    prodottiPreparaFarmaci(risultati[0], elenco);
    prodottiPreparaDispositivi(risultati[1], elenco);
    prodottiStato.elenco = elenco;
    prodottiStato.elencoPronto = true;
    prodottiStato.elencoNonDisponibile = false;
  } catch (errore) {
    // Senza elenco si può lavorare lo stesso: si scrive il prodotto a mano.
    // La prossima volta si riprova.
    console.error("Elenco dei prodotti non disponibile", errore);
    prodottiStato.elencoNonDisponibile = true;
    prodottiStato.promessaElenco = null;
  }
}

// farmaci.json: righe [nome, confezione, indice della ditta, codice AIC, principio attivo, "OTC"/"SOP"]
function prodottiPreparaFarmaci(dati, elenco) {
  var ditte = dati.ditte;
  var righe = dati.righe;
  for (var i = 0; i < righe.length; i++) {
    var riga = righe[i];
    var ditta = ditte[riga[2]];
    elenco.push({
      nome: riga[0],
      seconda: riga[1],
      dettagli: riga[1] + " · " + ditta + " · senza ricetta",
      codice: "AIC:" + riga[3],
      nomeNormale: prodottiNormalizza(riga[0]),
      tuttoNormale: prodottiNormalizza(riga[0] + " " + riga[1] + " " + riga[4] + " " + ditta)
    });
  }
}

// dispositivi.json: righe [nome, indice del fabbricante, indice della famiglia, numero di registrazione]
function prodottiPreparaDispositivi(dati, elenco) {
  var fabbricanti = dati.fabbricanti;
  var famiglie = dati.famiglie;
  var righe = dati.righe;
  for (var i = 0; i < righe.length; i++) {
    var riga = righe[i];
    var fabbricante = fabbricanti[riga[1]];
    var famiglia = famiglie[riga[2]];
    elenco.push({
      nome: riga[0],
      seconda: fabbricante,
      dettagli: famiglia + " · " + fabbricante + " · dispositivo",
      codice: "DM:" + riga[3],
      nomeNormale: prodottiNormalizza(riga[0]),
      tuttoNormale: prodottiNormalizza(riga[0] + " " + famiglia + " " + fabbricante)
    });
  }
}

// Prima quelli usati più volte, a parità quelli usati più di recente
function prodottiConfrontaMiei(a, b) {
  if (a.volte !== b.volte) {
    return b.volte - a.volte;
  }
  if (a.ultimo_uso > b.ultimo_uso) {
    return -1;
  }
  if (a.ultimo_uso < b.ultimo_uso) {
    return 1;
  }
  return 0;
}

function prodottiPreparaMio(riga) {
  var volte = Number(riga.volte);
  if (!volte || volte < 1) {
    volte = 1;
  }
  var ultimoUso = "";
  if (riga.ultimo_uso) {
    ultimoUso = new Date(riga.ultimo_uso).toISOString();
  }
  var codice = null;
  if (riga.codice) {
    codice = String(riga.codice);
  }
  return {
    nome: String(riga.nome),
    codice: codice,
    a_mano: riga.a_mano === true,
    volte: volte,
    ultimo_uso: ultimoUso,
    nomeNormale: prodottiNormalizza(riga.nome)
  };
}

function prodottiCaricaMiei() {
  var adesso = Date.now();
  if (prodottiStato.promessaMiei !== null && adesso - prodottiStato.mieiLettiIl < prodottiRileggiMieiDopo) {
    return prodottiStato.promessaMiei;
  }
  prodottiStato.mieiLettiIl = adesso;
  prodottiStato.promessaMiei = prodottiLeggiMiei();
  return prodottiStato.promessaMiei;
}

async function prodottiLeggiMiei() {
  if (typeof db !== "function" || !db()) {
    return;
  }
  try {
    var risposta = await db().from("miei_prodotti").select("*");
    if (controllaErrore(risposta, "Non riesco a leggere «I miei prodotti». Puoi scrivere il prodotto lo stesso.")) {
      prodottiStato.mieiLettiIl = 0;   // la prossima volta riprova
      return;
    }
    var righe = risposta.data;
    if (!righe) {
      righe = [];
    }
    var miei = [];
    for (var i = 0; i < righe.length; i++) {
      if (righe[i] && righe[i].nome) {
        miei.push(prodottiPreparaMio(righe[i]));
      }
    }
    miei.sort(prodottiConfrontaMiei);
    prodottiStato.miei = miei;
  } catch (errore) {
    console.error("Errore nel leggere i miei prodotti", errore);
    prodottiStato.mieiLettiIl = 0;
  }
}


// ---------------------------------------------------------------------------
// Ricerca
// ---------------------------------------------------------------------------

// Restituisce { miei: [...], elenco: [...] }, al massimo 30 in tutto.
// Devono esserci TUTTE le parole cercate. Nell'elenco vengono prima i prodotti
// il cui nome INIZIA con la prima parola, poi quelli che la contengono
// (anche nella confezione, nel principio attivo, nella famiglia o nella ditta).
function prodottiCerca(testo) {
  var risultato = { miei: [], elenco: [] };
  var parole = prodottiParole(testo);
  if (parole.length === 0) {
    return risultato;
  }
  var primaParola = parole[0];

  var codiciGiaMostrati = {};
  var miei = prodottiStato.miei;
  for (var i = 0; i < miei.length; i++) {
    if (risultato.miei.length >= prodottiMassimoRisultati) {
      break;
    }
    if (prodottiContieneTutte(miei[i].nomeNormale, parole)) {
      risultato.miei.push(miei[i]);
      if (miei[i].codice) {
        codiciGiaMostrati[miei[i].codice] = true;
      }
    }
  }

  var posti = prodottiMassimoRisultati - risultato.miei.length;
  var allInizio = [];
  var dentro = [];
  var elenco = prodottiStato.elenco;
  for (var j = 0; j < elenco.length && posti > 0; j++) {
    var prodotto = elenco[j];
    if (!prodottiContieneTutte(prodotto.tuttoNormale, parole)) {
      continue;
    }
    if (codiciGiaMostrati[prodotto.codice]) {
      continue;
    }
    if (prodotto.nomeNormale.indexOf(primaParola) === 0) {
      allInizio.push(prodotto);
      if (allInizio.length >= posti) {
        break;   // l'elenco è già in ordine alfabetico: bastano questi
      }
    } else if (dentro.length < posti) {
      dentro.push(prodotto);
    }
  }
  for (var k = 0; k < allInizio.length && risultato.elenco.length < posti; k++) {
    risultato.elenco.push(allInizio[k]);
  }
  for (var m = 0; m < dentro.length && risultato.elenco.length < posti; m++) {
    risultato.elenco.push(dentro[m]);
  }
  return risultato;
}


// ---------------------------------------------------------------------------
// Tendina dei suggerimenti
// ---------------------------------------------------------------------------

function collegaRicercaProdotti(input, alScelto) {
  prodottiContatoreTendine = prodottiContatoreTendine + 1;
  var tendina = crea("div", "suggerimenti");
  tendina.id = "suggerimenti-prodotti-" + prodottiContatoreTendine;
  tendina.setAttribute("role", "listbox");
  tendina.setAttribute("aria-label", "Prodotti suggeriti");
  tendina.hidden = true;
  if (input.parentNode) {
    input.parentNode.classList.add("con-suggerimenti");
    input.parentNode.insertBefore(tendina, input.nextSibling);
  }

  input.setAttribute("autocomplete", "off");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", tendina.id);

  var stato = {
    input: input,
    tendina: tendina,
    alScelto: alScelto,
    voci: [],          // le voci sceglibili mostrate, nello stesso ordine
    attiva: -1,        // quella scelta con le frecce (-1 = nessuna)
    timer: null
  };

  input.addEventListener("input", function () {
    prodottiProgramma(stato);
  });
  input.addEventListener("focus", function () {
    if (input.value.trim().length >= prodottiMinimoLettere) {
      prodottiProgramma(stato);
    }
  });
  input.addEventListener("keydown", function (evento) {
    prodottiTasto(stato, evento);
  });
  input.addEventListener("blur", function () {
    // un attimo di attesa: se il fuoco torna sul campo non chiudiamo
    setTimeout(function () {
      if (document.activeElement !== input) {
        prodottiChiudi(stato);
      }
    }, prodottiRitardo);
  });

  // Click o tocco fuori dal campo e dalla tendina: si chiude
  function prodottiFuori(evento) {
    if (!input.isConnected) {
      document.removeEventListener("mousedown", prodottiFuori);
      document.removeEventListener("touchstart", prodottiFuori);
      return;
    }
    if (evento.target === input || tendina.contains(evento.target)) {
      return;
    }
    prodottiChiudi(stato);
  }
  document.addEventListener("mousedown", prodottiFuori);
  document.addEventListener("touchstart", prodottiFuori, { passive: true });

  // Prepara l'elenco subito, così quando lei scrive è già pronto
  caricaElencoProdotti().then(function () {
    if (document.activeElement === input && input.value.trim().length >= prodottiMinimoLettere) {
      prodottiAggiorna(stato);
    }
  });
}

// Aspetta un attimo dopo l'ultimo tasto, poi cerca
function prodottiProgramma(stato) {
  if (stato.timer !== null) {
    clearTimeout(stato.timer);
    stato.timer = null;
  }
  if (stato.input.value.trim().length < prodottiMinimoLettere) {
    prodottiChiudi(stato);
    return;
  }
  stato.timer = setTimeout(function () {
    stato.timer = null;
    prodottiAggiorna(stato);
  }, prodottiRitardo);
}

function prodottiAggiorna(stato) {
  var testo = stato.input.value;
  if (testo.trim().length < prodottiMinimoLettere) {
    prodottiChiudi(stato);
    return;
  }
  if (!prodottiStato.elencoPronto) {
    // non ancora scaricato (o non disponibile): riproviamo a caricarlo
    caricaElencoProdotti().then(function () {
      if (document.activeElement === stato.input && prodottiStato.elencoPronto) {
        prodottiAggiorna(stato);
      }
    });
  }
  var risultato = prodottiCerca(testo);
  prodottiMostra(stato, risultato);
}

function prodottiCreaVoce(stato, nome, dettagli, scelta) {
  var numero = stato.voci.length;
  var voce = crea("div", "suggerimento");
  voce.id = stato.tendina.id + "-" + numero;
  voce.setAttribute("role", "option");
  voce.setAttribute("aria-selected", "false");
  voce.appendChild(crea("strong", null, nome));
  voce.appendChild(crea("small", null, dettagli));
  // mousedown: non togliere il fuoco al campo; click (o tocco): scegli
  voce.addEventListener("mousedown", function (evento) {
    evento.preventDefault();
  });
  voce.addEventListener("click", function () {
    prodottiScegli(stato, numero);
  });
  stato.voci.push({ elemento: voce, scelta: scelta });
  stato.tendina.appendChild(voce);
}

function prodottiMostra(stato, risultato) {
  var tendina = stato.tendina;
  svuota(tendina);
  stato.voci = [];
  stato.attiva = -1;
  stato.input.removeAttribute("aria-activedescendant");

  if (risultato.miei.length > 0) {
    tendina.appendChild(crea("div", "suggerimenti-gruppo", "I miei prodotti"));
    for (var i = 0; i < risultato.miei.length; i++) {
      var mio = risultato.miei[i];
      var dettagli = "★ usato " + mio.volte + " volte";
      if (mio.volte === 1) {
        dettagli = "★ usato 1 volta";
      }
      prodottiCreaVoce(stato, mio.nome, dettagli, {
        nome: prodottiTestoDaSalvare(mio.nome, ""),
        codice: mio.codice,
        aMano: mio.a_mano
      });
    }
  }

  if (risultato.elenco.length > 0) {
    if (risultato.miei.length > 0) {
      tendina.appendChild(crea("div", "suggerimenti-gruppo", "Dall'elenco"));
    }
    for (var j = 0; j < risultato.elenco.length; j++) {
      var prodotto = risultato.elenco[j];
      prodottiCreaVoce(stato, prodotto.nome, prodotto.dettagli, {
        nome: prodottiTestoDaSalvare(prodotto.nome, prodotto.seconda),
        codice: prodotto.codice,
        aMano: false
      });
    }
  }

  if (stato.voci.length === 0) {
    var messaggio = "Non c'è nell'elenco: scrivilo e basta, me lo ricorderò";
    if (!prodottiStato.elencoPronto && !prodottiStato.elencoNonDisponibile) {
      messaggio = "Carico l'elenco dei prodotti…";
    }
    tendina.appendChild(crea("div", "vuoto", messaggio));
  }

  tendina.hidden = false;
  tendina.scrollTop = 0;
  stato.input.setAttribute("aria-expanded", "true");
}

function prodottiChiudi(stato) {
  if (stato.timer !== null) {
    clearTimeout(stato.timer);
    stato.timer = null;
  }
  stato.tendina.hidden = true;
  svuota(stato.tendina);
  stato.voci = [];
  stato.attiva = -1;
  stato.input.setAttribute("aria-expanded", "false");
  stato.input.removeAttribute("aria-activedescendant");
}

function prodottiAperta(stato) {
  return !stato.tendina.hidden;
}

function prodottiEvidenzia(stato, numero) {
  if (stato.attiva >= 0 && stato.attiva < stato.voci.length) {
    stato.voci[stato.attiva].elemento.classList.remove("attivo");
    stato.voci[stato.attiva].elemento.setAttribute("aria-selected", "false");
  }
  stato.attiva = numero;
  if (numero >= 0 && numero < stato.voci.length) {
    var elemento = stato.voci[numero].elemento;
    elemento.classList.add("attivo");
    elemento.setAttribute("aria-selected", "true");
    stato.input.setAttribute("aria-activedescendant", elemento.id);
    elemento.scrollIntoView({ block: "nearest" });
  } else {
    stato.input.removeAttribute("aria-activedescendant");
  }
}

function prodottiTasto(stato, evento) {
  var tasto = evento.key;
  if (tasto === "ArrowDown") {
    evento.preventDefault();
    if (!prodottiAperta(stato)) {
      prodottiAggiorna(stato);
      return;
    }
    if (stato.attiva < stato.voci.length - 1) {
      prodottiEvidenzia(stato, stato.attiva + 1);
    }
  } else if (tasto === "ArrowUp") {
    if (prodottiAperta(stato)) {
      evento.preventDefault();
      if (stato.attiva >= 0) {
        prodottiEvidenzia(stato, stato.attiva - 1);
      }
    }
  } else if (tasto === "Enter") {
    // Invio sceglie solo se lei ha evidenziato una voce con le frecce:
    // altrimenti resta il testo che ha scritto.
    if (prodottiAperta(stato) && stato.attiva >= 0) {
      evento.preventDefault();
      prodottiScegli(stato, stato.attiva);
    }
  } else if (tasto === "Escape") {
    if (prodottiAperta(stato)) {
      // chiude solo la tendina, non la finestra intorno
      evento.preventDefault();
      evento.stopPropagation();
      prodottiChiudi(stato);
    }
  } else if (tasto === "Tab") {
    prodottiChiudi(stato);
  }
}

function prodottiScegli(stato, numero) {
  if (numero < 0 || numero >= stato.voci.length) {
    return;
  }
  var scelta = stato.voci[numero].scelta;
  stato.input.value = scelta.nome;
  prodottiChiudi(stato);
  if (typeof stato.alScelto === "function") {
    stato.alScelto({ nome: scelta.nome, codice: scelta.codice, aMano: scelta.aMano });
  }
}


// ---------------------------------------------------------------------------
// "I miei prodotti"
// ---------------------------------------------------------------------------

// Dopo il salvataggio di un ordine: aggiunge il prodotto a "I miei prodotti"
// o ne aumenta il contatore. Gli errori finiscono solo nella console:
// l'ordine è già salvato e non va bloccato.
async function registraProdottoUsato(nome, codice, aMano) {
  var testo = String(nome || "").trim();
  if (testo === "") {
    return;
  }
  if (testo.length > prodottiLunghezzaMassima) {
    testo = testo.substring(0, prodottiLunghezzaMassima).trim();
  }
  var codicePulito = null;
  if (codice) {
    codicePulito = String(codice).substring(0, 40);
  }
  var scrittoAMano = aMano === true;
  try {
    var risposta = await db().rpc("prodotto_usato", {
      p_nome: testo,
      p_codice: codicePulito,
      p_a_mano: scrittoAMano
    });
    if (risposta && risposta.error) {
      console.error("Non sono riuscita a ricordare il prodotto", risposta.error);
      return;
    }
    prodottiAggiornaMioInMemoria(testo, codicePulito, scrittoAMano);
  } catch (errore) {
    console.error("Non sono riuscita a ricordare il prodotto", errore);
  }
}

// Aggiorna la copia in memoria, così il prodotto compare subito al prossimo ordine
function prodottiAggiornaMioInMemoria(nome, codice, aMano) {
  var nomeNormale = prodottiNormalizza(nome);
  var adesso = new Date().toISOString();
  var miei = prodottiStato.miei;
  var trovato = false;
  for (var i = 0; i < miei.length; i++) {
    if (miei[i].nome.toLowerCase() === nome.toLowerCase()) {
      miei[i].volte = miei[i].volte + 1;
      miei[i].ultimo_uso = adesso;
      trovato = true;
      break;
    }
  }
  if (!trovato) {
    miei.push({
      nome: nome,
      codice: codice,
      a_mano: aMano,
      volte: 1,
      ultimo_uso: adesso,
      nomeNormale: nomeNormale
    });
  }
  miei.sort(prodottiConfrontaMiei);
}
