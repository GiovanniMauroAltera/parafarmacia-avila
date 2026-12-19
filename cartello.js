// cartello.js
// Prepara il cartello A4 da mettere sul bancone, con il QR code che apre
// la chat WhatsApp del negozio con il messaggio già scritto.
//
// Il nome e il numero arrivano dall'indirizzo della pagina, per esempio:
//   cartello.html?numero=393331234567&nome=Parafarmacia%20Rossi
// Se mancano o sono sbagliati, la pagina mostra un piccolo modulo per scriverli.
//
// Sicurezza: tutto quello che arriva da fuori (nome e numero) si controlla
// e poi si mostra solo con textContent, mai come pezzo di HTML.
// La pagina funziona da sola: non serve l'accesso e non usa Supabase.

// Il testo che il cliente trova già scritto nella chat
var CARTELLO_MESSAGGIO = "Ciao, vorrei ricevere i vostri avvisi";

// Il bordo bianco intorno al QR, in quadratini (lo standard ne chiede 4)
var CARTELLO_BORDO_QR = 4;


// Prende un elemento della pagina dal suo id
function cartelloPrendi(id) {
  return document.getElementById(id);
}


// Controlla il numero che arriva dall'indirizzo della pagina:
// devono essere solo cifre, da 8 a 15 (con il prefisso, senza il +).
// Restituisce il numero oppure null.
function cartelloNumeroDaIndirizzo(testo) {
  if (testo === null) {
    return null;
  }
  if (/^[0-9]{8,15}$/.test(testo)) {
    return testo;
  }
  return null;
}


// Pulisce il numero scritto a mano nel modulo.
// Toglie spazi, trattini, punti, barre e parentesi.
// "+39..." e "0039..." diventano "39...".
// Un cellulare italiano scritto senza prefisso (3xx, 9 o 10 cifre) prende il 39 davanti,
// e anche un fisso italiano (che inizia con 0).
// Alla fine devono restare da 8 a 15 cifre. Restituisce le cifre oppure null.
function cartelloPulisciNumero(testo) {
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
      // una lettera o un simbolo strano: il numero non va bene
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


// Controlla il nome del negozio: spazi ripuliti, da 1 a 80 caratteri.
// Restituisce il nome oppure null.
function cartelloPulisciNome(testo) {
  if (testo === null) {
    return null;
  }
  var nome = testo.replace(/\s+/g, " ").trim();
  if (nome.length === 0 || nome.length > 80) {
    return null;
  }
  return nome;
}


// Scrive il numero in modo leggibile: "393331234567" diventa "+39 333 123 4567"
function cartelloNumeroLeggibile(cifre) {
  if (cifre.indexOf("39") === 0 && cifre.charAt(2) === "3" && cifre.length >= 11) {
    // cellulare italiano: +39 333 123 4567
    return "+39 " + cifre.substring(2, 5) + " " + cifre.substring(5, 8) + " " + cifre.substring(8);
  }
  if (cifre.indexOf("39") === 0) {
    // fisso italiano: +39 0612345678
    return "+39 " + cifre.substring(2);
  }
  return "+" + cifre;
}


// Il link che il QR apre: la chat del negozio con il messaggio già scritto
function cartelloLinkWhatsApp(numero) {
  return "https://wa.me/" + numero + "?text=" + encodeURIComponent(CARTELLO_MESSAGGIO);
}


// Disegna il QR dentro il contenitore, come disegno SVG.
// Ogni quadratino scuro diventa un pezzetto di un unico "path".
// Si usa solo qr.isDark(riga, colonna): niente pezzi di HTML pronti dalla libreria.
function cartelloDisegnaQR(contenitore, testo) {
  // 0 = la grandezza del QR la sceglie la libreria; "M" = correzione degli errori media
  var qr = qrcode(0, "M");
  qr.addData(testo);
  qr.make();

  var quanti = qr.getModuleCount();
  var lato = quanti + CARTELLO_BORDO_QR * 2;
  var svgNS = "http://www.w3.org/2000/svg";

  var svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "cartello-qr");
  svg.setAttribute("viewBox", "0 0 " + lato + " " + lato);
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Codice QR per scriverci su WhatsApp");

  // fondo bianco, compreso il bordo
  var fondo = document.createElementNS(svgNS, "rect");
  fondo.setAttribute("x", "0");
  fondo.setAttribute("y", "0");
  fondo.setAttribute("width", String(lato));
  fondo.setAttribute("height", String(lato));
  fondo.setAttribute("fill", "#FFFFFF");
  svg.appendChild(fondo);

  // i quadratini scuri: "M colonna riga h1 v1 h-1 z" disegna un quadrato di lato 1
  var disegno = "";
  for (var riga = 0; riga < quanti; riga++) {
    for (var colonna = 0; colonna < quanti; colonna++) {
      if (qr.isDark(riga, colonna)) {
        var x = colonna + CARTELLO_BORDO_QR;
        var y = riga + CARTELLO_BORDO_QR;
        disegno = disegno + "M" + x + " " + y + "h1v1h-1z";
      }
    }
  }
  var quadratini = document.createElementNS(svgNS, "path");
  quadratini.setAttribute("d", disegno);
  quadratini.setAttribute("fill", "#000000");
  svg.appendChild(quadratini);

  // tolgo un eventuale QR vecchio e metto quello nuovo
  while (contenitore.firstChild) {
    contenitore.removeChild(contenitore.firstChild);
  }
  contenitore.appendChild(svg);
}


// Riempie il cartello con nome e numero (già controllati) e lo mostra
function cartelloDisegna(nome, numero) {
  var elementoNome = cartelloPrendi("cartello-nome");
  elementoNome.textContent = nome;

  // se il nome è lungo, le lettere si rimpiccioliscono per stare nella fascia verde
  elementoNome.classList.remove("cartello-nome-lungo");
  elementoNome.classList.remove("cartello-nome-lunghissimo");
  if (nome.length > 50) {
    elementoNome.classList.add("cartello-nome-lunghissimo");
  } else if (nome.length > 26) {
    elementoNome.classList.add("cartello-nome-lungo");
  }

  cartelloPrendi("cartello-numero").textContent = cartelloNumeroLeggibile(numero);

  var link = cartelloLinkWhatsApp(numero);
  var erroreQR = cartelloPrendi("cartello-errore-qr");
  try {
    cartelloDisegnaQR(cartelloPrendi("cartello-qr"), link);
  } catch (errore) {
    console.error("QR non creato:", errore);
    erroreQR.textContent = "Non sono riuscito a creare il codice QR. Ricarica la pagina e riprova.";
    erroreQR.hidden = false;
    cartelloPrendi("cartello-foglio").hidden = true;
    cartelloPrendi("cartello-pronto").hidden = true;
    return;
  }
  erroreQR.hidden = true;

  var linkProva = cartelloPrendi("cartello-link-prova");
  linkProva.href = link;
  linkProva.textContent = link;

  document.title = "Cartello - " + nome;
  cartelloPrendi("cartello-foglio").hidden = false;
  cartelloPrendi("cartello-pronto").hidden = false;
  cartelloPrendi("cartello-modulo").hidden = true;
}


// Mostra o nasconde il messaggio di errore sotto un campo
function cartelloScriviErrore(id, testo) {
  var elemento = cartelloPrendi(id);
  elemento.textContent = testo;
  if (testo === "") {
    elemento.hidden = true;
  } else {
    elemento.hidden = false;
  }
}


// Mostra il modulo per scrivere nome e numero
function cartelloMostraModulo(spiegazione) {
  cartelloPrendi("cartello-spiegazione").textContent = spiegazione;
  cartelloPrendi("cartello-modulo").hidden = false;
  cartelloPrendi("cartello-campo-nome").focus();
}


// Quando si preme "Prepara il cartello" (o Invio in un campo)
function cartelloAlModulo(evento) {
  // la pagina non deve essere inviata da nessuna parte: si fa tutto qui
  evento.preventDefault();

  var nome = cartelloPulisciNome(cartelloPrendi("cartello-campo-nome").value);
  var numero = cartelloPulisciNumero(cartelloPrendi("cartello-campo-numero").value);

  var tuttoBene = true;
  if (nome === null) {
    cartelloScriviErrore("cartello-errore-nome", "Scrivi il nome del negozio (al massimo 80 caratteri).");
    tuttoBene = false;
  } else {
    cartelloScriviErrore("cartello-errore-nome", "");
  }
  if (numero === null) {
    cartelloScriviErrore("cartello-errore-numero", "Il numero non va bene: scrivilo con il prefisso, per esempio +39 333 123 4567.");
    tuttoBene = false;
  } else {
    cartelloScriviErrore("cartello-errore-numero", "");
  }
  if (tuttoBene === false) {
    return;
  }

  // aggiorno l'indirizzo della pagina, così se la ricarichi ritrovi lo stesso cartello
  var indirizzo = "?numero=" + numero + "&nome=" + encodeURIComponent(nome);
  history.replaceState(null, "", indirizzo);

  cartelloDisegna(nome, numero);
}


// "Cambia nome o numero": riapre il modulo con i dati di adesso
function cartelloAlCambia() {
  cartelloMostraModulo("Correggi i dati e premi \"Prepara il cartello\".");
}


// "Stampa"
function cartelloAllaStampa() {
  window.print();
}


// Avvio della pagina
function cartelloAvvia() {
  cartelloPrendi("cartello-modulo").addEventListener("submit", cartelloAlModulo);
  cartelloPrendi("cartello-stampa").addEventListener("click", cartelloAllaStampa);
  cartelloPrendi("cartello-cambia").addEventListener("click", cartelloAlCambia);

  var parametri = new URLSearchParams(window.location.search);
  var nomeScritto = parametri.get("nome");
  var numeroScritto = parametri.get("numero");

  // metto nei campi quello che è arrivato, così si può correggere
  // (value è testo semplice: non può far partire niente)
  if (nomeScritto !== null) {
    cartelloPrendi("cartello-campo-nome").value = nomeScritto.substring(0, 80);
  }
  if (numeroScritto !== null) {
    cartelloPrendi("cartello-campo-numero").value = numeroScritto.substring(0, 25);
  }

  var nome = cartelloPulisciNome(nomeScritto);
  var numero = cartelloNumeroDaIndirizzo(numeroScritto);

  if (nome !== null && numero !== null) {
    cartelloDisegna(nome, numero);
    return;
  }

  if (nomeScritto === null && numeroScritto === null) {
    cartelloMostraModulo("Scrivi il nome del negozio e il numero WhatsApp per preparare il cartello.");
    return;
  }

  // qualcosa è arrivato ma non va bene: lo dico sotto il campo giusto
  if (nome === null) {
    cartelloScriviErrore("cartello-errore-nome", "Il nome del negozio manca o è troppo lungo (al massimo 80 caratteri).");
  }
  if (numero === null) {
    cartelloScriviErrore("cartello-errore-numero", "Il numero manca o non va bene: servono solo cifre con il prefisso, da 8 a 15.");
  }
  cartelloMostraModulo("Controlla i dati del negozio e premi \"Prepara il cartello\".");
}

document.addEventListener("DOMContentLoaded", cartelloAvvia);
