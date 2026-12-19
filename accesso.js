// =====================================================================
// Parafarmacia: accesso e avvio dell'app
// ---------------------------------------------------------------------
// Come si entra:
//   1. email e password;
//   2. il codice a 6 cifre dell'app Authenticator (Google o Microsoft).
//      La prima volta l'app mostra il QR da inquadrare per attivarla;
//   3. il database controlla che l'account sia nello staff.
// Senza il codice il database non mostra niente (regola aal2 in database.sql).
// Le funzioni interne di questo file iniziano tutte con "accesso".
// Questo file va caricato per ultimo: in fondo fa partire avviaApp.
// =====================================================================

var accessoInRecupero = false;      // true se lei è arrivata dal link "password dimenticata"
var accessoGiro = 0;                // ogni passaggio nuovo annulla quelli vecchi ancora in corso
var accessoStoRicaricando = false;
var accessoChiaveMessaggio = "parafarmacia_messaggio_accesso";


// ---------- Avvio ----------

async function avviaApp() {
  // 1. Contro il "clickjacking": dentro un'altra pagina (iframe) l'app resta nascosta
  try {
    if (window.top !== window.self) {
      return;
    }
  } catch (errore) {
    return;
  }
  document.body.classList.remove("non-verificato");

  accessoMostraAttesa("Un attimo...");

  if (typeof CONFIGURAZIONE === "undefined") {
    accessoMostraErroreGrave("Manca il file configurazione.js: l'app non sa dove trovare i dati.");
    return;
  }
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    accessoMostraErroreGrave("Non riesco a caricare la libreria per l'accesso. Controlla la connessione a internet e ricarica la pagina.");
    return;
  }

  // Un link dell'email scaduto o sbagliato torna con un errore nell'indirizzo
  var messaggioIniziale = "";
  if (location.hash.indexOf("error_description=") >= 0 || location.search.indexOf("error_description=") >= 0) {
    messaggioIniziale = "Il link dell'email non è valido o è scaduto: chiedine uno nuovo con «Password dimenticata?».";
    history.replaceState(null, "", location.pathname);
  }
  // Il link "password dimenticata" torna con type=recovery
  if (location.hash.indexOf("type=recovery") >= 0) {
    accessoInRecupero = true;
  }
  // Un messaggio lasciato prima di ricaricare la pagina (per esempio dopo "Esci")
  try {
    var lasciato = sessionStorage.getItem(accessoChiaveMessaggio);
    if (lasciato) {
      messaggioIniziale = lasciato;
      sessionStorage.removeItem(accessoChiaveMessaggio);
    }
  } catch (errore) {
    // niente da fare
  }

  // 2. Il client di Supabase
  STATO.client = window.supabase.createClient(CONFIGURAZIONE.indirizzoSupabase, CONFIGURAZIONE.chiavePubblica, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  STATO.client.auth.onAuthStateChange(accessoCambioSessione);

  // 3-7. Sessione, codice, staff, poi dentro
  await accessoProsegui(messaggioIniziale);
}

// La libreria avvisa qui di ogni accesso, uscita o recupero della password.
// Qui non si chiama altro di Supabase direttamente (si bloccherebbe):
// si rimanda con setTimeout.
function accessoCambioSessione(evento, sessione) {
  if (sessione && sessione.user) {
    STATO.utente = sessione.user;
  }
  if (evento === "PASSWORD_RECOVERY") {
    accessoInRecupero = true;
    setTimeout(accessoProsegui, 0);
  }
  if (evento === "SIGNED_OUT") {
    // anche quando l'uscita arriva da un'altra scheda o da un altro dispositivo
    setTimeout(accessoUscitaDaFuori, 0);
  }
}

// Se l'uscita l'ha già gestita esci() (STATO.utente è già vuoto), non serve altro
function accessoUscitaDaFuori() {
  if (STATO.utente === null) {
    return;
  }
  accessoDopoUscita("");
}

// Decide quale passo mostrare guardando la sessione
async function accessoProsegui(messaggio) {
  accessoGiro = accessoGiro + 1;
  var questoGiro = accessoGiro;
  var testoMessaggio = "";
  if (typeof messaggio === "string") {
    testoMessaggio = messaggio;
  }

  var letta = null;
  try {
    letta = await db().auth.getSession();
  } catch (errore) {
    letta = { data: { session: null }, error: errore };
  }
  if (questoGiro !== accessoGiro) {
    return;
  }
  if (letta.error) {
    console.error(letta.error);
    if (accessoErroreDiRete(letta.error)) {
      accessoMostraErrore(accessoErroreInItaliano(letta.error));
      return;
    }
  }
  var sessione = null;
  if (letta.data && letta.data.session) {
    sessione = letta.data.session;
  }
  if (!sessione) {
    STATO.utente = null;
    accessoMostraAccesso(testoMessaggio);
    return;
  }
  STATO.utente = sessione.user;

  var livello = await db().auth.mfa.getAuthenticatorAssuranceLevel();
  if (questoGiro !== accessoGiro) {
    return;
  }
  if (livello.error) {
    console.error(livello.error);
    accessoMostraErrore(accessoErroreInItaliano(livello.error));
    return;
  }

  if (livello.data.currentLevel !== "aal2") {
    // ha già l'Authenticator: chiede il codice (anche prima della nuova password)
    if (livello.data.nextLevel === "aal2") {
      await accessoMostraCodice();
      return;
    }
    // senza Authenticator: prima la nuova password (se è arrivata dal link), poi l'attivazione
    if (accessoInRecupero) {
      accessoMostraNuovaPassword();
      return;
    }
    await accessoMostraAttivazione();
    return;
  }

  if (accessoInRecupero) {
    accessoMostraNuovaPassword();
    return;
  }
  await accessoControllaStaff();
}

// 6. L'account è nello staff?
async function accessoControllaStaff() {
  var questoGiro = accessoGiro;
  accessoMostraAttesa("Controllo l'account...");
  var risposta = await db().rpc("sono_staff");
  if (questoGiro !== accessoGiro) {
    return;
  }
  if (risposta.error) {
    console.error(risposta.error);
    accessoMostraErrore("Non riesco a controllare l'account. " + accessoErroreInItaliano(risposta.error));
    return;
  }
  if (risposta.data !== true) {
    var contenitore = accessoContenitore();
    contenitore.appendChild(crea("h2", "sezione-titolo", "Questo account non può usare l'app"));
    contenitore.appendChild(crea("p", "riquadro-attenzione",
      "Se è un account nuovo, chiedi a chi ha preparato l'app di abilitarlo."));
    var riga = crea("div", "riga-bottoni");
    riga.appendChild(creaBottone("Esci", "bottone-principale", esci));
    contenitore.appendChild(riga);
    return;
  }
  await entraNellApp();
}

// 7. Dentro l'app
async function entraNellApp() {
  var schermata = document.getElementById("schermata-accesso");
  svuota(document.getElementById("accesso-contenuto"));
  schermata.hidden = true;
  document.getElementById("app").hidden = false;
  await caricaDatiComuni();
  // Se c'era una coda di avvisi aperta (per esempio sul telefono WhatsApp ha
  // fatto ricaricare la pagina) si torna lì, così lei riprende dal punto giusto
  var codaAperta = null;
  try {
    codaAperta = window.sessionStorage.getItem("avvisi-coda-aperta");
  } catch (errore) {
    codaAperta = null;
  }
  if (codaAperta) {
    STATO.schedaAttuale = "avvisi";
  }
  // di solito "ordini"; dopo un aggiornamento dell'app, la scheda dove era
  // (i controlli periodici li collega comune.js: partono quando #app è visibile)
  mostraScheda(STATO.schedaAttuale);
}


// ---------- Uscire ----------

// Esce solo da questo dispositivo
async function esci() {
  try {
    var risposta = await db().auth.signOut({ scope: "local" });
    if (risposta && risposta.error) {
      console.error(risposta.error);
    }
  } catch (errore) {
    console.error(errore);
  }
  accessoDopoUscita("Sei uscita da questo dispositivo. Per rientrare servono email, password e codice.");
}

// Esce da tutti i dispositivi (se si perde il telefono). Restituisce true se ci riesce.
async function esciDaTuttiIDispositivi() {
  var risposta = null;
  try {
    risposta = await db().auth.signOut({ scope: "global" });
  } catch (errore) {
    risposta = { error: errore };
  }
  if (risposta && risposta.error) {
    console.error(risposta.error);
    mostraMessaggio("Non sono riuscita a uscire da tutti i dispositivi. " + accessoErroreInItaliano(risposta.error), "errore");
    return false;
  }
  accessoDopoUscita("Sei uscita da tutti i dispositivi. Sugli altri l'app si chiude da sola entro un'ora al massimo.");
  return true;
}

// Dopo l'uscita: se lei era dentro l'app ricarico la pagina, così sparisce
// tutto quello che l'app teneva in memoria (dati dei clienti, immagini...).
// Altrimenti torno solo al modulo di accesso.
function accessoDopoUscita(messaggio) {
  var testo = "";
  if (typeof messaggio === "string") {
    testo = messaggio;
  }
  accessoGiro = accessoGiro + 1;
  accessoInRecupero = false;
  var app = document.getElementById("app");
  var eraDentro = app && !app.hidden;

  STATO.utente = null;
  STATO.impostazioni = null;
  STATO.tipi = [];
  STATO.modelli = [];
  STATO.schedaAttuale = "ordini";
  if (finestraAperta()) {
    chiudiFinestra();
  }
  if (app) {
    app.hidden = true;
  }
  var schede = ["ordini", "clienti", "avvisi", "impostazioni"];
  for (var i = 0; i < schede.length; i++) {
    svuota(document.getElementById("scheda-" + schede[i]));
  }

  if (eraDentro || accessoStoRicaricando) {
    if (accessoStoRicaricando) {
      return;
    }
    accessoStoRicaricando = true;
    if (testo === "") {
      testo = "Sei fuori dall'app: per rientrare servono email, password e codice.";
    }
    try {
      sessionStorage.setItem(accessoChiaveMessaggio, testo);
    } catch (errore) {
      // niente da fare
    }
    location.replace(location.pathname);
    return;
  }
  accessoMostraAccesso(testo);
}


// ---------- Pezzi della schermata di accesso ----------

// Mostra la schermata di accesso, nasconde l'app e restituisce #accesso-contenuto vuoto
function accessoContenitore() {
  var app = document.getElementById("app");
  if (app) {
    app.hidden = true;
  }
  document.getElementById("schermata-accesso").hidden = false;
  var contenitore = document.getElementById("accesso-contenuto");
  svuota(contenitore);
  return contenitore;
}

function accessoMostraAttesa(testo) {
  var contenitore = accessoContenitore();
  contenitore.appendChild(crea("p", "riquadro-info", testo));
}

// Un errore che si può riprovare (per esempio la rete)
function accessoMostraErrore(testo) {
  var contenitore = accessoContenitore();
  contenitore.appendChild(crea("p", "riquadro-errore", testo));
  var riga = crea("div", "riga-bottoni");
  riga.appendChild(creaBottone("Riprova", "bottone-principale", accessoProsegui));
  riga.appendChild(creaBottone("Esci", "bottone-secondario", esci));
  contenitore.appendChild(riga);
}

// Un errore per cui serve ricaricare la pagina (manca la libreria o la configurazione)
function accessoMostraErroreGrave(testo) {
  var contenitore = accessoContenitore();
  contenitore.appendChild(crea("p", "riquadro-errore", testo));
  var riga = crea("div", "riga-bottoni");
  riga.appendChild(creaBottone("Ricarica la pagina", "bottone-principale", accessoRicarica));
  contenitore.appendChild(riga);
}

function accessoRicarica() {
  location.reload();
}

// Un modulo che non viene mai spedito dal browser: Invio chiama "alManda"
function accessoCreaModulo(alManda) {
  var modulo = crea("form", "modulo");
  modulo.method = "post";
  modulo.noValidate = true;
  modulo.addEventListener("submit", function mandaModulo(evento) {
    evento.preventDefault();
    alManda();
  });
  return modulo;
}

// Il bottone che manda il modulo
function accessoCreaBottoneInvio(testo) {
  var bottone = crea("button", "bottone bottone-principale", testo);
  bottone.type = "submit";
  return bottone;
}

// Il campo per il codice a 6 cifre
function accessoCreaCampoCodice() {
  var campo = creaCampo("Codice di 6 cifre", "text", "", "");
  campo.input.inputMode = "numeric";
  campo.input.autocomplete = "one-time-code";
  campo.input.maxLength = 6;
  campo.input.pattern = "[0-9]*";
  campo.input.addEventListener("input", function soloCifre() {
    var cifre = campo.input.value.replace(/[^0-9]/g, "").substring(0, 6);
    if (cifre !== campo.input.value) {
      campo.input.value = cifre;
    }
  });
  return campo;
}

// Lascia solo le cifre del codice scritto
function accessoCodiceScritto(input) {
  return input.value.replace(/[^0-9]/g, "");
}


// ---------- Email e password ----------

function accessoMostraAccesso(messaggio) {
  var contenitore = accessoContenitore();
  contenitore.appendChild(crea("h2", "sezione-titolo", "Entra"));

  var errore = crea("p", "campo-errore");
  errore.setAttribute("role", "alert");
  var modulo = accessoCreaModulo(accessoEntra);
  var email = creaCampo("Email", "email", "", "");
  email.input.autocomplete = "username";
  email.input.id = "accesso-email";
  var password = creaCampo("Password", "password", "", "");
  password.input.autocomplete = "current-password";
  password.input.id = "accesso-password";
  modulo.appendChild(email.contenitore);
  modulo.appendChild(password.contenitore);
  modulo.appendChild(errore);
  var riga = crea("div", "riga-bottoni");
  var bottoneEntra = accessoCreaBottoneInvio("Entra");
  bottoneEntra.id = "accesso-entra";
  riga.appendChild(bottoneEntra);
  modulo.appendChild(riga);
  contenitore.appendChild(modulo);

  var riga2 = crea("div", "riga-bottoni");
  riga2.appendChild(creaBottone("Password dimenticata?", "bottone-secondario", accessoPasswordDimenticata));
  contenitore.appendChild(riga2);

  if (messaggio) {
    contenitore.insertBefore(crea("p", "riquadro-info", messaggio), contenitore.firstChild.nextSibling);
  }
  email.input.focus();
}

// Mostra un errore sotto i campi del modulo
function accessoScriviErrore(testo) {
  var errori = document.querySelectorAll("#accesso-contenuto .campo-errore");
  if (errori.length > 0) {
    errori[0].textContent = testo;
  } else if (testo) {
    mostraMessaggio(testo, "errore");
  }
}

function accessoEmailValida(email) {
  var chiocciola = email.indexOf("@");
  if (chiocciola <= 0 || chiocciola !== email.lastIndexOf("@") || email.indexOf(" ") >= 0) {
    return false;
  }
  var ultimoPunto = email.lastIndexOf(".");
  return ultimoPunto > chiocciola + 1 && ultimoPunto < email.length - 1;
}

async function accessoEntra() {
  var campoEmail = document.getElementById("accesso-email");
  var campoPassword = document.getElementById("accesso-password");
  var bottone = document.getElementById("accesso-entra");
  var email = campoEmail.value.trim();
  if (!accessoEmailValida(email)) {
    accessoScriviErrore("Scrivi la tua email.");
    campoEmail.focus();
    return;
  }
  if (campoPassword.value === "") {
    accessoScriviErrore("Scrivi la password.");
    campoPassword.focus();
    return;
  }
  if (bottone.disabled) {
    return;
  }
  bottone.disabled = true;
  accessoScriviErrore("Un attimo...");
  var risposta = null;
  try {
    risposta = await db().auth.signInWithPassword({ email: email, password: campoPassword.value });
  } catch (errore) {
    risposta = { error: errore };
  }
  bottone.disabled = false;
  if (risposta.error) {
    console.error(risposta.error);
    campoPassword.value = "";
    accessoScriviErrore(accessoErroreInItaliano(risposta.error));
    campoPassword.focus();
    return;
  }
  campoPassword.value = "";
  await accessoProsegui();
}

async function accessoPasswordDimenticata() {
  var campoEmail = document.getElementById("accesso-email");
  var email = "";
  if (campoEmail) {
    email = campoEmail.value.trim();
  }
  if (!accessoEmailValida(email)) {
    accessoScriviErrore("Scrivi prima la tua email qui sopra, poi tocca «Password dimenticata?».");
    if (campoEmail) {
      campoEmail.focus();
    }
    return;
  }
  accessoScriviErrore("Un attimo...");
  var risposta = null;
  try {
    risposta = await db().auth.resetPasswordForEmail(email, { redirectTo: CONFIGURAZIONE.indirizzoSito });
  } catch (errore) {
    risposta = { error: errore };
  }
  if (risposta.error) {
    console.error(risposta.error);
    accessoScriviErrore(accessoErroreInItaliano(risposta.error));
    return;
  }
  accessoScriviErrore("");
  mostraMessaggio("Se l'email è giusta, ti arriva un link per scegliere una nuova password. Guarda anche nello spam.", "ok");
}


// ---------- Codice a 6 cifre (Authenticator già attivo) ----------

async function accessoMostraCodice() {
  var questoGiro = accessoGiro;
  accessoMostraAttesa("Un attimo...");
  var fattori = await db().auth.mfa.listFactors();
  if (questoGiro !== accessoGiro) {
    return;
  }
  if (fattori.error) {
    console.error(fattori.error);
    accessoMostraErrore(accessoErroreInItaliano(fattori.error));
    return;
  }
  // data.totp contiene solo i fattori già verificati
  if (!fattori.data.totp || fattori.data.totp.length === 0) {
    await accessoMostraAttivazione();
    return;
  }
  var idFattore = fattori.data.totp[0].id;

  var contenitore = accessoContenitore();
  if (accessoInRecupero) {
    contenitore.appendChild(crea("h2", "sezione-titolo", "Nuova password: prima il codice"));
    contenitore.appendChild(crea("p", "riquadro-info",
      "Apri l'app Authenticator sul telefono e scrivi il codice di 6 cifre. Poi scegli la nuova password."));
  } else {
    contenitore.appendChild(crea("h2", "sezione-titolo", "Codice di verifica"));
    contenitore.appendChild(crea("p", "riquadro-info",
      "Apri l'app Authenticator sul telefono e scrivi il codice di 6 cifre che vedi adesso."));
  }

  var campo = accessoCreaCampoCodice();
  var errore = crea("p", "campo-errore");
  errore.setAttribute("role", "alert");
  var bottone = accessoCreaBottoneInvio("Conferma");
  var modulo = accessoCreaModulo(function mandaCodice() {
    accessoVerificaCodice(idFattore, campo.input, bottone);
  });
  modulo.appendChild(campo.contenitore);
  modulo.appendChild(errore);
  var riga = crea("div", "riga-bottoni");
  riga.appendChild(bottone);
  riga.appendChild(creaBottone("Esci", "bottone-secondario", esci));
  modulo.appendChild(riga);
  contenitore.appendChild(modulo);

  contenitore.appendChild(crea("p", "campo-aiuto",
    "Se il codice risulta sbagliato, controlla che l'ora del telefono sia impostata in automatico. " +
    "Hai perso il telefono con l'app Authenticator? Serve chi ha preparato l'app: può togliere la verifica dal pannello di Supabase."));
  campo.input.focus();
}

// Controlla il codice: se è giusto la sessione passa ad aal2 e si va avanti
async function accessoVerificaCodice(idFattore, input, bottone) {
  var codice = accessoCodiceScritto(input);
  if (codice.length !== 6) {
    accessoScriviErrore("Il codice ha 6 cifre.");
    input.focus();
    return;
  }
  if (bottone.disabled) {
    return;
  }
  bottone.disabled = true;
  accessoScriviErrore("Controllo il codice...");
  var risposta = null;
  try {
    risposta = await db().auth.mfa.challengeAndVerify({ factorId: idFattore, code: codice });
  } catch (errore) {
    risposta = { error: errore };
  }
  bottone.disabled = false;
  if (risposta.error) {
    console.error(risposta.error);
    input.value = "";
    accessoScriviErrore(accessoErroreInItaliano(risposta.error));
    input.focus();
    return;
  }
  await accessoProsegui();
}


// ---------- Attivazione dell'Authenticator (la prima volta) ----------

async function accessoMostraAttivazione() {
  var questoGiro = accessoGiro;
  accessoMostraAttesa("Preparo il codice da inquadrare...");

  // Toglie i tentativi di attivazione lasciati a metà (fattori non verificati)
  var fattori = await db().auth.mfa.listFactors();
  if (questoGiro !== accessoGiro) {
    return;
  }
  if (fattori.error) {
    console.error(fattori.error);
    accessoMostraErrore(accessoErroreInItaliano(fattori.error));
    return;
  }
  var tutti = [];
  if (fattori.data && fattori.data.all) {
    tutti = fattori.data.all;
  }
  for (var i = 0; i < tutti.length; i++) {
    if (tutti[i].factor_type === "totp" && tutti[i].status !== "verified") {
      var tolto = await db().auth.mfa.unenroll({ factorId: tutti[i].id });
      if (tolto.error) {
        console.error(tolto.error);
      }
    }
  }
  if (questoGiro !== accessoGiro) {
    return;
  }

  var risposta = await db().auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Authenticator " + Date.now()
  });
  if (questoGiro !== accessoGiro) {
    return;
  }
  if (risposta.error) {
    console.error(risposta.error);
    accessoMostraErrore(accessoErroreInItaliano(risposta.error));
    return;
  }
  var idFattore = risposta.data.id;
  var segreto = "";
  var uri = "";
  var qr = "";
  if (risposta.data.totp) {
    segreto = String(risposta.data.totp.secret || "");
    uri = String(risposta.data.totp.uri || "");
    qr = accessoIndirizzoQR(risposta.data.totp.qr_code);
  }

  var contenitore = accessoContenitore();
  contenitore.appendChild(crea("h2", "sezione-titolo", "Attiva la verifica in due passaggi"));
  contenitore.appendChild(crea("p", "riquadro-info",
    "Serve una volta sola. Scarica sul telefono Google Authenticator o Microsoft Authenticator, " +
    "tocca «+» e inquadra il QR qui sotto, poi scrivi il codice di 6 cifre che compare nell'app."));

  if (qr !== "") {
    var immagine = crea("img", "accesso-qr");
    immagine.src = qr;
    immagine.alt = "QR da inquadrare con l'app Authenticator";
    immagine.width = 200;
    immagine.height = 200;
    contenitore.appendChild(immagine);
  }

  // Sul telefono non si può inquadrare il proprio schermo: c'è il bottone che apre l'app
  if (eTelefono() && uri.indexOf("otpauth://totp/") === 0) {
    var rigaApp = crea("div", "riga-bottoni");
    rigaApp.appendChild(creaBottone("Aggiungi all'app Authenticator", "bottone-secondario", function apriAuthenticator() {
      window.location.href = uri;
    }));
    contenitore.appendChild(rigaApp);
  }

  if (segreto !== "") {
    contenitore.appendChild(crea("p", "campo-aiuto", "Non riesci a inquadrare il QR? Nell'app scegli «Inserisci una chiave» e scrivi questo codice:"));
    contenitore.appendChild(crea("code", "accesso-segreto", accessoSegretoAGruppi(segreto)));
    var rigaCopia = crea("div", "riga-bottoni");
    rigaCopia.appendChild(creaBottone("Copia il codice", "bottone-secondario bottone-piccolo", function copiaSegreto() {
      accessoCopiaTesto(segreto);
    }));
    contenitore.appendChild(rigaCopia);
  }

  var campo = accessoCreaCampoCodice();
  var errore = crea("p", "campo-errore");
  errore.setAttribute("role", "alert");
  var bottone = accessoCreaBottoneInvio("Attiva");
  var modulo = accessoCreaModulo(function mandaAttivazione() {
    accessoVerificaCodice(idFattore, campo.input, bottone);
  });
  modulo.appendChild(campo.contenitore);
  modulo.appendChild(errore);
  var riga = crea("div", "riga-bottoni");
  riga.appendChild(bottone);
  riga.appendChild(creaBottone("Esci", "bottone-secondario", esci));
  modulo.appendChild(riga);
  contenitore.appendChild(modulo);
}

// Supabase dà il QR come "data:image/svg+xml;utf-8,<svg ...>" con l'SVG non codificato:
// un "#" dentro l'SVG lo romperebbe, quindi lo ricodifico. Va solo in <img src>,
// dove un SVG non può far partire codice.
function accessoIndirizzoQR(qr) {
  if (typeof qr !== "string" || qr === "") {
    return "";
  }
  var inizio = "data:image/svg+xml";
  if (qr.indexOf(inizio) !== 0) {
    if (qr.indexOf("<svg") === 0 || qr.indexOf("<?xml") === 0) {
      return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(qr);
    }
    return "";
  }
  var virgola = qr.indexOf(",");
  if (virgola < 0) {
    return "";
  }
  var intestazione = qr.substring(0, virgola);
  var contenuto = qr.substring(virgola + 1);
  if (intestazione.indexOf(";base64") >= 0) {
    return qr;
  }
  if (contenuto.indexOf("<") >= 0) {
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(contenuto);
  }
  return qr;
}

// "JBSWY3DPEHPK3PXP" diventa "JBSW Y3DP EHPK 3PXP" (più facile da copiare a mano)
function accessoSegretoAGruppi(segreto) {
  var risultato = "";
  for (var i = 0; i < segreto.length; i++) {
    if (i > 0 && i % 4 === 0) {
      risultato = risultato + " ";
    }
    risultato = risultato + segreto.charAt(i);
  }
  return risultato;
}

async function accessoCopiaTesto(testo) {
  try {
    await navigator.clipboard.writeText(testo);
    mostraMessaggio("Codice copiato: incollalo nell'app Authenticator", "ok");
  } catch (errore) {
    mostraMessaggio("Non riesco a copiarlo: scrivilo a mano", "errore");
  }
}


// ---------- Nuova password (dal link "password dimenticata") ----------

function accessoMostraNuovaPassword() {
  var contenitore = accessoContenitore();
  contenitore.appendChild(crea("h2", "sezione-titolo", "Scegli la nuova password"));

  var prima = creaCampo("Nuova password", "password", "", "Almeno 12 caratteri. Più è lunga, meglio è.");
  prima.input.autocomplete = "new-password";
  var seconda = creaCampo("Scrivila di nuovo", "password", "", "");
  seconda.input.autocomplete = "new-password";
  var mostra = crea("label", "casella");
  var spunta = crea("input");
  spunta.type = "checkbox";
  spunta.addEventListener("change", function mostraPassword() {
    var tipo = "password";
    if (spunta.checked) {
      tipo = "text";
    }
    prima.input.type = tipo;
    seconda.input.type = tipo;
  });
  mostra.appendChild(spunta);
  mostra.appendChild(document.createTextNode(" Mostra le password"));

  var errore = crea("p", "campo-errore");
  errore.setAttribute("role", "alert");
  var bottone = accessoCreaBottoneInvio("Salva la nuova password");
  var modulo = accessoCreaModulo(function mandaPassword() {
    accessoSalvaNuovaPassword(prima.input, seconda.input, bottone);
  });
  modulo.appendChild(prima.contenitore);
  modulo.appendChild(seconda.contenitore);
  modulo.appendChild(mostra);
  modulo.appendChild(errore);
  var riga = crea("div", "riga-bottoni");
  riga.appendChild(bottone);
  riga.appendChild(creaBottone("Esci", "bottone-secondario", esci));
  modulo.appendChild(riga);
  contenitore.appendChild(modulo);
  prima.input.focus();
}

async function accessoSalvaNuovaPassword(campo1, campo2, bottone) {
  var password = campo1.value;
  if (password.length < 12) {
    accessoScriviErrore("La password deve avere almeno 12 caratteri.");
    campo1.focus();
    return;
  }
  if (password !== campo2.value) {
    accessoScriviErrore("Le due password non sono uguali.");
    campo2.focus();
    return;
  }
  if (bottone.disabled) {
    return;
  }
  bottone.disabled = true;
  accessoScriviErrore("Un attimo...");
  var risposta = null;
  try {
    risposta = await db().auth.updateUser({ password: password });
  } catch (errore) {
    risposta = { error: errore };
  }
  bottone.disabled = false;
  if (risposta.error) {
    console.error(risposta.error);
    accessoScriviErrore(accessoErroreInItaliano(risposta.error));
    return;
  }
  campo1.value = "";
  campo2.value = "";
  accessoInRecupero = false;
  // per sicurezza gli altri dispositivi devono rientrare con la password nuova
  try {
    var altri = await db().auth.signOut({ scope: "others" });
    if (altri && altri.error) {
      console.error(altri.error);
    }
  } catch (errore) {
    console.error(errore);
  }
  mostraMessaggio("Nuova password salvata. Sugli altri dispositivi dovrai rientrare con la password nuova.", "ok");
  await accessoProsegui();
}


// ---------- Errori in italiano ----------

function accessoErroreDiRete(errore) {
  if (!errore) {
    return false;
  }
  if (errore.name === "AuthRetryableFetchError") {
    return true;
  }
  var testo = String(errore.message || "").toLowerCase();
  return testo.indexOf("failed to fetch") >= 0 || testo.indexOf("networkerror") >= 0 || testo.indexOf("load failed") >= 0 || testo.indexOf("network request failed") >= 0;
}

function accessoErroreInItaliano(errore) {
  if (!errore) {
    return "Qualcosa non ha funzionato. Riprova tra poco.";
  }
  if (accessoErroreDiRete(errore)) {
    return "Non riesco a collegarmi: controlla la connessione a internet e riprova.";
  }
  var codice = String(errore.code || "");
  var testo = String(errore.message || "");
  var minuscolo = testo.toLowerCase();

  if (codice === "invalid_credentials" || minuscolo.indexOf("invalid login credentials") >= 0) {
    return "Email o password sbagliate.";
  }
  if (codice === "over_email_send_rate_limit") {
    return "Hai chiesto troppe email: aspetta un po' (anche un'ora) e riprova.";
  }
  if (codice === "over_request_rate_limit" || errore.status === 429 || minuscolo.indexOf("rate limit") >= 0 || minuscolo.indexOf("too many") >= 0) {
    return "Troppi tentativi: aspetta qualche minuto e riprova.";
  }
  if (codice === "mfa_verification_failed" || codice === "mfa_verification_rejected") {
    return "Codice sbagliato o scaduto: scrivi quello che vedi adesso nell'app Authenticator.";
  }
  if (codice === "mfa_challenge_expired") {
    return "Il codice è scaduto: scrivi quello nuovo.";
  }
  if (codice === "mfa_totp_enroll_not_enabled" || codice === "mfa_totp_verify_not_enabled") {
    return "La verifica con l'app Authenticator non è attiva su Supabase: chiedi a chi ha preparato l'app.";
  }
  if (codice === "too_many_enrolled_mfa_factors") {
    return "Ci sono troppi tentativi di attivazione salvati: chiedi a chi ha preparato l'app di toglierli.";
  }
  if (codice === "mfa_factor_name_conflict") {
    return "Riprova tra un attimo.";
  }
  if (codice === "insufficient_aal") {
    return "Serve prima il codice a 6 cifre dell'app Authenticator.";
  }
  if (codice === "same_password") {
    return "È uguale alla password di prima: scegline un'altra.";
  }
  if (codice === "weak_password" || minuscolo.indexOf("password should") >= 0) {
    return "La password è troppo debole: usane una più lunga, con lettere e numeri.";
  }
  if (codice === "email_not_confirmed") {
    return "L'email dell'account non è ancora confermata: apri il link che hai ricevuto.";
  }
  if (codice === "user_banned") {
    return "Questo account è bloccato.";
  }
  if (codice === "otp_expired") {
    return "Il link è scaduto: chiedine uno nuovo.";
  }
  if (codice === "email_address_invalid" || codice === "validation_failed") {
    return "Controlla l'email: non sembra giusta.";
  }
  if (codice === "session_not_found" || codice === "session_expired" || codice === "refresh_token_not_found" ||
      codice === "refresh_token_already_used" || codice === "bad_jwt") {
    return "L'accesso è scaduto: entra di nuovo.";
  }
  if (testo !== "") {
    return "Qualcosa non ha funzionato (" + testo + "). Riprova tra poco.";
  }
  return "Qualcosa non ha funzionato. Riprova tra poco.";
}


document.addEventListener("DOMContentLoaded", avviaApp);
