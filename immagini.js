// immagini.js
// Le immagini dei messaggi (volantini, foto delle offerte):
// - scegliere un file, controllarlo e ridisegnarlo prima di caricarlo
//   (così spariscono i dati della foto, come la posizione GPS);
// - mostrarlo nelle anteprime (lo spazio delle immagini è privato);
// - copiarlo negli appunti e aprire WhatsApp nello stesso click;
// - condividerlo o scaricarlo se la copia non si può fare;
// - cancellarlo quando non serve più.

// ---------- Valori fissi ----------
var immaginiGrandezzaMassima = 10 * 1024 * 1024;     // 10 MB per il file scelto
var immaginiCaricamentoMassimo = 2 * 1024 * 1024;    // lo spazio accetta al massimo 2 MB
var immaginiLatoMassimo = 1600;                       // lato lungo dopo il ridisegno
var immaginiQualita = 0.85;                           // qualità del JPEG
var immaginiPuntiMassimi = 60000000;                  // 60 milioni di pixel (le foto dei telefoni stanno sotto)
var immaginiLatoAssurdo = 20000;                      // oltre questo il file è sospetto
var immaginiMemoriaMassima = 15;                      // quante immagini tengo in memoria

// ---------- Memoria ----------
var immaginiMemoriaBlob = {};        // percorso → immagine scaricata (JPEG)
var immaginiMemoriaPng = {};         // percorso → la stessa in PNG, per gli appunti
var immaginiOrdineMemoria = [];      // percorsi in memoria, dal più vecchio
var immaginiScaricamentiInCorso = {};
var immaginiPngInCorso = {};
var immaginiSceltaAttuale = null;    // il campo file nascosto


// ---------- Controlli sul file ----------

// True se i byte a partire da "posizione" sono uguali a quelli attesi
function immaginiInizioUguale(byte, posizione, attesi) {
  if (byte.length < posizione + attesi.length) {
    return false;
  }
  for (var i = 0; i < attesi.length; i++) {
    if (byte[posizione + i] !== attesi[i]) {
      return false;
    }
  }
  return true;
}

// Riconosce il tipo dai primi byte, non dal nome del file.
// Restituisce "jpeg", "png", "webp" oppure null.
function immaginiRiconosciTipo(byte) {
  if (immaginiInizioUguale(byte, 0, [0xFF, 0xD8, 0xFF])) {
    return "jpeg";
  }
  if (immaginiInizioUguale(byte, 0, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) {
    return "png";
  }
  // "RIFF" all'inizio e "WEBP" ai byte 8-11
  if (immaginiInizioUguale(byte, 0, [0x52, 0x49, 0x46, 0x46]) && immaginiInizioUguale(byte, 8, [0x57, 0x45, 0x42, 0x50])) {
    return "webp";
  }
  return null;
}

// Legge larghezza e altezza dall'inizio del file, prima di aprirlo:
// così un file "esagerato" si rifiuta senza bloccare il browser.
// Restituisce { larghezza, altezza } oppure null se non le trova.
function immaginiMisureDallIntestazione(byte, tipo) {
  if (tipo === "png") {
    if (byte.length < 24) {
      return null;
    }
    return { larghezza: immaginiNumero4(byte, 16), altezza: immaginiNumero4(byte, 20) };
  }
  if (tipo === "jpeg") {
    return immaginiMisureJpeg(byte);
  }
  if (tipo === "webp") {
    return immaginiMisureWebp(byte);
  }
  return null;
}

// Un numero di 4 byte scritto "dal più grande" (come nei PNG)
function immaginiNumero4(byte, posizione) {
  return byte[posizione] * 16777216 + byte[posizione + 1] * 65536 + byte[posizione + 2] * 256 + byte[posizione + 3];
}

// Nei JPEG le misure stanno nel blocco "SOF": salto i blocchi finché lo trovo
function immaginiMisureJpeg(byte) {
  var posizione = 2;
  while (posizione + 9 < byte.length) {
    if (byte[posizione] !== 0xFF) {
      return null;
    }
    var segno = byte[posizione + 1];
    if (segno === 0xFF) {
      // byte di riempimento
      posizione = posizione + 1;
      continue;
    }
    if (segno === 0xD8 || segno === 0x01 || (segno >= 0xD0 && segno <= 0xD7)) {
      // segni senza lunghezza
      posizione = posizione + 2;
      continue;
    }
    if (segno === 0xD9 || segno === 0xDA) {
      // fine o inizio dei dati: le misure non c'erano
      return null;
    }
    var eSof = (segno >= 0xC0 && segno <= 0xCF && segno !== 0xC4 && segno !== 0xC8 && segno !== 0xCC);
    if (eSof) {
      return {
        altezza: byte[posizione + 5] * 256 + byte[posizione + 6],
        larghezza: byte[posizione + 7] * 256 + byte[posizione + 8]
      };
    }
    var lunghezza = byte[posizione + 2] * 256 + byte[posizione + 3];
    if (lunghezza < 2) {
      return null;
    }
    posizione = posizione + 2 + lunghezza;
  }
  return null;
}

// Nei WEBP le misure dipendono dal primo blocco: VP8X, "VP8 " o VP8L
function immaginiMisureWebp(byte) {
  if (byte.length < 30) {
    return null;
  }
  var blocco = String.fromCharCode(byte[12], byte[13], byte[14], byte[15]);
  if (blocco === "VP8X") {
    return {
      larghezza: 1 + byte[24] + byte[25] * 256 + byte[26] * 65536,
      altezza: 1 + byte[27] + byte[28] * 256 + byte[29] * 65536
    };
  }
  if (blocco === "VP8 ") {
    return {
      larghezza: (byte[26] + byte[27] * 256) & 0x3FFF,
      altezza: (byte[28] + byte[29] * 256) & 0x3FFF
    };
  }
  if (blocco === "VP8L") {
    var b1 = byte[21];
    var b2 = byte[22];
    var b3 = byte[23];
    var b4 = byte[24];
    return {
      larghezza: 1 + (((b2 & 0x3F) << 8) | b1),
      altezza: 1 + (((b4 & 0x0F) << 10) | (b3 << 2) | ((b2 & 0xC0) >> 6))
    };
  }
  return null;
}

// True se l'immagine ha troppi pixel per essere aperta senza rischi
function immaginiTroppiPunti(larghezza, altezza) {
  if (larghezza > immaginiLatoAssurdo || altezza > immaginiLatoAssurdo) {
    return true;
  }
  return larghezza * altezza > immaginiPuntiMassimi;
}

// Il percorso deve essere "modelli/<id>.jpg" o "avvisi/<id>.jpg"
function immaginiPercorsoValido(percorso) {
  if (typeof percorso !== "string") {
    return false;
  }
  return /^(modelli|avvisi)\/[A-Za-z0-9-]{1,64}\.jpg$/.test(percorso);
}

function immaginiMegabyte(byte) {
  return (byte / 1048576).toFixed(1).replace(".", ",");
}

// Un identificativo casuale per il nome del file
function immaginiNuovoId() {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // riserva per i browser vecchi: 16 byte casuali scritti come un uuid
  var byte = new Uint8Array(16);
  crypto.getRandomValues(byte);
  byte[6] = (byte[6] & 0x0F) | 0x40;
  byte[8] = (byte[8] & 0x3F) | 0x80;
  var testo = "";
  for (var i = 0; i < 16; i++) {
    var pezzo = byte[i].toString(16);
    if (pezzo.length < 2) {
      pezzo = "0" + pezzo;
    }
    testo = testo + pezzo;
    if (i === 3 || i === 5 || i === 7 || i === 9) {
      testo = testo + "-";
    }
  }
  return testo;
}


// ---------- Memoria delle immagini ----------

// Segna che un percorso è stato usato; se sono troppi, dimentica il più vecchio
function immaginiRicorda(percorso) {
  var posizione = immaginiOrdineMemoria.indexOf(percorso);
  if (posizione !== -1) {
    immaginiOrdineMemoria.splice(posizione, 1);
  }
  immaginiOrdineMemoria.push(percorso);
  while (immaginiOrdineMemoria.length > immaginiMemoriaMassima) {
    var vecchio = immaginiOrdineMemoria.shift();
    delete immaginiMemoriaBlob[vecchio];
    delete immaginiMemoriaPng[vecchio];
  }
}

function immaginiDimentica(percorso) {
  delete immaginiMemoriaBlob[percorso];
  delete immaginiMemoriaPng[percorso];
  var posizione = immaginiOrdineMemoria.indexOf(percorso);
  if (posizione !== -1) {
    immaginiOrdineMemoria.splice(posizione, 1);
  }
}

// Scarica un'immagine dallo spazio privato (una volta sola, poi la ricorda)
async function immaginiScarica(percorso) {
  if (!immaginiPercorsoValido(percorso)) {
    return null;
  }
  if (immaginiMemoriaBlob[percorso]) {
    immaginiRicorda(percorso);
    return immaginiMemoriaBlob[percorso];
  }
  if (immaginiScaricamentiInCorso[percorso]) {
    return await immaginiScaricamentiInCorso[percorso];
  }
  var promessa = immaginiScaricaDalDatabase(percorso);
  immaginiScaricamentiInCorso[percorso] = promessa;
  var blob = await promessa;
  delete immaginiScaricamentiInCorso[percorso];
  return blob;
}

async function immaginiScaricaDalDatabase(percorso) {
  try {
    var risposta = await db().storage.from("immagini").download(percorso);
    if (risposta.error || !risposta.data) {
      console.error("Immagine non scaricata:", percorso, risposta.error);
      return null;
    }
    immaginiMemoriaBlob[percorso] = risposta.data;
    immaginiRicorda(percorso);
    return risposta.data;
  } catch (errore) {
    console.error("Immagine non scaricata:", percorso, errore);
    return null;
  }
}


// ---------- Disegno su canvas ----------

// Apre un'immagine per disegnarla. Restituisce { disegno, larghezza, altezza }.
async function immaginiApri(blob) {
  if (typeof createImageBitmap === "function") {
    try {
      // "from-image" gira la foto come l'ha scattata il telefono
      var bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
      return { disegno: bitmap, larghezza: bitmap.width, altezza: bitmap.height };
    } catch (errore) {
      // alcuni browser non conoscono l'opzione: provo con un <img>
    }
  }
  return await immaginiApriConImg(blob);
}

function immaginiApriConImg(blob) {
  return new Promise(function aspettaImmagine(risolvi, rifiuta) {
    var indirizzo = URL.createObjectURL(blob);
    var img = new Image();
    img.addEventListener("load", function immagineAperta() {
      URL.revokeObjectURL(indirizzo);
      risolvi({ disegno: img, larghezza: img.naturalWidth, altezza: img.naturalHeight });
    });
    img.addEventListener("error", function immagineNonAperta() {
      URL.revokeObjectURL(indirizzo);
      rifiuta(new Error("Immagine non leggibile"));
    });
    img.src = indirizzo;
  });
}

function immaginiChiudi(aperta) {
  if (aperta && aperta.disegno && typeof aperta.disegno.close === "function") {
    aperta.disegno.close();
  }
}

// Una tela (canvas) bianca: i PNG trasparenti vengono su fondo bianco
function immaginiNuovaTela(larghezza, altezza) {
  var tela = document.createElement("canvas");
  tela.width = larghezza;
  tela.height = altezza;
  var pennello = tela.getContext("2d");
  pennello.fillStyle = "#FFFFFF";
  pennello.fillRect(0, 0, larghezza, altezza);
  pennello.imageSmoothingEnabled = true;
  pennello.imageSmoothingQuality = "high";
  return tela;
}

// Libera subito la memoria della tela (serve soprattutto sull'iPhone)
function immaginiLiberaTela(tela) {
  tela.width = 0;
  tela.height = 0;
}

// Ridisegna l'immagine con il lato lungo al massimo "latoMassimo".
// Rimpicciolisce a metà alla volta: le scritte dei volantini restano nitide.
function immaginiRidisegna(sorgente, larghezza, altezza, latoMassimo) {
  var scala = 1;
  var latoLungo = Math.max(larghezza, altezza);
  if (latoLungo > latoMassimo) {
    scala = latoMassimo / latoLungo;
  }
  var finaleL = Math.max(1, Math.round(larghezza * scala));
  var finaleA = Math.max(1, Math.round(altezza * scala));

  var attuale = sorgente;
  var attualeL = larghezza;
  var attualeA = altezza;
  var intermedia = null;
  while (attualeL / 2 >= finaleL && attualeA / 2 >= finaleA) {
    var metaL = Math.round(attualeL / 2);
    var metaA = Math.round(attualeA / 2);
    var nuova = immaginiNuovaTela(metaL, metaA);
    nuova.getContext("2d").drawImage(attuale, 0, 0, metaL, metaA);
    if (intermedia) {
      immaginiLiberaTela(intermedia);
    }
    intermedia = nuova;
    attuale = nuova;
    attualeL = metaL;
    attualeA = metaA;
  }
  var finale = immaginiNuovaTela(finaleL, finaleA);
  finale.getContext("2d").drawImage(attuale, 0, 0, finaleL, finaleA);
  if (intermedia) {
    immaginiLiberaTela(intermedia);
  }
  return finale;
}

function immaginiTelaInBlob(tela, tipo, qualita) {
  return new Promise(function aspettaBlob(risolvi) {
    tela.toBlob(function blobPronto(blob) {
      risolvi(blob);
    }, tipo, qualita);
  });
}

// Legge i primi byte di un file
async function immaginiLeggiByte(file, quanti) {
  var pezzo = file.slice(0, quanti);
  var buffer;
  if (typeof pezzo.arrayBuffer === "function") {
    buffer = await pezzo.arrayBuffer();
  } else {
    buffer = await immaginiLeggiConFileReader(pezzo);
  }
  return new Uint8Array(buffer);
}

function immaginiLeggiConFileReader(blob) {
  return new Promise(function aspettaLettura(risolvi, rifiuta) {
    var lettore = new FileReader();
    lettore.addEventListener("load", function letto() {
      risolvi(lettore.result);
    });
    lettore.addEventListener("error", function nonLetto() {
      rifiuta(lettore.error);
    });
    lettore.readAsArrayBuffer(blob);
  });
}


// ---------- Funzioni pubbliche ----------

// Apre la scelta del file; se l'immagine va bene la ridisegna, la carica
// in immagini/<cartella>/<id>.jpg e chiama alCaricata(percorso).
// cartella: "modelli" o "avvisi". Va chiamata dentro un click.
function scegliECaricaImmagine(cartella, alCaricata) {
  if (cartella !== "modelli" && cartella !== "avvisi") {
    console.error("Cartella delle immagini non valida:", cartella);
    return;
  }
  if (immaginiSceltaAttuale) {
    immaginiSceltaAttuale.remove();
    immaginiSceltaAttuale = null;
  }
  var scelta = document.createElement("input");
  scelta.type = "file";
  scelta.accept = "image/jpeg,image/png,image/webp";
  // fuori dallo schermo (non "hidden": qualche telefono vecchio non lo apre)
  scelta.style.position = "fixed";
  scelta.style.left = "-1000px";
  scelta.style.opacity = "0";

  function togliScelta() {
    scelta.remove();
    if (immaginiSceltaAttuale === scelta) {
      immaginiSceltaAttuale = null;
    }
  }

  scelta.addEventListener("change", function fileScelto() {
    var file = null;
    if (scelta.files && scelta.files.length > 0) {
      file = scelta.files[0];
    }
    togliScelta();
    if (file) {
      immaginiPreparaECarica(file, cartella, alCaricata);
    }
  });
  scelta.addEventListener("cancel", togliScelta);
  document.body.appendChild(scelta);
  immaginiSceltaAttuale = scelta;
  scelta.click();
}

async function immaginiPreparaECarica(file, cartella, alCaricata) {
  try {
    // 1. Grandezza
    if (file.size > immaginiGrandezzaMassima) {
      mostraMessaggio("L'immagine è troppo grande (" + immaginiMegabyte(file.size) + " MB): il massimo è 10 MB. Scegline una più leggera.", "errore");
      return;
    }
    // 2. Primi byte: deve essere davvero un JPG, PNG o WEBP
    var inizio = await immaginiLeggiByte(file, 524288);
    var tipo = immaginiRiconosciTipo(inizio);
    if (tipo === null) {
      mostraMessaggio("Questo file non è un'immagine JPG, PNG o WEBP, anche se il nome può farlo sembrare. Scegli una foto o un'immagine salvata.", "errore");
      return;
    }
    var misure = immaginiMisureDallIntestazione(inizio, tipo);
    if (misure !== null && immaginiTroppiPunti(misure.larghezza, misure.altezza)) {
      mostraMessaggio("Questa immagine ha troppi pixel per essere aperta senza rischi. Scegline una più piccola.", "errore");
      return;
    }
    mostraMessaggio("Preparo l'immagine…", "info");

    // 3. Ridisegno: lato lungo al massimo 1600 px, JPEG. Così spariscono
    //    i dati della foto (GPS compreso) e qualunque cosa nascosta nel file.
    var aperta;
    try {
      aperta = await immaginiApri(file);
    } catch (errore) {
      console.error(errore);
      mostraMessaggio("Non riesco ad aprire questa immagine. Prova con un'altra.", "errore");
      return;
    }
    if (immaginiTroppiPunti(aperta.larghezza, aperta.altezza)) {
      immaginiChiudi(aperta);
      mostraMessaggio("Questa immagine ha troppi pixel per essere aperta senza rischi. Scegline una più piccola.", "errore");
      return;
    }
    var tela = immaginiRidisegna(aperta.disegno, aperta.larghezza, aperta.altezza, immaginiLatoMassimo);
    immaginiChiudi(aperta);
    var jpeg = await immaginiTelaInBlob(tela, "image/jpeg", immaginiQualita);
    if (jpeg && jpeg.size > immaginiCaricamentoMassimo) {
      jpeg = await immaginiTelaInBlob(tela, "image/jpeg", 0.7);
    }
    immaginiLiberaTela(tela);
    if (!jpeg || jpeg.size > immaginiCaricamentoMassimo) {
      mostraMessaggio("Non riesco a preparare questa immagine. Prova con un'altra.", "errore");
      return;
    }

    // 4. Carico nello spazio privato, con un nome nuovo e casuale
    var percorso = cartella + "/" + immaginiNuovoId() + ".jpg";
    var risposta = await db().storage.from("immagini").upload(percorso, jpeg, { contentType: "image/jpeg", upsert: false });
    if (controllaErrore(risposta, "Non sono riuscito a caricare l'immagine. Controlla la connessione e riprova.")) {
      return;
    }
    immaginiMemoriaBlob[percorso] = jpeg;
    immaginiRicorda(percorso);
    mostraMessaggio("Immagine pronta ✓", "ok");
    alCaricata(percorso);
  } catch (errore) {
    console.error(errore);
    mostraMessaggio("Qualcosa è andato storto con l'immagine. Riprova.", "errore");
  }
}

// Mette un'immagine dello spazio privato in un <img> (con un indirizzo blob:)
// Se percorso è null, nasconde l'<img>. Restituisce true se l'ha mostrata.
async function mostraImmagine(percorso, elementoImg) {
  if (!elementoImg) {
    return false;
  }
  elementoImg.dataset.percorso = percorso || "";
  if (!percorso) {
    elementoImg.hidden = true;
    elementoImg.removeAttribute("src");
    return false;
  }
  var blob = await immaginiScarica(percorso);
  if (elementoImg.dataset.percorso !== percorso) {
    // nel frattempo è stata scelta un'altra immagine
    return false;
  }
  if (!blob) {
    elementoImg.hidden = true;
    elementoImg.removeAttribute("src");
    mostraMessaggio("Non riesco a mostrare l'immagine del messaggio. Controlla la connessione.", "errore");
    return false;
  }
  var indirizzo = URL.createObjectURL(blob);
  // quando l'immagine è caricata, l'indirizzo blob: non serve più
  function liberaIndirizzo() {
    URL.revokeObjectURL(indirizzo);
    elementoImg.removeEventListener("load", liberaIndirizzo);
    elementoImg.removeEventListener("error", liberaIndirizzo);
  }
  elementoImg.addEventListener("load", liberaIndirizzo);
  elementoImg.addEventListener("error", liberaIndirizzo);
  elementoImg.src = indirizzo;
  elementoImg.hidden = false;
  return true;
}

// Scarica l'immagine e la prepara in PNG (il formato che gli appunti accettano).
// Non dà mai errore: restituisce il PNG oppure null.
async function preparaImmagine(percorso) {
  if (!percorso) {
    return null;
  }
  if (immaginiMemoriaPng[percorso]) {
    return immaginiMemoriaPng[percorso];
  }
  if (immaginiPngInCorso[percorso]) {
    return await immaginiPngInCorso[percorso];
  }
  var promessa = immaginiPreparaPng(percorso);
  immaginiPngInCorso[percorso] = promessa;
  var png = await promessa;
  delete immaginiPngInCorso[percorso];
  return png;
}

async function immaginiPreparaPng(percorso) {
  try {
    var blob = await immaginiScarica(percorso);
    if (!blob) {
      return null;
    }
    var aperta = await immaginiApri(blob);
    var tela = immaginiNuovaTela(aperta.larghezza, aperta.altezza);
    tela.getContext("2d").drawImage(aperta.disegno, 0, 0);
    immaginiChiudi(aperta);
    var png = await immaginiTelaInBlob(tela, "image/png");
    immaginiLiberaTela(tela);
    if (!png) {
      return null;
    }
    immaginiMemoriaPng[percorso] = png;
    immaginiRicorda(percorso);
    return png;
  } catch (errore) {
    console.error("Immagine non preparata:", percorso, errore);
    return null;
  }
}

// Nello stesso click: copia l'immagine negli appunti (se c'è) e apre la chat.
// Restituisce una promessa con { aperta, copiata }.
// ATTENZIONE per chi la chiama: niente "await" prima di chiamarla,
// altrimenti il browser non considera più il click e blocca tutto.
async function copiaImmagineEApriChat(percorso, telefono, testo) {
  var esito = { aperta: false, copiata: false };
  if (linkWhatsApp(telefono, testo) === null) {
    mostraMessaggio("Il numero di telefono non va bene, quindi WhatsApp non si apre. Correggilo nella scheda Clienti.", "errore");
    return esito;
  }
  // 1. la copia parte subito (dentro il click),
  var scrittura = null;
  if (percorso) {
    scrittura = immaginiScriviNegliAppunti(percorso);
  }
  // 2. e subito dopo si apre WhatsApp, sempre dentro il click
  esito.aperta = (apriWhatsApp(telefono, testo) !== false);
  if (!esito.aperta) {
    mostraMessaggio("WhatsApp non si è aperto. Riprova.", "errore");
  }
  if (scrittura === null) {
    return esito;
  }
  // 3. aspetto la fine della copia
  esito.copiata = await scrittura;
  if (esito.copiata) {
    if (eTelefono()) {
      mostraMessaggio("Immagine copiata: nella chat tieni premuto nella casella → Incolla, poi Invia.", "ok");
    } else {
      mostraMessaggio("Immagine copiata: nella chat premi Ctrl+V, poi Invio.", "ok");
    }
  } else {
    immaginiProponiAlternativa(percorso);
  }
  return esito;
}

// Avvia la copia negli appunti. Va chiamata dentro il click, senza await prima.
// La promessa dentro ClipboardItem è il modo che funziona anche su Safari.
function immaginiScriviNegliAppunti(percorso) {
  if (!navigator.clipboard || typeof navigator.clipboard.write !== "function" || typeof ClipboardItem === "undefined") {
    return Promise.resolve(false);
  }
  var promessaPng = immaginiPngPerAppunti(percorso);
  // se la promessa fallisce la gestisce clipboard.write: questo evita
  // l'errore "promessa non gestita" nella console
  promessaPng.catch(immaginiIgnora);
  var scrittura;
  try {
    var elemento = new ClipboardItem({ "image/png": promessaPng });
    scrittura = navigator.clipboard.write([elemento]);
  } catch (errore) {
    console.error("Copia dell'immagine non riuscita:", errore);
    return Promise.resolve(false);
  }
  return immaginiAspettaScrittura(scrittura);
}

async function immaginiPngPerAppunti(percorso) {
  var png = await preparaImmagine(percorso);
  if (!png) {
    throw new Error("Immagine non disponibile");
  }
  return png;
}

async function immaginiAspettaScrittura(scrittura) {
  try {
    await scrittura;
    return true;
  } catch (errore) {
    console.error("Copia dell'immagine non riuscita:", errore);
    return false;
  }
}

function immaginiIgnora() {
}

// Se la copia non riesce: riquadro con "Condividi" (telefono) e "Scarica".
// Va dentro la finestra se è aperta, altrimenti tra i messaggi dell'app.
function immaginiProponiAlternativa(percorso) {
  var riquadro = crea("div", "riquadro-attenzione");
  riquadro.appendChild(crea("p", "", "L'immagine non si è copiata da sola. Sul telefono premi «Condividi» → WhatsApp → scegli il cliente. Sul PC premi «Scarica» e trascina il file nella chat."));
  var riga = crea("div", "riga-bottoni");
  if (navigator.share && navigator.canShare) {
    riga.appendChild(creaBottone("📤 Condividi l'immagine", "bottone-secondario bottone-piccolo", function condividi() {
      condividiImmagine(percorso, null);
    }));
  }
  riga.appendChild(creaBottone("⬇️ Scarica l'immagine", "bottone-secondario bottone-piccolo", function scarica() {
    immaginiScaricaFile(percorso);
  }));
  riga.appendChild(creaBottone("Chiudi", "bottone-secondario bottone-piccolo", function chiudi() {
    riquadro.remove();
  }));
  riquadro.appendChild(riga);

  var corpoFinestra = null;
  if (finestraAperta()) {
    corpoFinestra = document.getElementById("finestra-corpo");
  }
  if (corpoFinestra) {
    corpoFinestra.insertBefore(riquadro, corpoFinestra.firstChild);
    return;
  }
  var zona = document.getElementById("messaggi-app");
  if (zona) {
    riquadro.className = "riquadro-attenzione messaggio-con-azioni";
    zona.appendChild(riquadro);
    setTimeout(function togliRiquadro() {
      riquadro.remove();
    }, 60000);
  } else {
    mostraMessaggio("L'immagine non si è copiata: incollala a mano nella chat.", "errore");
  }
}

// Scarica il file dell'immagine sul dispositivo
async function immaginiScaricaFile(percorso) {
  var blob = await immaginiScarica(percorso);
  if (!blob) {
    mostraMessaggio("Non riesco a scaricare l'immagine. Controlla la connessione e riprova.", "errore");
    return;
  }
  var indirizzo = URL.createObjectURL(blob);
  var link = crea("a", "");
  link.href = indirizzo;
  link.download = "immagine-" + oggiTestoISO() + ".jpg";
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function liberaIndirizzo() {
    URL.revokeObjectURL(indirizzo);
  }, 10000);
}

// Apre il "Condividi" del telefono con l'immagine (e il testo, se c'è).
// Restituisce true se la condivisione è partita.
async function condividiImmagine(percorso, testo) {
  if (!navigator.share || !navigator.canShare) {
    mostraMessaggio("Questo dispositivo non permette di condividere l'immagine. Usa «Scarica l'immagine».", "info");
    return false;
  }
  // se l'ho già in memoria la uso subito: il telefono vuole il click "fresco"
  var blob = immaginiMemoriaBlob[percorso];
  if (!blob) {
    blob = await immaginiScarica(percorso);
  }
  if (!blob) {
    mostraMessaggio("Non riesco a scaricare l'immagine. Controlla la connessione e riprova.", "errore");
    return false;
  }
  var file = new File([blob], "immagine.jpg", { type: "image/jpeg" });
  var dati = { files: [file] };
  if (testo) {
    dati.text = testo;
  }
  if (!navigator.canShare(dati)) {
    dati = { files: [file] };
    if (!navigator.canShare(dati)) {
      mostraMessaggio("Questo dispositivo non permette di condividere l'immagine. Usa «Scarica l'immagine».", "info");
      return false;
    }
  }
  try {
    await navigator.share(dati);
    return true;
  } catch (errore) {
    if (errore && errore.name === "AbortError") {
      // ha chiuso lei il Condividi
      return false;
    }
    console.error(errore);
    mostraMessaggio("La condivisione non è partita. Premi di nuovo «Condividi».", "errore");
    return false;
  }
}

// Toglie un file dallo spazio delle immagini. Restituisce true se ci è riuscita.
// Se non ci riesce non disturba la proprietaria: il file occupa solo un po' di spazio.
async function eliminaImmagine(percorso) {
  if (!percorso) {
    return true;
  }
  if (!immaginiPercorsoValido(percorso)) {
    console.error("Percorso dell'immagine non valido:", percorso);
    return false;
  }
  immaginiDimentica(percorso);
  try {
    var risposta = await db().storage.from("immagini").remove([percorso]);
    if (risposta.error) {
      console.error("Immagine non cancellata:", percorso, risposta.error);
      return false;
    }
    return true;
  } catch (errore) {
    console.error("Immagine non cancellata:", percorso, errore);
    return false;
  }
}
