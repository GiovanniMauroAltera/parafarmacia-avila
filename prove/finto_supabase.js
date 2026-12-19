// =====================================================================
// Supabase finto per provare l'app in locale (porta 8768)
// ---------------------------------------------------------------------
// Imita le parti di Supabase che usa l'app:
//   /auth/v1     accesso con email e password, codice a 6 cifre (TOTP), uscita
//   /rest/v1     tabelle e funzioni (rpc) del database
//   /storage/v1  spazio per le immagini
// Il database è PGlite, cioè un Postgres vero che gira dentro Node, con gli
// stessi file del progetto (prove/base_supabase.sql + database.sql). Così anche
// le regole di sicurezza (RLS) e i controlli vengono provati davvero.
//
// Avvio, dalla cartella prove, dopo "npm install":
//   node finto_supabase.js
//
// Utenti di prova. Esistono SOLO dentro questo server finto:
//   proprietaria@prova.local  (è nello staff)
//   estraneo@prova.local      (non è nello staff)
// La password di prova si sceglie con la variabile PASSWORD_PROVA.
//
// Solo per le prove ci sono anche:
//   GET /prove/codice?email=...      il codice a 6 cifre di questo momento
//   GET /prove/ultimo-ripristino     l'ultimo link "password dimenticata"
// =====================================================================

var http = require("http");
var crypto = require("crypto");
var fs = require("fs");
var path = require("path");

var PORTA = 8768;
var ORIGINE_APP = "http://127.0.0.1:8767";
var CHIAVE_PUBBLICA = "chiave-finta-per-le-prove";
var SEGRETO_JWT = crypto.randomBytes(32);
var DURATA_TOKEN = 3600;
var PASSWORD_PROVA = process.env.PASSWORD_PROVA || "prova-locale-1234";
var CARTELLA_PROGETTO = path.join(__dirname, "..");

var database = null;
var utenti = [];          // { id, email, password, fattori: [ { id, nome, segreto, verificato, creato } ] }
var sessioni = {};        // idSessione -> { idUtente, aal, metodi }
var tokenDiRinnovo = {};  // refresh token -> idSessione
var sfide = {};           // idSfida -> { idFattore, scade }
var archivioFile = {};    // "bucket/percorso" -> { byte, tipo }
var tentativiSbagliati = {}; // email -> elenco di orari (ms)
var ultimoRipristino = "";


// ---------------------------------------------------------------------
// Piccoli aiuti
// ---------------------------------------------------------------------

function base64url(buffer) {
  var testo = buffer.toString("base64");
  testo = testo.replace(/=+$/, "");
  testo = testo.replace(/\+/g, "-");
  testo = testo.replace(/\//g, "_");
  return testo;
}

function daBase64url(testo) {
  var normale = testo.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normale, "base64");
}

function adessoInSecondi() {
  return Math.floor(Date.now() / 1000);
}

function nomeValido(nome) {
  return /^[a-z_][a-z0-9_]*$/.test(nome);
}

function trovaUtentePerEmail(email) {
  var cercata = String(email || "").trim().toLowerCase();
  for (var i = 0; i < utenti.length; i++) {
    if (utenti[i].email === cercata) {
      return utenti[i];
    }
  }
  return null;
}

function trovaUtentePerId(id) {
  for (var i = 0; i < utenti.length; i++) {
    if (utenti[i].id === id) {
      return utenti[i];
    }
  }
  return null;
}

function fattoriVerificati(utente) {
  var risultato = [];
  for (var i = 0; i < utente.fattori.length; i++) {
    if (utente.fattori[i].verificato) {
      risultato.push(utente.fattori[i]);
    }
  }
  return risultato;
}


// ---------------------------------------------------------------------
// Token (JWT firmati con HS256, come quelli di Supabase)
// ---------------------------------------------------------------------

function creaJWT(contenuto) {
  var testata = base64url(Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  var corpo = base64url(Buffer.from(JSON.stringify(contenuto)));
  var firma = base64url(crypto.createHmac("sha256", SEGRETO_JWT).update(testata + "." + corpo).digest());
  return testata + "." + corpo + "." + firma;
}

function leggiJWT(token) {
  var pezzi = String(token).split(".");
  if (pezzi.length !== 3) {
    return null;
  }
  var firmaGiusta = base64url(crypto.createHmac("sha256", SEGRETO_JWT).update(pezzi[0] + "." + pezzi[1]).digest());
  if (firmaGiusta !== pezzi[2]) {
    return null;
  }
  var contenuto = null;
  try {
    contenuto = JSON.parse(daBase64url(pezzi[1]).toString("utf8"));
  } catch (errore) {
    return null;
  }
  if (!contenuto.exp || contenuto.exp < adessoInSecondi()) {
    return null;
  }
  return contenuto;
}


// ---------------------------------------------------------------------
// Codice a 6 cifre (TOTP, RFC 6238), come Google Authenticator
// ---------------------------------------------------------------------

var ALFABETO_BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function creaSegretoTotp() {
  var byte = crypto.randomBytes(20);
  var bit = "";
  for (var i = 0; i < byte.length; i++) {
    var pezzo = byte[i].toString(2);
    while (pezzo.length < 8) {
      pezzo = "0" + pezzo;
    }
    bit = bit + pezzo;
  }
  var testo = "";
  for (var j = 0; j + 5 <= bit.length; j = j + 5) {
    testo = testo + ALFABETO_BASE32.charAt(parseInt(bit.substring(j, j + 5), 2));
  }
  return testo;
}

function base32InByte(testo) {
  var bit = "";
  for (var i = 0; i < testo.length; i++) {
    var posizione = ALFABETO_BASE32.indexOf(testo.charAt(i));
    if (posizione < 0) {
      continue;
    }
    var pezzo = posizione.toString(2);
    while (pezzo.length < 5) {
      pezzo = "0" + pezzo;
    }
    bit = bit + pezzo;
  }
  var byte = [];
  for (var j = 0; j + 8 <= bit.length; j = j + 8) {
    byte.push(parseInt(bit.substring(j, j + 8), 2));
  }
  return Buffer.from(byte);
}

function codiceTotp(segreto, passo) {
  var contatore = Buffer.alloc(8);
  contatore.writeUInt32BE(Math.floor(passo / 4294967296), 0);
  contatore.writeUInt32BE(passo % 4294967296, 4);
  var hmac = crypto.createHmac("sha1", base32InByte(segreto)).update(contatore).digest();
  var inizio = hmac[hmac.length - 1] & 15;
  var numero = ((hmac[inizio] & 127) * 16777216) + (hmac[inizio + 1] * 65536) + (hmac[inizio + 2] * 256) + hmac[inizio + 3];
  var codice = String(numero % 1000000);
  while (codice.length < 6) {
    codice = "0" + codice;
  }
  return codice;
}

function codiceGiusto(segreto, codice) {
  var passo = Math.floor(Date.now() / 30000);
  for (var scarto = -1; scarto <= 1; scarto++) {
    if (codiceTotp(segreto, passo + scarto) === String(codice).trim()) {
      return true;
    }
  }
  return false;
}


// ---------------------------------------------------------------------
// Utenti e sessioni
// ---------------------------------------------------------------------

function utentePerRisposta(utente) {
  var adesso = new Date().toISOString();
  var risultato = {
    id: utente.id,
    aud: "authenticated",
    role: "authenticated",
    email: utente.email,
    email_confirmed_at: adesso,
    phone: "",
    confirmed_at: adesso,
    last_sign_in_at: adesso,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    created_at: adesso,
    updated_at: adesso,
    is_anonymous: false
  };
  if (utente.fattori.length > 0) {
    risultato.factors = [];
    for (var i = 0; i < utente.fattori.length; i++) {
      var fattore = utente.fattori[i];
      var stato = "unverified";
      if (fattore.verificato) {
        stato = "verified";
      }
      risultato.factors.push({
        id: fattore.id,
        friendly_name: fattore.nome,
        factor_type: "totp",
        status: stato,
        created_at: fattore.creato,
        updated_at: fattore.creato
      });
    }
  }
  return risultato;
}

function creaToken(utente, idSessione) {
  var sessione = sessioni[idSessione];
  var adesso = adessoInSecondi();
  var amr = [];
  for (var i = 0; i < sessione.metodi.length; i++) {
    amr.push({ method: sessione.metodi[i], timestamp: adesso });
  }
  return creaJWT({
    aud: "authenticated",
    exp: adesso + DURATA_TOKEN,
    iat: adesso,
    iss: "http://127.0.0.1:" + PORTA + "/auth/v1",
    sub: utente.id,
    email: utente.email,
    phone: "",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    role: "authenticated",
    aal: sessione.aal,
    amr: amr,
    session_id: idSessione,
    is_anonymous: false
  });
}

function rispostaSessione(utente, idSessione) {
  var rinnovo = base64url(crypto.randomBytes(24));
  tokenDiRinnovo[rinnovo] = idSessione;
  return {
    access_token: creaToken(utente, idSessione),
    token_type: "bearer",
    expires_in: DURATA_TOKEN,
    expires_at: adessoInSecondi() + DURATA_TOKEN,
    refresh_token: rinnovo,
    user: utentePerRisposta(utente)
  };
}

function nuovaSessione(utente, aal, metodi) {
  var idSessione = crypto.randomUUID();
  sessioni[idSessione] = { idUtente: utente.id, aal: aal, metodi: metodi };
  return idSessione;
}

// Chi sta chiedendo: anonimo, utente collegato, oppure errore
function chiEChiede(richiesta) {
  var chiave = richiesta.headers["apikey"] || "";
  var intestazione = richiesta.headers["authorization"] || "";
  var token = intestazione.replace(/^Bearer\s+/i, "");
  if (chiave !== CHIAVE_PUBBLICA && token !== CHIAVE_PUBBLICA) {
    return { errore: "Chiave mancante o sbagliata" };
  }
  if (token === "" || token === CHIAVE_PUBBLICA) {
    return { ruolo: "anon", contenuto: { role: "anon" }, utente: null };
  }
  var contenuto = leggiJWT(token);
  if (contenuto === null) {
    return { errore: "JWT non valido o scaduto" };
  }
  if (contenuto.role !== "authenticated") {
    return { errore: "Ruolo non ammesso" };
  }
  return { ruolo: "authenticated", contenuto: contenuto, utente: trovaUtentePerId(contenuto.sub) };
}


// ---------------------------------------------------------------------
// Risposte HTTP
// ---------------------------------------------------------------------

function intestazioniCors() {
  return {
    "Access-Control-Allow-Origin": ORIGINE_APP,
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, prefer, accept, accept-profile, content-profile, range, x-client-info, x-supabase-api-version, x-upsert, cache-control, x-metadata",
    "Access-Control-Expose-Headers": "content-range, x-supabase-api-version",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin"
  };
}

function rispondi(risposta, stato, oggetto, altreIntestazioni) {
  var intestazioni = intestazioniCors();
  intestazioni["x-supabase-api-version"] = "2024-01-01";
  if (altreIntestazioni) {
    var chiavi = Object.keys(altreIntestazioni);
    for (var i = 0; i < chiavi.length; i++) {
      intestazioni[chiavi[i]] = altreIntestazioni[chiavi[i]];
    }
  }
  if (oggetto === undefined) {
    risposta.writeHead(stato, intestazioni);
    risposta.end();
    return;
  }
  intestazioni["Content-Type"] = "application/json; charset=utf-8";
  risposta.writeHead(stato, intestazioni);
  risposta.end(JSON.stringify(oggetto));
}

function erroreAuth(risposta, stato, codice, messaggio) {
  rispondi(risposta, stato, {
    code: codice,
    error_code: codice,
    msg: messaggio,
    error: codice,
    error_description: messaggio
  });
}

function leggiCorpo(richiesta) {
  return new Promise(function (risolvi) {
    var pezzi = [];
    richiesta.on("data", function (pezzo) {
      pezzi.push(pezzo);
    });
    richiesta.on("end", function () {
      risolvi(Buffer.concat(pezzi));
    });
  });
}

function corpoJSON(buffer) {
  if (!buffer || buffer.length === 0) {
    return {};
  }
  try {
    return JSON.parse(buffer.toString("utf8"));
  } catch (errore) {
    return {};
  }
}


// ---------------------------------------------------------------------
// /auth/v1
// ---------------------------------------------------------------------

function troppiTentativi(email) {
  var adesso = Date.now();
  var recenti = [];
  var vecchi = tentativiSbagliati[email] || [];
  for (var i = 0; i < vecchi.length; i++) {
    if (adesso - vecchi[i] < 60000) {
      recenti.push(vecchi[i]);
    }
  }
  tentativiSbagliati[email] = recenti;
  return recenti.length >= 5;
}

function sessioneDaRichiesta(richiesta) {
  var intestazione = richiesta.headers["authorization"] || "";
  var token = intestazione.replace(/^Bearer\s+/i, "");
  var contenuto = leggiJWT(token);
  if (contenuto === null) {
    return null;
  }
  var sessione = sessioni[contenuto.session_id];
  if (!sessione) {
    return null;
  }
  var utente = trovaUtentePerId(contenuto.sub);
  if (!utente) {
    return null;
  }
  return { contenuto: contenuto, idSessione: contenuto.session_id, sessione: sessione, utente: utente };
}

function qrFinto(segreto) {
  // Un riquadro con il segreto scritto dentro: basta per le prove
  return "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"200\" height=\"200\" viewBox=\"0 0 200 200\">" +
    "<rect width=\"200\" height=\"200\" fill=\"#fff\" stroke=\"#2E7D32\" stroke-width=\"8\"/>" +
    "<text x=\"100\" y=\"95\" font-size=\"16\" text-anchor=\"middle\" fill=\"#2E7D32\">QR di prova</text>" +
    "<text x=\"100\" y=\"125\" font-size=\"9\" text-anchor=\"middle\" fill=\"#333\">" + segreto.substring(0, 16) + "</text></svg>";
}

async function gestisciAuth(richiesta, risposta, url, corpo) {
  var percorso = url.pathname.substring("/auth/v1".length);
  var metodo = richiesta.method;
  var dati = corpoJSON(corpo);

  if (metodo === "POST" && percorso === "/token") {
    var tipo = url.searchParams.get("grant_type");
    if (tipo === "password") {
      var email = String(dati.email || "").trim().toLowerCase();
      if (troppiTentativi(email)) {
        return erroreAuth(risposta, 429, "over_request_rate_limit", "Request rate limit reached");
      }
      var utente = trovaUtentePerEmail(email);
      if (!utente || utente.password !== dati.password) {
        if (!tentativiSbagliati[email]) {
          tentativiSbagliati[email] = [];
        }
        tentativiSbagliati[email].push(Date.now());
        return erroreAuth(risposta, 400, "invalid_credentials", "Invalid login credentials");
      }
      var idSessione = nuovaSessione(utente, "aal1", ["password"]);
      return rispondi(risposta, 200, rispostaSessione(utente, idSessione));
    }
    if (tipo === "refresh_token") {
      var idDaRinnovare = tokenDiRinnovo[dati.refresh_token];
      if (!idDaRinnovare || !sessioni[idDaRinnovare]) {
        return erroreAuth(risposta, 400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
      }
      delete tokenDiRinnovo[dati.refresh_token];
      var utenteRinnovo = trovaUtentePerId(sessioni[idDaRinnovare].idUtente);
      return rispondi(risposta, 200, rispostaSessione(utenteRinnovo, idDaRinnovare));
    }
    return erroreAuth(risposta, 400, "validation_failed", "Tipo di accesso non previsto nel server finto");
  }

  if (metodo === "POST" && percorso === "/recover") {
    var utenteRecupero = trovaUtentePerEmail(dati.email);
    if (utenteRecupero) {
      var idRecupero = nuovaSessione(utenteRecupero, "aal1", ["recovery"]);
      var sessioneRecupero = rispostaSessione(utenteRecupero, idRecupero);
      ultimoRipristino = ORIGINE_APP + "/#access_token=" + sessioneRecupero.access_token +
        "&expires_at=" + sessioneRecupero.expires_at + "&expires_in=" + DURATA_TOKEN +
        "&refresh_token=" + sessioneRecupero.refresh_token + "&token_type=bearer&type=recovery";
      console.log("[finto] link di ripristino pronto: GET /prove/ultimo-ripristino");
    }
    return rispondi(risposta, 200, {});
  }

  // Da qui in poi serve una sessione
  var attuale = sessioneDaRichiesta(richiesta);
  if (attuale === null) {
    return erroreAuth(risposta, 403, "session_not_found", "Session from session_id claim in JWT does not exist");
  }

  if (metodo === "GET" && percorso === "/user") {
    return rispondi(risposta, 200, utentePerRisposta(attuale.utente));
  }

  if (metodo === "PUT" && percorso === "/user") {
    if (fattoriVerificati(attuale.utente).length > 0 && attuale.contenuto.aal !== "aal2") {
      return erroreAuth(risposta, 401, "insufficient_aal", "AAL2 session is required to update password");
    }
    if (dati.password !== undefined) {
      if (String(dati.password).length < 6) {
        return erroreAuth(risposta, 422, "weak_password", "Password should be at least 6 characters.");
      }
      attuale.utente.password = String(dati.password);
    }
    return rispondi(risposta, 200, utentePerRisposta(attuale.utente));
  }

  if (metodo === "POST" && percorso === "/logout") {
    var ambito = url.searchParams.get("scope") || "global";
    var chiavi = Object.keys(sessioni);
    for (var i = 0; i < chiavi.length; i++) {
      var stessaPersona = sessioni[chiavi[i]].idUtente === attuale.utente.id;
      var eQuesta = chiavi[i] === attuale.idSessione;
      if (ambito === "global" && stessaPersona) {
        delete sessioni[chiavi[i]];
      }
      if (ambito === "local" && eQuesta) {
        delete sessioni[chiavi[i]];
      }
      if (ambito === "others" && stessaPersona && !eQuesta) {
        delete sessioni[chiavi[i]];
      }
    }
    return rispondi(risposta, 204);
  }

  if (metodo === "POST" && percorso === "/factors") {
    if (dati.factor_type !== "totp") {
      return erroreAuth(risposta, 422, "mfa_factor_not_supported", "Solo TOTP nel server finto");
    }
    if (fattoriVerificati(attuale.utente).length > 0 && attuale.contenuto.aal !== "aal2") {
      return erroreAuth(risposta, 422, "insufficient_aal", "AAL2 required to enroll a new factor");
    }
    var nome = dati.friendly_name || "";
    for (var f = 0; f < attuale.utente.fattori.length; f++) {
      if (nome !== "" && attuale.utente.fattori[f].nome === nome) {
        return erroreAuth(risposta, 422, "mfa_factor_name_conflict", "A factor with the friendly name \"" + nome + "\" for this user already exists");
      }
    }
    var segreto = creaSegretoTotp();
    var fattore = { id: crypto.randomUUID(), nome: nome, segreto: segreto, verificato: false, creato: new Date().toISOString() };
    attuale.utente.fattori.push(fattore);
    return rispondi(risposta, 200, {
      id: fattore.id,
      type: "totp",
      friendly_name: nome,
      totp: {
        qr_code: qrFinto(segreto),
        secret: segreto,
        uri: "otpauth://totp/Prova:" + attuale.utente.email + "?secret=" + segreto + "&issuer=Prova"
      }
    });
  }

  var pezzi = percorso.split("/");
  // pezzi: ["", "factors", "<id>", "challenge"|"verify"]
  if (pezzi.length >= 3 && pezzi[1] === "factors") {
    var fattoreScelto = null;
    for (var k = 0; k < attuale.utente.fattori.length; k++) {
      if (attuale.utente.fattori[k].id === pezzi[2]) {
        fattoreScelto = attuale.utente.fattori[k];
      }
    }
    if (fattoreScelto === null) {
      return erroreAuth(risposta, 404, "mfa_factor_not_found", "Factor not found");
    }
    if (metodo === "POST" && pezzi[3] === "challenge") {
      var idSfida = crypto.randomUUID();
      sfide[idSfida] = { idFattore: fattoreScelto.id, scade: adessoInSecondi() + 300 };
      return rispondi(risposta, 200, { id: idSfida, type: "totp", expires_at: adessoInSecondi() + 300 });
    }
    if (metodo === "POST" && pezzi[3] === "verify") {
      var sfida = sfide[dati.challenge_id];
      if (!sfida || sfida.idFattore !== fattoreScelto.id || sfida.scade < adessoInSecondi()) {
        return erroreAuth(risposta, 422, "mfa_challenge_expired", "Challenge not found or expired");
      }
      if (!codiceGiusto(fattoreScelto.segreto, dati.code)) {
        return erroreAuth(risposta, 422, "mfa_verification_failed", "Invalid TOTP code entered");
      }
      delete sfide[dati.challenge_id];
      fattoreScelto.verificato = true;
      attuale.sessione.aal = "aal2";
      attuale.sessione.metodi.push("totp");
      return rispondi(risposta, 200, rispostaSessione(attuale.utente, attuale.idSessione));
    }
    if (metodo === "DELETE" && pezzi.length === 3) {
      if (fattoreScelto.verificato && attuale.contenuto.aal !== "aal2") {
        return erroreAuth(risposta, 422, "insufficient_aal", "AAL2 required to unenroll a verified factor");
      }
      var rimasti = [];
      for (var r = 0; r < attuale.utente.fattori.length; r++) {
        if (attuale.utente.fattori[r].id !== fattoreScelto.id) {
          rimasti.push(attuale.utente.fattori[r]);
        }
      }
      attuale.utente.fattori = rimasti;
      return rispondi(risposta, 200, { id: fattoreScelto.id });
    }
  }

  return erroreAuth(risposta, 404, "not_found", "Percorso non previsto nel server finto: " + metodo + " " + percorso);
}


// ---------------------------------------------------------------------
// Esecuzione nel database con il ruolo di chi chiede (così vale la RLS)
// ---------------------------------------------------------------------

async function eseguiComeUtente(chi, lavoro) {
  return await database.transaction(async function (tx) {
    if (chi.ruolo !== "anon" && chi.ruolo !== "authenticated") {
      throw new Error("ruolo non ammesso");
    }
    await tx.exec("set local role " + chi.ruolo);
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(chi.contenuto)]);
    return await lavoro(tx);
  });
}

function valorePerPostgres(valore) {
  if (valore === null || valore === undefined) {
    return null;
  }
  if (typeof valore === "boolean") {
    if (valore) {
      return "true";
    }
    return "false";
  }
  if (typeof valore === "number") {
    return String(valore);
  }
  if (typeof valore === "string") {
    return valore;
  }
  if (Array.isArray(valore)) {
    var pezzi = [];
    for (var i = 0; i < valore.length; i++) {
      var elemento = String(valore[i]).replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
      pezzi.push("\"" + elemento + "\"");
    }
    return "{" + pezzi.join(",") + "}";
  }
  return JSON.stringify(valore);
}

// I valori arrivano sempre come testo: li converto nel tipo giusto della
// colonna o del parametro, come fa il vero PostgREST.
var memoriaTipi = {};

async function tipiColonne(tabella) {
  if (memoriaTipi["t:" + tabella]) {
    return memoriaTipi["t:" + tabella];
  }
  var esito = await database.query(
    "select a.attname as nome, format_type(a.atttypid, a.atttypmod) as tipo " +
    "from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace " +
    "where n.nspname = 'public' and c.relname = $1 and a.attnum > 0 and not a.attisdropped", [tabella]);
  var tipi = {};
  for (var i = 0; i < esito.rows.length; i++) {
    tipi[esito.rows[i].nome] = esito.rows[i].tipo;
  }
  memoriaTipi["t:" + tabella] = tipi;
  return tipi;
}

async function tipiArgomenti(funzione) {
  if (memoriaTipi["f:" + funzione]) {
    return memoriaTipi["f:" + funzione];
  }
  var esito = await database.query(
    "select p.proargnames as nomi, array(select format_type(t, null) from unnest(p.proargtypes::oid[]) with ordinality as x(t, n) order by n) as tipi " +
    "from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = $1", [funzione]);
  var tipi = {};
  if (esito.rows.length > 0 && esito.rows[0].nomi) {
    for (var i = 0; i < esito.rows[0].tipi.length; i++) {
      tipi[esito.rows[0].nomi[i]] = esito.rows[0].tipi[i];
    }
  }
  memoriaTipi["f:" + funzione] = tipi;
  return tipi;
}

function segnaposto(numero, tipo) {
  if (!tipo) {
    return "$" + numero;
  }
  return "($" + numero + "::text)::" + tipo;
}

function statoDaErrorePostgres(errore, chi) {
  var codice = errore.code || "";
  if (codice === "42501") {
    if (chi.ruolo === "anon") {
      return 401;
    }
    return 403;
  }
  if (codice === "23505" || codice === "23503") {
    return 409;
  }
  if (codice === "42883" || codice === "42P01") {
    return 404;
  }
  return 400;
}

function rispondiErrorePostgres(risposta, errore, chi) {
  rispondi(risposta, statoDaErrorePostgres(errore, chi), {
    code: errore.code || "PGRST000",
    message: errore.message,
    details: errore.detail || null,
    hint: errore.hint || null
  });
}

// I filtri dell'indirizzo, come li scrive supabase-js: colonna=operatore.valore
function costruisciFiltri(parametri, valori, tipi) {
  var condizioni = [];
  var riservati = ["select", "order", "limit", "offset", "on_conflict", "columns"];
  var chiavi = Array.from(parametri.keys());
  for (var i = 0; i < chiavi.length; i++) {
    var colonna = chiavi[i];
    if (riservati.indexOf(colonna) >= 0) {
      continue;
    }
    if (!nomeValido(colonna)) {
      throw { code: "PGRST100", message: "Colonna non valida: " + colonna };
    }
    var tuttiIValori = parametri.getAll(colonna);
    for (var j = 0; j < tuttiIValori.length; j++) {
      var testo = tuttiIValori[j];
      var punto = testo.indexOf(".");
      var operatore = testo.substring(0, punto);
      var valore = testo.substring(punto + 1);
      var simboli = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike" };
      if (simboli[operatore]) {
        if (operatore === "like" || operatore === "ilike") {
          valore = valore.replace(/\*/g, "%");
          valori.push(valore);
          condizioni.push(colonna + "::text " + simboli[operatore] + " $" + valori.length + "::text");
        } else {
          valori.push(valore);
          condizioni.push(colonna + " " + simboli[operatore] + " " + segnaposto(valori.length, tipi[colonna]));
        }
      } else if (operatore === "is") {
        if (valore === "null") {
          condizioni.push(colonna + " is null");
        } else if (valore === "true") {
          condizioni.push(colonna + " is true");
        } else if (valore === "false") {
          condizioni.push(colonna + " is false");
        } else {
          throw { code: "PGRST100", message: "Valore di is non previsto: " + valore };
        }
      } else if (operatore === "in") {
        var dentro = valore.replace(/^\(/, "").replace(/\)$/, "");
        var elementi = leggiElencoIn(dentro);
        var segnaposti = [];
        for (var k = 0; k < elementi.length; k++) {
          valori.push(elementi[k]);
          segnaposti.push(segnaposto(valori.length, tipi[colonna]));
        }
        if (segnaposti.length === 0) {
          condizioni.push("false");
        } else {
          condizioni.push(colonna + " in (" + segnaposti.join(", ") + ")");
        }
      } else {
        throw { code: "PGRST100", message: "Operatore non previsto nel server finto: " + operatore };
      }
    }
  }
  if (condizioni.length === 0) {
    return "";
  }
  return " where " + condizioni.join(" and ");
}

// "a,b" oppure "\"a,b\",c" -> ["a", "b"] / ["a,b", "c"]
function leggiElencoIn(testo) {
  var elementi = [];
  var attuale = "";
  var traVirgolette = false;
  for (var i = 0; i < testo.length; i++) {
    var carattere = testo.charAt(i);
    if (carattere === "\"") {
      traVirgolette = !traVirgolette;
    } else if (carattere === "," && !traVirgolette) {
      elementi.push(attuale);
      attuale = "";
    } else {
      attuale = attuale + carattere;
    }
  }
  if (testo.length > 0) {
    elementi.push(attuale);
  }
  return elementi;
}

function costruisciOrdine(testo) {
  if (!testo) {
    return "";
  }
  var parti = testo.split(",");
  var pezzi = [];
  for (var i = 0; i < parti.length; i++) {
    var sottoparti = parti[i].split(".");
    if (!nomeValido(sottoparti[0])) {
      throw { code: "PGRST100", message: "Ordine non valido" };
    }
    var pezzo = sottoparti[0];
    for (var j = 1; j < sottoparti.length; j++) {
      if (sottoparti[j] === "asc") {
        pezzo = pezzo + " asc";
      } else if (sottoparti[j] === "desc") {
        pezzo = pezzo + " desc";
      } else if (sottoparti[j] === "nullsfirst") {
        pezzo = pezzo + " nulls first";
      } else if (sottoparti[j] === "nullslast") {
        pezzo = pezzo + " nulls last";
      }
    }
    pezzi.push(pezzo);
  }
  return " order by " + pezzi.join(", ");
}

function costruisciColonne(testo) {
  if (!testo || testo === "*") {
    return "*";
  }
  var parti = testo.split(",");
  var colonne = [];
  for (var i = 0; i < parti.length; i++) {
    var nome = parti[i].trim();
    if (!nomeValido(nome)) {
      throw { code: "PGRST100", message: "Il server finto accetta solo colonne semplici (niente join): " + testo };
    }
    colonne.push(nome);
  }
  return colonne.join(", ");
}

async function gestisciRest(richiesta, risposta, url, corpo, chi) {
  var resto = url.pathname.substring("/rest/v1/".length);
  if (resto.indexOf("rpc/") === 0) {
    return await gestisciRpc(richiesta, risposta, resto.substring(4), corpo, chi);
  }
  var tabella = resto;
  if (!nomeValido(tabella)) {
    return rispondi(risposta, 404, { code: "PGRST205", message: "Tabella non valida" });
  }
  var parametri = url.searchParams;
  var accetta = richiesta.headers["accept"] || "";
  var preferenze = richiesta.headers["prefer"] || "";
  var vuoleRighe = preferenze.indexOf("return=representation") >= 0;
  var unoSolo = accetta.indexOf("application/vnd.pgrst.object+json") >= 0;
  var valori = [];
  var istruzione = "";
  var stato = 200;

  try {
    var tipi = await tipiColonne(tabella);
    var dove = costruisciFiltri(parametri, valori, tipi);
    if (richiesta.method === "GET" || richiesta.method === "HEAD") {
      istruzione = "select " + costruisciColonne(parametri.get("select")) + " from public." + tabella + dove +
        costruisciOrdine(parametri.get("order"));
      if (parametri.get("limit")) {
        istruzione = istruzione + " limit " + parseInt(parametri.get("limit"), 10);
      }
      if (parametri.get("offset")) {
        istruzione = istruzione + " offset " + parseInt(parametri.get("offset"), 10);
      }
      vuoleRighe = true;
    } else if (richiesta.method === "POST") {
      var dati = corpoJSON(corpo);
      var righe = dati;
      if (!Array.isArray(dati)) {
        righe = [dati];
      }
      var colonne = [];
      for (var i = 0; i < righe.length; i++) {
        var nomi = Object.keys(righe[i]);
        for (var j = 0; j < nomi.length; j++) {
          if (!nomeValido(nomi[j])) {
            throw { code: "PGRST204", message: "Colonna non valida: " + nomi[j] };
          }
          if (colonne.indexOf(nomi[j]) < 0) {
            colonne.push(nomi[j]);
          }
        }
      }
      var gruppi = [];
      for (var r = 0; r < righe.length; r++) {
        var pezzi = [];
        for (var c = 0; c < colonne.length; c++) {
          if (righe[r][colonne[c]] === undefined) {
            pezzi.push("default");
          } else {
            valori.push(valorePerPostgres(righe[r][colonne[c]]));
            pezzi.push(segnaposto(valori.length, tipi[colonne[c]]));
          }
        }
        gruppi.push("(" + pezzi.join(", ") + ")");
      }
      istruzione = "insert into public." + tabella + " (" + colonne.join(", ") + ") values " + gruppi.join(", ") +
        " returning " + costruisciColonne(parametri.get("select"));
      stato = 201;
    } else if (richiesta.method === "PATCH") {
      var campi = corpoJSON(corpo);
      var nomiCampi = Object.keys(campi);
      var assegnazioni = [];
      // i valori dei filtri sono già in "valori": li rimetto dopo quelli dei campi
      var valoriFiltri = valori;
      valori = [];
      for (var n = 0; n < nomiCampi.length; n++) {
        if (!nomeValido(nomiCampi[n])) {
          throw { code: "PGRST204", message: "Colonna non valida: " + nomiCampi[n] };
        }
        valori.push(valorePerPostgres(campi[nomiCampi[n]]));
        assegnazioni.push(nomiCampi[n] + " = " + segnaposto(valori.length, tipi[nomiCampi[n]]));
      }
      var spostamento = valori.length;
      for (var v = 0; v < valoriFiltri.length; v++) {
        valori.push(valoriFiltri[v]);
      }
      var doveSpostato = dove.replace(/\$(\d+)/g, function (tutto, numero) {
        return "$" + (parseInt(numero, 10) + spostamento);
      });
      istruzione = "update public." + tabella + " set " + assegnazioni.join(", ") + doveSpostato +
        " returning " + costruisciColonne(parametri.get("select"));
    } else if (richiesta.method === "DELETE") {
      istruzione = "delete from public." + tabella + dove + " returning " + costruisciColonne(parametri.get("select"));
    } else {
      return rispondi(risposta, 405, { message: "Metodo non previsto" });
    }

    var finale = "with risultato as (" + istruzione + ") select coalesce(json_agg(risultato), '[]'::json) as righe from risultato";
    var esito = await eseguiComeUtente(chi, async function (tx) {
      return await tx.query(finale, valori);
    });
    var righeTrovate = esito.rows[0].righe;
    if (typeof righeTrovate === "string") {
      righeTrovate = JSON.parse(righeTrovate);
    }
    if (!vuoleRighe) {
      if (stato === 201) {
        return rispondi(risposta, 201);
      }
      return rispondi(risposta, 204);
    }
    if (unoSolo) {
      if (righeTrovate.length !== 1) {
        return rispondi(risposta, 406, {
          code: "PGRST116",
          message: "JSON object requested, multiple (or no) rows returned",
          details: "The result contains " + righeTrovate.length + " rows",
          hint: null
        });
      }
      return rispondi(risposta, stato, righeTrovate[0]);
    }
    var intervallo = "*/0";
    if (righeTrovate.length > 0) {
      intervallo = "0-" + (righeTrovate.length - 1) + "/*";
    }
    return rispondi(risposta, stato, righeTrovate, { "Content-Range": intervallo });
  } catch (errore) {
    return rispondiErrorePostgres(risposta, errore, chi);
  }
}

async function gestisciRpc(richiesta, risposta, nomeFunzione, corpo, chi) {
  if (!nomeValido(nomeFunzione)) {
    return rispondi(risposta, 404, { code: "PGRST202", message: "Funzione non valida" });
  }
  // Che cosa restituisce la funzione? (letto come amministratore, fuori dal ruolo)
  var informazioni = await database.query(
    "select p.proretset as insieme, t.typtype as tipo_tipo, p.prorettype::regtype::text as restituisce " +
    "from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype " +
    "where n.nspname = 'public' and p.proname = $1", [nomeFunzione]);
  if (informazioni.rows.length === 0) {
    return rispondi(risposta, 404, { code: "PGRST202", message: "Could not find the function public." + nomeFunzione });
  }
  var info = informazioni.rows[0];
  var dati = corpoJSON(corpo);
  var nomi = Object.keys(dati);
  var argomenti = [];
  var valori = [];
  var tipiParametri = await tipiArgomenti(nomeFunzione);
  for (var i = 0; i < nomi.length; i++) {
    if (!nomeValido(nomi[i])) {
      return rispondi(risposta, 400, { code: "PGRST100", message: "Parametro non valido: " + nomi[i] });
    }
    valori.push(valorePerPostgres(dati[nomi[i]]));
    argomenti.push(nomi[i] + " => " + segnaposto(valori.length, tipiParametri[nomi[i]]));
  }
  var chiamata = "public." + nomeFunzione + "(" + argomenti.join(", ") + ")";
  var istruzione = "";
  if (info.insieme) {
    istruzione = "select coalesce(json_agg(x), '[]'::json) as r from " + chiamata + " x";
  } else if (info.restituisce === "void") {
    istruzione = "select " + chiamata + " as niente";
  } else {
    istruzione = "select to_json(" + chiamata + ") as r";
  }
  try {
    var esito = await eseguiComeUtente(chi, async function (tx) {
      return await tx.query(istruzione, valori);
    });
    if (info.restituisce === "void") {
      return rispondi(risposta, 204);
    }
    // PGlite trasforma già il json in oggetti JavaScript
    var valore = esito.rows[0].r;
    if (valore === undefined) {
      valore = null;
    }
    return rispondi(risposta, 200, valore);
  } catch (errore) {
    return rispondiErrorePostgres(risposta, errore, chi);
  }
}


// ---------------------------------------------------------------------
// /storage/v1 (spazio per le immagini)
// ---------------------------------------------------------------------

function erroreStorage(risposta, statoHttp, codice, errore, messaggio) {
  rispondi(risposta, statoHttp, { statusCode: String(codice), error: errore, message: messaggio });
}

// Legge il file da un modulo multipart (come lo manda supabase-js)
function leggiFileMultipart(corpo, tipoContenuto) {
  var trovato = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(tipoContenuto || "");
  if (!trovato) {
    return null;
  }
  var confine = trovato[1] || trovato[2];
  var separatore = Buffer.from("--" + confine);
  var posizione = corpo.indexOf(separatore);
  while (posizione >= 0) {
    var inizioIntestazioni = posizione + separatore.length + 2;
    var fineIntestazioni = corpo.indexOf(Buffer.from("\r\n\r\n"), inizioIntestazioni);
    if (fineIntestazioni < 0) {
      return null;
    }
    var intestazioni = corpo.slice(inizioIntestazioni, fineIntestazioni).toString("utf8");
    var prossimo = corpo.indexOf(separatore, fineIntestazioni);
    if (prossimo < 0) {
      return null;
    }
    var contenuto = corpo.slice(fineIntestazioni + 4, prossimo - 2);
    if (/filename=/i.test(intestazioni)) {
      var tipo = /content-type:\s*([^\r\n]+)/i.exec(intestazioni);
      var tipoFile = "application/octet-stream";
      if (tipo) {
        tipoFile = tipo[1].trim();
      }
      return { byte: contenuto, tipo: tipoFile };
    }
    posizione = prossimo;
  }
  return null;
}

async function gestisciStorage(richiesta, risposta, url, corpo, chi) {
  var resto = decodeURIComponent(url.pathname.substring("/storage/v1/object/".length));
  if (resto.indexOf("authenticated/") === 0) {
    resto = resto.substring("authenticated/".length);
  }
  var barra = resto.indexOf("/");
  var bucket = resto;
  var nome = "";
  if (barra >= 0) {
    bucket = resto.substring(0, barra);
    nome = resto.substring(barra + 1);
  }
  if (!nomeValido(bucket)) {
    return erroreStorage(risposta, 400, 404, "Bucket not found", "Bucket not found");
  }
  var infoBucket = await database.query("select * from storage.buckets where id = $1", [bucket]);
  if (infoBucket.rows.length === 0) {
    return erroreStorage(risposta, 400, 404, "Bucket not found", "Bucket not found");
  }
  var regole = infoBucket.rows[0];

  try {
    if ((richiesta.method === "POST" || richiesta.method === "PUT") && nome !== "") {
      var file = null;
      var tipoContenuto = richiesta.headers["content-type"] || "";
      if (tipoContenuto.indexOf("multipart/form-data") >= 0) {
        file = leggiFileMultipart(corpo, tipoContenuto);
      } else {
        file = { byte: corpo, tipo: tipoContenuto };
      }
      if (file === null) {
        return erroreStorage(risposta, 400, 400, "Invalid Request", "File mancante");
      }
      if (regole.file_size_limit && file.byte.length > Number(regole.file_size_limit)) {
        return erroreStorage(risposta, 400, 413, "Payload too large", "The object exceeded the maximum allowed size");
      }
      var ammessi = regole.allowed_mime_types;
      if (ammessi && ammessi.length > 0 && ammessi.indexOf(file.tipo) < 0) {
        return erroreStorage(risposta, 400, 415, "invalid_mime_type", "mime type " + file.tipo + " is not supported");
      }
      var chiaveFile = bucket + "/" + nome;
      if (archivioFile[chiaveFile] && richiesta.method === "POST" && richiesta.headers["x-upsert"] !== "true") {
        return erroreStorage(risposta, 400, 409, "Duplicate", "The resource already exists");
      }
      var esito = await eseguiComeUtente(chi, async function (tx) {
        return await tx.query(
          "insert into storage.objects (bucket_id, name, owner, metadata) values ($1, $2, auth.uid(), ($3::text)::jsonb) returning id",
          [bucket, nome, JSON.stringify({ mimetype: file.tipo, size: file.byte.length })]);
      });
      archivioFile[chiaveFile] = { byte: file.byte, tipo: file.tipo };
      return rispondi(risposta, 200, { Key: chiaveFile, Id: esito.rows[0].id });
    }

    if (richiesta.method === "GET" && nome !== "") {
      var trovato = await eseguiComeUtente(chi, async function (tx) {
        return await tx.query("select name from storage.objects where bucket_id = $1 and name = $2", [bucket, nome]);
      });
      var salvato = archivioFile[bucket + "/" + nome];
      if (trovato.rows.length === 0 || !salvato) {
        return erroreStorage(risposta, 400, 404, "not_found", "Object not found");
      }
      var intestazioni = intestazioniCors();
      intestazioni["Content-Type"] = salvato.tipo;
      intestazioni["Content-Length"] = String(salvato.byte.length);
      risposta.writeHead(200, intestazioni);
      risposta.end(salvato.byte);
      return;
    }

    if (richiesta.method === "DELETE" && nome === "") {
      var dati = corpoJSON(corpo);
      var nomi = dati.prefixes || [];
      var tolti = await eseguiComeUtente(chi, async function (tx) {
        return await tx.query(
          "select coalesce(json_agg(x), '[]'::json) as righe from (delete from storage.objects where bucket_id = $1 and name = any(($2::text)::text[]) returning id, name, bucket_id) x",
          [bucket, valorePerPostgres(nomi)]);
      });
      var righe = tolti.rows[0].righe;
      if (typeof righe === "string") {
        righe = JSON.parse(righe);
      }
      for (var i = 0; i < righe.length; i++) {
        delete archivioFile[bucket + "/" + righe[i].name];
      }
      return rispondi(risposta, 200, righe);
    }
  } catch (errore) {
    if (errore.code === "42501") {
      return erroreStorage(risposta, 400, 403, "Unauthorized", "new row violates row-level security policy");
    }
    if (errore.code === "23505") {
      return erroreStorage(risposta, 400, 409, "Duplicate", "The resource already exists");
    }
    return erroreStorage(risposta, 400, 500, "internal", errore.message);
  }
  return erroreStorage(risposta, 400, 400, "Invalid Request", "Operazione non prevista nel server finto");
}


// ---------------------------------------------------------------------
// Smistamento delle richieste
// ---------------------------------------------------------------------

async function gestisciRichiesta(richiesta, risposta) {
  var url = new URL(richiesta.url, "http://127.0.0.1:" + PORTA);
  if (richiesta.method === "OPTIONS") {
    return rispondi(risposta, 204);
  }
  var corpo = await leggiCorpo(richiesta);
  try {
    if (url.pathname === "/prove/codice") {
      var utente = trovaUtentePerEmail(url.searchParams.get("email"));
      if (!utente || utente.fattori.length === 0) {
        return rispondi(risposta, 404, { errore: "Nessun codice: l'utente non ha ancora iniziato l'attivazione" });
      }
      var ultimo = utente.fattori[utente.fattori.length - 1];
      return rispondi(risposta, 200, { codice: codiceTotp(ultimo.segreto, Math.floor(Date.now() / 30000)) });
    }
    if (url.pathname === "/prove/ultimo-ripristino") {
      return rispondi(risposta, 200, { link: ultimoRipristino });
    }
    if (url.pathname.indexOf("/auth/v1") === 0) {
      var chiaveAuth = richiesta.headers["apikey"] || "";
      if (chiaveAuth !== CHIAVE_PUBBLICA) {
        return erroreAuth(risposta, 401, "no_api_key", "No API key found in request");
      }
      return await gestisciAuth(richiesta, risposta, url, corpo);
    }
    var chi = chiEChiede(richiesta);
    if (chi.errore) {
      return rispondi(risposta, 401, { code: "PGRST301", message: chi.errore });
    }
    if (url.pathname.indexOf("/rest/v1/") === 0) {
      return await gestisciRest(richiesta, risposta, url, corpo, chi);
    }
    if (url.pathname.indexOf("/storage/v1/object/") === 0) {
      return await gestisciStorage(richiesta, risposta, url, corpo, chi);
    }
    return rispondi(risposta, 404, { message: "Percorso non previsto nel server finto" });
  } catch (errore) {
    console.error("[finto] errore:", errore);
    return rispondi(risposta, 500, { message: String(errore.message || errore) });
  }
}


// ---------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------

async function creaUtenteDiProva(email, nelloStaff) {
  var utente = { id: crypto.randomUUID(), email: email, password: PASSWORD_PROVA, fattori: [] };
  utenti.push(utente);
  await database.query("insert into auth.users (id, email) values ($1, $2)", [utente.id, email]);
  if (nelloStaff) {
    await database.query("insert into public.staff (user_id, nome) values ($1, $2)", [utente.id, "Proprietaria (prova)"]);
  }
  return utente;
}

async function avvia() {
  var modulo = await import("@electric-sql/pglite");
  database = new modulo.PGlite();
  await database.exec(fs.readFileSync(path.join(__dirname, "base_supabase.sql"), "utf8"));
  await database.exec(fs.readFileSync(path.join(CARTELLA_PROGETTO, "database.sql"), "utf8"));
  await creaUtenteDiProva("proprietaria@prova.local", true);
  await creaUtenteDiProva("estraneo@prova.local", false);
  var server = http.createServer(function (richiesta, risposta) {
    gestisciRichiesta(richiesta, risposta);
  });
  server.listen(PORTA, "127.0.0.1", function () {
    console.log("[finto] Supabase finto pronto su http://127.0.0.1:" + PORTA);
  });
}

avvia();
