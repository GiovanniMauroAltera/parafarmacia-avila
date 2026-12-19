// privacy.js
// Riempie l'informativa privacy per i clienti e il modulo di consenso da stampare.
//
// I dati del negozio arrivano dall'indirizzo della pagina, per esempio:
//   privacy.html?nome=Parafarmacia%20Rossi&telefono=393331234567
// Si possono aggiungere anche indirizzo, piva (partita IVA) e mesi (conservazione).
// Quello che manca si scrive nel modulo in cima alla pagina, oppure resta
// una riga vuota da riempire a penna.
//
// Sicurezza: tutto quello che arriva da fuori si controlla e poi si mostra
// solo con textContent, mai come pezzo di HTML.
// La pagina funziona da sola: non serve l'accesso e non usa Supabase.

// I mesi di conservazione se non arriva niente (lo stesso numero di partenza dell'app)
var PRIVACY_MESI_DI_PARTENZA = 24;

// Il testo di una riga da riempire a penna (spazi che non vanno a capo)
var PRIVACY_RIGA_VUOTA = "\u00A0";


// Prende un elemento della pagina dal suo id
function privacyPrendi(id) {
  return document.getElementById(id);
}


// Controlla il telefono che arriva dall'indirizzo della pagina:
// solo cifre, da 8 a 15. Restituisce il numero oppure null.
function privacyNumeroDaIndirizzo(testo) {
  if (testo === null) {
    return null;
  }
  if (/^[0-9]{8,15}$/.test(testo)) {
    return testo;
  }
  return null;
}


// Pulisce il telefono scritto a mano nel modulo (stesse regole del cartello).
// Toglie spazi, trattini, punti, barre e parentesi; "+39..." e "0039..." diventano "39...";
// un cellulare o un fisso italiano senza prefisso prende il 39 davanti.
// Restituisce le cifre (da 8 a 15) oppure null.
function privacyPulisciNumero(testo) {
  var scritto = testo.trim();
  if (scritto.length === 0 || scritto.length > 25) {
    return null;
  }

  var cifre = "";
  var conPrefisso = false;
  for (var i = 0; i < scritto.length; i++) {
    var carattere = scritto.charAt(i);
    if (carattere >= "0" && carattere <= "9") {
      cifre = cifre + carattere;
    } else if (carattere === "+" && i === 0) {
      conPrefisso = true;
    } else if (carattere === " " || carattere === "-" || carattere === "." || carattere === "/" || carattere === "(" || carattere === ")") {
      // sono solo separatori: si saltano
    } else {
      return null;
    }
  }

  if (conPrefisso === false) {
    if (cifre.indexOf("00") === 0) {
      cifre = cifre.substring(2);
    } else if (cifre.charAt(0) === "3" && (cifre.length === 9 || cifre.length === 10)) {
      cifre = "39" + cifre;
    } else if (cifre.charAt(0) === "0") {
      cifre = "39" + cifre;
    }
  }

  if (cifre.length < 8 || cifre.length > 15) {
    return null;
  }
  return cifre;
}


// Scrive il numero in modo leggibile: "393331234567" diventa "+39 333 123 4567"
function privacyNumeroLeggibile(cifre) {
  if (cifre.indexOf("39") === 0 && cifre.charAt(2) === "3" && cifre.length >= 11) {
    return "+39 " + cifre.substring(2, 5) + " " + cifre.substring(5, 8) + " " + cifre.substring(8);
  }
  if (cifre.indexOf("39") === 0) {
    return "+39 " + cifre.substring(2);
  }
  return "+" + cifre;
}


// Pulisce un testo semplice: spazi ripuliti, al massimo "lunghezzaMassima" caratteri.
// Restituisce "" se è vuoto, null se è troppo lungo.
function privacyPulisciTesto(testo, lunghezzaMassima) {
  if (testo === null) {
    return "";
  }
  var pulito = testo.replace(/\s+/g, " ").trim();
  if (pulito.length > lunghezzaMassima) {
    return null;
  }
  return pulito;
}


// Pulisce la partita IVA: toglie spazi e "IT" davanti, devono restare 11 cifre.
// Restituisce "" se è vuota, null se non va bene.
function privacyPulisciPartitaIva(testo) {
  if (testo === null) {
    return "";
  }
  var pulita = testo.replace(/\s+/g, "").toUpperCase();
  if (pulita.indexOf("IT") === 0) {
    pulita = pulita.substring(2);
  }
  if (pulita === "") {
    return "";
  }
  if (/^[0-9]{11}$/.test(pulita)) {
    return pulita;
  }
  return null;
}


// Controlla i mesi di conservazione: un numero intero tra 6 e 120.
// Restituisce il numero, oppure null se non va bene.
function privacyPulisciMesi(testo) {
  if (testo === null) {
    return null;
  }
  var scritto = testo.trim();
  if (/^[0-9]{1,3}$/.test(scritto) === false) {
    return null;
  }
  var mesi = parseInt(scritto, 10);
  if (mesi < 6 || mesi > 120) {
    return null;
  }
  return mesi;
}


// La data di oggi scritta così: 19/12/2026
function privacyOggi() {
  var oggi = new Date();
  var giorno = String(oggi.getDate());
  var mese = String(oggi.getMonth() + 1);
  if (giorno.length === 1) {
    giorno = "0" + giorno;
  }
  if (mese.length === 1) {
    mese = "0" + mese;
  }
  return giorno + "/" + mese + "/" + oggi.getFullYear();
}


// Mette lo stesso testo in tutti gli elementi con quella classe.
// Se il testo è vuoto, l'elemento diventa una riga da riempire a penna.
function privacyRiempi(classe, testo) {
  var elementi = document.getElementsByClassName(classe);
  for (var i = 0; i < elementi.length; i++) {
    if (testo === "") {
      elementi[i].textContent = PRIVACY_RIGA_VUOTA;
      elementi[i].classList.add("da-compilare");
    } else {
      elementi[i].textContent = testo;
      elementi[i].classList.remove("da-compilare");
    }
  }
}


// Riempie l'informativa e i moduli con i dati del negozio (già controllati)
function privacyDisegna(dati) {
  privacyRiempi("privacy-negozio", dati.nome);
  if (dati.telefono === "") {
    privacyRiempi("privacy-telefono", "");
  } else {
    privacyRiempi("privacy-telefono", privacyNumeroLeggibile(dati.telefono));
  }
  privacyRiempi("privacy-indirizzo", dati.indirizzo);
  privacyRiempi("privacy-piva", dati.piva);
  privacyRiempi("privacy-mesi", String(dati.mesi));
  privacyPrendi("privacy-data").textContent = privacyOggi();

  if (dati.nome === "") {
    document.title = "Informativa privacy per i clienti";
  } else {
    document.title = "Informativa privacy - " + dati.nome;
  }

  // se mancano nome o telefono lo dico in cima (solo a schermo)
  var mancano = privacyPrendi("privacy-mancano");
  if (dati.nome === "" || dati.telefono === "") {
    mancano.textContent = "Mancano il nome o il telefono del negozio: scrivili qui sotto, oppure stampa e riempi le righe a penna.";
    mancano.hidden = false;
  } else {
    mancano.hidden = true;
  }
}


// Mostra o nasconde il messaggio di errore sotto un campo
function privacyScriviErrore(id, testo) {
  var elemento = privacyPrendi(id);
  elemento.textContent = testo;
  if (testo === "") {
    elemento.hidden = true;
  } else {
    elemento.hidden = false;
  }
}


// Fa la seconda copia del modulo di consenso (così ne escono due per foglio)
function privacyCopiaConsenso() {
  var originale = privacyPrendi("privacy-consenso");
  var copia = originale.cloneNode(true);
  copia.removeAttribute("id");
  privacyPrendi("privacy-seconda-copia").appendChild(copia);
}


// Quando si preme "Aggiorna il testo" (o Invio in un campo)
function privacyAlModulo(evento) {
  // la pagina non deve essere inviata da nessuna parte: si fa tutto qui
  evento.preventDefault();

  var tuttoBene = true;

  var nome = privacyPulisciTesto(privacyPrendi("privacy-campo-nome").value, 80);
  if (nome === null) {
    privacyScriviErrore("privacy-errore-nome", "Il nome è troppo lungo (al massimo 80 caratteri).");
    tuttoBene = false;
  } else {
    privacyScriviErrore("privacy-errore-nome", "");
  }

  var telefono = "";
  var telefonoScritto = privacyPrendi("privacy-campo-telefono").value;
  if (telefonoScritto.trim() !== "") {
    telefono = privacyPulisciNumero(telefonoScritto);
  }
  if (telefono === null) {
    privacyScriviErrore("privacy-errore-telefono", "Il numero non va bene: scrivilo con il prefisso, per esempio +39 333 123 4567.");
    tuttoBene = false;
  } else {
    privacyScriviErrore("privacy-errore-telefono", "");
  }

  var indirizzo = privacyPulisciTesto(privacyPrendi("privacy-campo-indirizzo").value, 150);
  if (indirizzo === null) {
    privacyScriviErrore("privacy-errore-indirizzo", "L'indirizzo è troppo lungo (al massimo 150 caratteri).");
    tuttoBene = false;
  } else {
    privacyScriviErrore("privacy-errore-indirizzo", "");
  }

  var piva = privacyPulisciPartitaIva(privacyPrendi("privacy-campo-piva").value);
  if (piva === null) {
    privacyScriviErrore("privacy-errore-piva", "La partita IVA deve avere 11 cifre.");
    tuttoBene = false;
  } else {
    privacyScriviErrore("privacy-errore-piva", "");
  }

  var mesi = privacyPulisciMesi(privacyPrendi("privacy-campo-mesi").value);
  if (mesi === null) {
    privacyScriviErrore("privacy-errore-mesi", "Scrivi un numero di mesi tra 6 e 120.");
    tuttoBene = false;
  } else {
    privacyScriviErrore("privacy-errore-mesi", "");
  }

  if (tuttoBene === false) {
    return;
  }

  // aggiorno l'indirizzo della pagina, così se la ricarichi ritrovi gli stessi dati
  var indirizzoPagina = "?nome=" + encodeURIComponent(nome) + "&telefono=" + telefono;
  if (indirizzo !== "") {
    indirizzoPagina = indirizzoPagina + "&indirizzo=" + encodeURIComponent(indirizzo);
  }
  if (piva !== "") {
    indirizzoPagina = indirizzoPagina + "&piva=" + piva;
  }
  indirizzoPagina = indirizzoPagina + "&mesi=" + mesi;
  history.replaceState(null, "", indirizzoPagina);

  privacyDisegna({ nome: nome, telefono: telefono, indirizzo: indirizzo, piva: piva, mesi: mesi });
}


// "Stampa"
function privacyAllaStampa() {
  window.print();
}


// Avvio della pagina
function privacyAvvia() {
  privacyCopiaConsenso();

  privacyPrendi("privacy-modulo").addEventListener("submit", privacyAlModulo);
  privacyPrendi("privacy-stampa").addEventListener("click", privacyAllaStampa);

  var parametri = new URLSearchParams(window.location.search);

  // nome del negozio: se è troppo lungo non lo uso
  var nome = privacyPulisciTesto(parametri.get("nome"), 80);
  if (nome === null) {
    nome = "";
    privacyScriviErrore("privacy-errore-nome", "Il nome arrivato era troppo lungo: scrivilo di nuovo (al massimo 80 caratteri).");
  }

  // telefono: solo cifre, da 8 a 15
  var telefonoScritto = parametri.get("telefono");
  var telefono = privacyNumeroDaIndirizzo(telefonoScritto);
  if (telefono === null) {
    telefono = "";
    if (telefonoScritto !== null && telefonoScritto !== "") {
      privacyScriviErrore("privacy-errore-telefono", "Il numero arrivato non va bene: servono solo cifre con il prefisso, da 8 a 15.");
    }
  }

  var indirizzo = privacyPulisciTesto(parametri.get("indirizzo"), 150);
  if (indirizzo === null) {
    indirizzo = "";
  }

  var piva = privacyPulisciPartitaIva(parametri.get("piva"));
  if (piva === null) {
    piva = "";
  }

  var mesi = privacyPulisciMesi(parametri.get("mesi"));
  if (mesi === null) {
    mesi = PRIVACY_MESI_DI_PARTENZA;
  }

  // metto nei campi i valori buoni, così si possono correggere o completare
  privacyPrendi("privacy-campo-nome").value = nome;
  if (telefono === "") {
    privacyPrendi("privacy-campo-telefono").value = "";
  } else {
    privacyPrendi("privacy-campo-telefono").value = privacyNumeroLeggibile(telefono);
  }
  privacyPrendi("privacy-campo-indirizzo").value = indirizzo;
  privacyPrendi("privacy-campo-piva").value = piva;
  privacyPrendi("privacy-campo-mesi").value = String(mesi);

  privacyDisegna({ nome: nome, telefono: telefono, indirizzo: indirizzo, piva: piva, mesi: mesi });
}

document.addEventListener("DOMContentLoaded", privacyAvvia);
