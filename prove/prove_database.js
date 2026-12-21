// Prove del database della parafarmacia.
//
// Come si lancia (dalla cartella parafarmacia):
//   cd prove
//   npm install          (solo la prima volta)
//   node prove_database.js
//
// Usa PGlite, un Postgres vero che gira dentro Node, senza installare niente.
// Carica prove/base_supabase.sql (il Supabase finto minimo) e poi database.sql,
// e fa tanti controlli. Per ognuno scrive OK o ERRORE; alla fine il totale.
// Se anche un solo controllo fallisce, esce con il codice 1.
//
// Gli utenti si simulano come fa Supabase: dentro una transazione si mette
// il token in "request.jwt.claims" e si cambia ruolo con "set local role".

var fs = require("fs");
var path = require("path");
var pglite = require("@electric-sql/pglite");

var CARTELLA_PROVE = __dirname;
var FILE_BASE = path.join(CARTELLA_PROVE, "base_supabase.sql");
var FILE_DATABASE = path.join(CARTELLA_PROVE, "..", "database.sql");

var ID_PROPRIETARIA = "11111111-1111-4111-8111-111111111111";
var ID_ESTRANEO = "22222222-2222-4222-8222-222222222222";
var ID_INESISTENTE = "99999999-9999-4999-8999-999999999999";

// I quattro "utenti" delle prove
var ANONIMO = {
  nome: "anonimo",
  ruolo: "anon",
  token: { role: "anon" }
};
var ESTRANEO = {
  nome: "account non nello staff (con codice)",
  ruolo: "authenticated",
  token: { sub: ID_ESTRANEO, role: "authenticated", aal: "aal2" }
};
var SENZA_CODICE = {
  nome: "proprietaria senza codice (aal1)",
  ruolo: "authenticated",
  token: { sub: ID_PROPRIETARIA, role: "authenticated", aal: "aal1" }
};
var PROPRIETARIA = {
  nome: "proprietaria con codice (aal2)",
  ruolo: "authenticated",
  token: { sub: ID_PROPRIETARIA, role: "authenticated", aal: "aal2" }
};

var TABELLE = [
  "staff", "impostazioni", "clienti", "ordini", "tipi_messaggio",
  "modelli", "miei_prodotti", "avvisi", "invii", "registro"
];

var db = null;
var quantiOk = 0;
var quantiErrori = 0;


// ---------------------------------------------------------------------
// Aiuti
// ---------------------------------------------------------------------

function controlla(descrizione, condizione, dettaglio) {
  if (condizione) {
    quantiOk = quantiOk + 1;
    console.log("OK      " + descrizione);
  } else {
    quantiErrori = quantiErrori + 1;
    var riga = "ERRORE  " + descrizione;
    if (dettaglio !== undefined && dettaglio !== null) {
      riga = riga + "  -->  " + dettaglio;
    }
    console.log(riga);
  }
}

function titolo(testo) {
  console.log("");
  console.log("== " + testo + " ==");
}

// Esegue una query come un certo utente, in una transazione.
// Restituisce { righe, affette, errore }: se va bene fa commit, se no rollback.
async function come(utente, sql, parametri) {
  var risultato = { righe: [], affette: 0, errore: null };
  if (parametri === undefined) {
    parametri = [];
  }
  await db.query("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(utente.token)]);
    await db.query("set local role " + utente.ruolo);
    var r = await db.query(sql, parametri);
    risultato.righe = r.rows;
    if (r.affectedRows) {
      risultato.affette = r.affectedRows;
    }
    await db.query("commit");
  } catch (errore) {
    risultato.errore = errore;
    await db.query("rollback");
  }
  return risultato;
}

// Query come amministratore (postgres), senza token
async function admin(sql, parametri) {
  if (parametri === undefined) {
    parametri = [];
  }
  var r = await db.query(sql, parametri);
  return r.rows;
}

// Un solo valore: la colonna "v" della prima riga
async function valoreAdmin(sql, parametri) {
  var righe = await admin(sql, parametri);
  if (righe.length === 0) {
    return null;
  }
  return righe[0].v;
}

function messaggioErrore(risultato) {
  if (risultato.errore) {
    return risultato.errore.message;
  }
  return "nessun errore";
}

function deveRiuscire(descrizione, risultato) {
  controlla(descrizione, risultato.errore === null, messaggioErrore(risultato));
}

// Deve dare errore; se c'è "testoAtteso", il messaggio lo deve contenere
function deveFallire(descrizione, risultato, testoAtteso) {
  var giusto = risultato.errore !== null;
  if (giusto && testoAtteso) {
    giusto = risultato.errore.message.indexOf(testoAtteso) >= 0;
  }
  controlla(descrizione, giusto, messaggioErrore(risultato));
}

// Il primo valore della prima riga di un risultato
function primoValore(risultato) {
  if (risultato.righe.length === 0) {
    return null;
  }
  var riga = risultato.righe[0];
  var chiavi = Object.keys(riga);
  return riga[chiavi[0]];
}

function testoLungo(quanti) {
  var testo = "";
  for (var i = 0; i < quanti; i++) {
    testo = testo + "a";
  }
  return testo;
}


// ---------------------------------------------------------------------
// 1. Caricamento e struttura
// ---------------------------------------------------------------------

async function caricaTutto() {
  titolo("Caricamento");
  var base = fs.readFileSync(FILE_BASE, "utf8");
  var database = fs.readFileSync(FILE_DATABASE, "utf8");
  var errore = null;
  try {
    await db.exec(base);
  } catch (e) {
    errore = e;
  }
  controlla("base_supabase.sql si carica", errore === null, errore && errore.message);
  errore = null;
  try {
    await db.exec(database);
  } catch (e) {
    errore = e;
  }
  controlla("database.sql si carica la prima volta", errore === null, errore && errore.message);
  if (errore !== null) {
    throw new Error("database.sql non si carica: inutile andare avanti");
  }

  // gli utenti finti: la proprietaria (nello staff) e un estraneo
  await admin("insert into auth.users (id, email) values ($1, 'proprietaria@prova.it'), ($2, 'estraneo@prova.it')",
    [ID_PROPRIETARIA, ID_ESTRANEO]);
  await admin("insert into public.staff (user_id, nome) values ($1, 'Proprietaria')", [ID_PROPRIETARIA]);
}

async function provaStruttura() {
  titolo("Struttura: tabelle, RLS, funzioni, permessi");

  var righe = await admin(
    "select c.relname as nome, c.relrowsecurity as rls from pg_class c " +
    "join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'");
  var trovate = {};
  for (var i = 0; i < righe.length; i++) {
    trovate[righe[i].nome] = righe[i].rls;
  }
  for (var t = 0; t < TABELLE.length; t++) {
    controlla("la tabella " + TABELLE[t] + " esiste e ha RLS accesa", trovate[TABELLE[t]] === true);
  }
  var senzaRls = [];
  for (var j = 0; j < righe.length; j++) {
    if (!righe[j].rls) {
      senzaRls.push(righe[j].nome);
    }
  }
  controlla("nessuna tabella di public è senza RLS", senzaRls.length === 0, senzaRls.join(", "));

  // le funzioni con i nomi e i parametri esatti degli accordi
  var attese = [
    ["e_staff", "", "boolean"],
    ["sono_staff", "", "boolean"],
    ["sveglia", "", "text"],
    ["prodotto_usato", "p_nome text, p_codice text, p_a_mano boolean", "void"],
    ["cambia_stato_ordine", "p_ordine_id uuid, p_stato text", "json"],
    ["segna_cliente_invitato", "p_cliente_id uuid", "void"],
    ["crea_coda_avviso", "p_tipo_id uuid, p_testo text, p_immagine text, p_data date, p_clienti uuid[]", "uuid"],
    ["segna_invio", "p_invio_id uuid, p_saltato boolean, p_con_frase_salva boolean", "json"],
    ["invii_di_oggi", "", "integer"],
    ["dati_cliente", "p_cliente_id uuid", "json"],
    ["copia_di_tutto", "", "json"],
    ["pulizia_automatica", "", "json"]
  ];
  var funzioni = await admin(
    "select p.oid, p.proname as nome, pg_get_function_identity_arguments(p.oid) as argomenti, " +
    "pg_get_function_result(p.oid) as risultato, p.prosecdef as definer, " +
    "array_to_string(p.proconfig, ',') as config " +
    "from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'");
  for (var a = 0; a < attese.length; a++) {
    var trovata = null;
    for (var f = 0; f < funzioni.length; f++) {
      if (funzioni[f].nome === attese[a][0]) {
        trovata = funzioni[f];
      }
    }
    var descrizione = "funzione " + attese[a][0] + "(" + attese[a][1] + ") -> " + attese[a][2];
    if (trovata === null) {
      controlla(descrizione, false, "non trovata");
    } else {
      controlla(descrizione,
        trovata.argomenti === attese[a][1] && trovata.risultato === attese[a][2],
        trovata.argomenti + " -> " + trovata.risultato);
    }
  }

  // ogni funzione security definer ha il search_path fisso
  var senzaPercorso = [];
  for (var s = 0; s < funzioni.length; s++) {
    if (funzioni[s].definer) {
      if (!funzioni[s].config || funzioni[s].config.indexOf("search_path=") < 0) {
        senzaPercorso.push(funzioni[s].nome);
      }
    }
  }
  controlla("ogni funzione security definer ha search_path fisso", senzaPercorso.length === 0, senzaPercorso.join(", "));

  // permessi di esecuzione
  var perAnon = [];
  var perAutenticati = [];
  for (var k = 0; k < funzioni.length; k++) {
    var anonPuo = await valoreAdmin("select has_function_privilege('anon', $1::oid, 'execute') as v", [funzioni[k].oid]);
    var autPuo = await valoreAdmin("select has_function_privilege('authenticated', $1::oid, 'execute') as v", [funzioni[k].oid]);
    if (anonPuo) {
      perAnon.push(funzioni[k].nome);
    }
    if (autPuo) {
      perAutenticati.push(funzioni[k].nome);
    }
  }
  perAutenticati.sort();
  controlla("anon può eseguire solo sveglia()", perAnon.length === 1 && perAnon[0] === "sveglia", perAnon.join(", "));
  var attesePerAutenticati = ["cambia_stato_ordine", "copia_di_tutto", "crea_coda_avviso", "dati_cliente", "e_staff",
    "invii_di_oggi", "prodotto_usato", "segna_cliente_invitato", "segna_invio", "sono_staff", "sveglia"];
  controlla("authenticated può eseguire solo le funzioni dell'app (non pulizia_automatica né i trigger)",
    perAutenticati.join(",") === attesePerAutenticati.join(","), perAutenticati.join(", "));
  var pubblicoPulizia = await valoreAdmin(
    "select has_function_privilege('public', 'public.pulizia_automatica()', 'execute') as v");
  controlla("pulizia_automatica non è concessa a PUBLIC", pubblicoPulizia === false);

  // permessi sulle tabelle
  var anonTabelle = [];
  for (var x = 0; x < TABELLE.length; x++) {
    var puo = await valoreAdmin(
      "select has_table_privilege('anon', $1, 'select,insert,update,delete,truncate,references,trigger') as v",
      ["public." + TABELLE[x]]);
    if (puo) {
      anonTabelle.push(TABELLE[x]);
    }
  }
  controlla("anon non ha nessun permesso su nessuna tabella", anonTabelle.length === 0, anonTabelle.join(", "));
  var registroScrivibile = await valoreAdmin(
    "select has_table_privilege('authenticated', 'public.registro', 'insert,update,delete,truncate') as v");
  controlla("authenticated non può scrivere nel registro (solo select)", registroScrivibile === false);
  var sequenza = await valoreAdmin(
    "select has_sequence_privilege('authenticated', 'public.registro_id_seq', 'usage,select,update') as v");
  controlla("authenticated non usa la sequenza del registro", sequenza === false);

  // dati di partenza
  var tipi = await admin("select chiave, nome, destinatari, ordine, di_base from public.tipi_messaggio order by ordine");
  var tipiTesto = "";
  for (var y = 0; y < tipi.length; y++) {
    tipiTesto = tipiTesto + tipi[y].chiave + "/" + tipi[y].nome + "/" + tipi[y].destinatari + "/" + tipi[y].ordine + "/" + tipi[y].di_base + ";";
  }
  controlla("i 5 tipi di base ci sono, giusti",
    tipiTesto === "ordine_arrivato/Ordine arrivato/singolo/1/true;offerta/Offerta/consenso/2/true;" +
    "giornata/Giornata speciale/consenso/3/true;chiusura/Chiusura/consenso_e_ordini/4/true;altro/Altro/consenso/5/true;", tipiTesto);
  var modelli = await valoreAdmin("select count(*)::int as v from public.modelli");
  controlla("ci sono gli 8 modelli di partenza", modelli === 8, modelli);
  var preferiti = await admin(
    "select t.chiave, count(*) filter (where m.preferito)::int as quanti from public.tipi_messaggio t " +
    "join public.modelli m on m.tipo_id = t.id group by t.chiave");
  var tuttiUno = preferiti.length === 5;
  for (var z = 0; z < preferiti.length; z++) {
    if (preferiti[z].quanti !== 1) {
      tuttiUno = false;
    }
  }
  controlla("un preferito per ogni tipo di base", tuttiUno);
  var completo = await valoreAdmin("select testo as v from public.modelli where nome = 'Avviso completo'");
  controlla("il testo di 'Avviso completo' è quello degli accordi",
    completo === "Buongiorno {nome}, il suo ordine è arrivato alla {negozio}. Può passare a ritirarlo negli orari di apertura: {orari}. Grazie!");

  var imp = await admin("select * from public.impostazioni");
  controlla("c'è una sola riga di impostazioni con id 1", imp.length === 1 && imp[0].id === 1);
  controlla("impostazioni con i valori di partenza",
    imp[0].nome_negozio === "Parafarmacia Ávila" && imp[0].mesi_conservazione === 24 && imp[0].limite_giornaliero === 40 &&
    imp[0].whatsapp_pc === "web" && imp[0].frase_salva_attiva === true &&
    imp[0].frase_salva_numero === "Salvi questo numero in rubrica per ricevere i nostri avvisi." &&
    imp[0].frase_stop === "Per non ricevere più questi messaggi risponda STOP.");

  var bucket = await admin("select * from storage.buckets where id = 'immagini'");
  controlla("lo spazio 'immagini' esiste, privato, 2 MB, solo jpeg/png/webp",
    bucket.length === 1 && bucket[0].public === false && Number(bucket[0].file_size_limit) === 2097152 &&
    bucket[0].allowed_mime_types.join(",") === "image/jpeg,image/png,image/webp");
  var regole = await valoreAdmin(
    "select count(*)::int as v from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'immagini_staff_%'");
  controlla("ci sono le 4 regole per lo spazio immagini", regole === 4, regole);
}


// ---------------------------------------------------------------------
// 2. La proprietaria con il codice può fare tutto
// ---------------------------------------------------------------------

var DATI = {};

async function provaProprietaria() {
  titolo("Proprietaria con codice: può fare tutto");

  var r = await come(PROPRIETARIA, "select public.sono_staff() as a, public.e_staff() as b");
  controlla("sono_staff() e e_staff() sono true", r.errore === null && r.righe[0].a === true && r.righe[0].b === true, messaggioErrore(r));

  for (var i = 0; i < TABELLE.length; i++) {
    r = await come(PROPRIETARIA, "select count(*)::int as n from public." + TABELLE[i]);
    deveRiuscire("legge la tabella " + TABELLE[i], r);
  }
  r = await come(PROPRIETARIA, "select * from public.staff");
  controlla("legge la propria riga di staff", r.righe.length === 1 && r.righe[0].user_id === ID_PROPRIETARIA);

  // clienti
  r = await come(PROPRIETARIA, "insert into public.clienti (nome, telefono, consenso) values ('Maria', '393331111111', true) returning *");
  deveRiuscire("aggiunge la cliente Maria (con consenso)", r);
  DATI.maria = r.righe[0].id;
  controlla("consenso_data messa da sola", r.righe[0].consenso_data !== null);
  controlla("cognome e note vuoti di partenza", r.righe[0].cognome === "" && r.righe[0].note === "");
  r = await come(PROPRIETARIA, "insert into public.clienti (nome, telefono) values ('Luca', '393332222222') returning id");
  DATI.luca = r.righe[0].id;
  r = await come(PROPRIETARIA, "insert into public.clienti (nome, telefono, cognome, note) values ('Anna', '393333333333', null, null) returning *");
  deveRiuscire("cognome e note null diventano testo vuoto", r);
  DATI.anna = r.righe[0].id;
  r = await come(PROPRIETARIA, "insert into public.clienti (nome, telefono, consenso) values ('Mamma', '393331111111', true) returning id");
  deveRiuscire("due clienti possono avere lo stesso numero", r);
  DATI.mamma = r.righe[0].id;

  // consenso_data cambia quando cambia il consenso
  await admin("update public.clienti set consenso_data = '2020-06-15 12:00:00+00' where id = $1", [DATI.luca]);
  r = await come(PROPRIETARIA, "update public.clienti set note = 'nota' where id = $1 returning consenso_data", [DATI.luca]);
  controlla("consenso_data non cambia se il consenso resta uguale", new Date(r.righe[0].consenso_data).getUTCFullYear() === 2020);
  r = await come(PROPRIETARIA, "update public.clienti set consenso = true where id = $1 returning consenso_data", [DATI.luca]);
  controlla("consenso_data si aggiorna quando cambia il consenso", new Date(r.righe[0].consenso_data).getUTCFullYear() > 2020);
  await come(PROPRIETARIA, "update public.clienti set consenso = false where id = $1", [DATI.luca]);

  // aggiornato
  await admin("update public.clienti set aggiornato = '2020-01-01' where id = $1", [DATI.maria]);
  r = await come(PROPRIETARIA, "update public.clienti set note = 'abita vicino' where id = $1 returning aggiornato", [DATI.maria]);
  controlla("'aggiornato' si mette da solo", r.errore === null && new Date(r.righe[0].aggiornato).getUTCFullYear() > 2020, messaggioErrore(r));

  // ordini
  r = await come(PROPRIETARIA,
    "insert into public.ordini (cliente_id, prodotto, prodotto_codice, quantita) values ($1, 'Tachipirina 500 mg', 'AIC:012745016', 2) returning *",
    [DATI.anna]);
  deveRiuscire("aggiunge un ordine per Anna", r);
  DATI.ordineAnna = r.righe[0].id;
  var ultimo = await valoreAdmin("select ultimo_ordine as v from public.clienti where id = $1", [DATI.anna]);
  controlla("clienti.ultimo_ordine si aggiorna da solo", ultimo !== null);

  r = await come(PROPRIETARIA, "select public.cambia_stato_ordine($1, 'arrivato') as r", [DATI.ordineAnna]);
  deveRiuscire("cambia_stato_ordine -> arrivato", r);
  var riga = primoValore(r);
  controlla("restituisce la riga (json) con stato arrivato e avvisato_il",
    riga !== null && riga.id === DATI.ordineAnna && riga.stato === "arrivato" && riga.avvisato_il !== null);
  var primoAvviso = riga.avvisato_il;
  await come(PROPRIETARIA, "select public.cambia_stato_ordine($1, 'in_attesa')", [DATI.ordineAnna]);
  r = await come(PROPRIETARIA, "select public.cambia_stato_ordine($1, 'arrivato') as r", [DATI.ordineAnna]);
  controlla("avvisato_il non cambia se c'era già", primoValore(r).avvisato_il === primoAvviso);
  r = await come(PROPRIETARIA, "select public.cambia_stato_ordine($1, 'ritirato') as r", [DATI.ordineAnna]);
  controlla("ritirato -> ritirato_il messo", primoValore(r).stato === "ritirato" && primoValore(r).ritirato_il !== null);
  r = await come(PROPRIETARIA, "select public.cambia_stato_ordine($1, 'perso') as r", [DATI.ordineAnna]);
  deveFallire("cambia_stato_ordine rifiuta uno stato sconosciuto", r, "Stato non valido");
  r = await come(PROPRIETARIA, "select public.cambia_stato_ordine($1, 'arrivato') as r", [ID_INESISTENTE]);
  deveFallire("cambia_stato_ordine: ordine inesistente dà errore", r, "non trovato");
  r = await come(PROPRIETARIA, "update public.ordini set stato = 'arrivato' where id = $1 returning ritirato_il", [DATI.ordineAnna]);
  controlla("tornando indietro da ritirato la data di ritiro si toglie", r.errore === null && r.righe[0].ritirato_il === null);

  // un secondo ordine di Anna resta in attesa (serve per la chiusura)
  r = await come(PROPRIETARIA, "insert into public.ordini (cliente_id, prodotto) values ($1, 'Cerotti') returning id", [DATI.anna]);
  DATI.ordineAnna2 = r.righe[0].id;
  // l'ordine di Maria, poi ritirato
  r = await come(PROPRIETARIA, "insert into public.ordini (cliente_id, prodotto) values ($1, 'Termometro') returning id", [DATI.maria]);
  DATI.ordineMaria = r.righe[0].id;
  await come(PROPRIETARIA, "update public.ordini set stato = 'ritirato' where id = $1", [DATI.ordineMaria]);

  r = await come(PROPRIETARIA, "select public.segna_cliente_invitato($1)", [DATI.luca]);
  deveRiuscire("segna_cliente_invitato", r);
  var invitato = await valoreAdmin("select invitato_a_salvare as v from public.clienti where id = $1", [DATI.luca]);
  controlla("invitato_a_salvare diventa true", invitato === true);
  r = await come(PROPRIETARIA, "select public.segna_cliente_invitato($1)", [ID_INESISTENTE]);
  deveFallire("segna_cliente_invitato: cliente inesistente dà errore", r, "non trovato");

  // prodotti
  r = await come(PROPRIETARIA, "select public.prodotto_usato('Tachipirina 500 mg', 'AIC:012745016', false)");
  deveRiuscire("prodotto_usato aggiunge un prodotto", r);
  r = await come(PROPRIETARIA, "select public.prodotto_usato('  TACHIPIRINA 500 MG ', null, false)");
  deveRiuscire("prodotto_usato con maiuscole diverse", r);
  var prodotti = await admin("select * from public.miei_prodotti");
  controlla("prodotto_usato non duplica: una riga con volte = 2 e il codice tenuto",
    prodotti.length === 1 && prodotti[0].volte === 2 && prodotti[0].codice === "AIC:012745016" && prodotti[0].nome === "Tachipirina 500 mg",
    JSON.stringify(prodotti));
  r = await come(PROPRIETARIA, "select public.prodotto_usato('Crema della casa', null, true)");
  var manuale = await valoreAdmin("select a_mano as v from public.miei_prodotti where nome = 'Crema della casa'");
  controlla("prodotto scritto a mano ha a_mano = true", r.errore === null && manuale === true);
  r = await come(PROPRIETARIA, "select public.prodotto_usato('   ', null, true)");
  deveFallire("prodotto_usato rifiuta un nome vuoto", r);
  r = await come(PROPRIETARIA, "insert into public.miei_prodotti (nome) values ('crema DELLA casa')");
  deveFallire("miei_prodotti: stesso nome con maiuscole diverse rifiutato", r, "miei_prodotti_nome_unico");
  r = await come(PROPRIETARIA, "delete from public.miei_prodotti where nome = 'Crema della casa'");
  controlla("può cancellare un suo prodotto", r.errore === null && r.affette === 1, messaggioErrore(r));

  // impostazioni
  r = await come(PROPRIETARIA, "update public.impostazioni set nome_negozio = 'Parafarmacia Verde', numero_whatsapp = '393339999999' where id = 1 returning *");
  controlla("cambia le impostazioni", r.errore === null && r.righe.length === 1 && r.righe[0].nome_negozio === "Parafarmacia Verde", messaggioErrore(r));
  r = await come(PROPRIETARIA, "insert into public.impostazioni (id) values (2)");
  deveFallire("non si aggiunge una seconda riga di impostazioni", r);
  r = await come(PROPRIETARIA, "delete from public.impostazioni");
  deveFallire("non si cancellano le impostazioni", r);

  // tipi e modelli
  var tipi = await admin("select id, chiave from public.tipi_messaggio");
  DATI.tipi = {};
  for (var t = 0; t < tipi.length; t++) {
    DATI.tipi[tipi[t].chiave] = tipi[t].id;
  }
  r = await come(PROPRIETARIA, "insert into public.tipi_messaggio (nome, destinatari) values ('Auguri di Natale', 'scelta') returning *");
  deveRiuscire("crea un tipo nuovo ('scelta')", r);
  DATI.tipoAuguri = r.righe[0].id;
  controlla("il tipo nuovo non è di base e non ha chiave", r.righe[0].di_base === false && r.righe[0].chiave === null);
  r = await come(PROPRIETARIA, "insert into public.modelli (tipo_id, nome, testo, preferito) values ($1, 'Auguri', 'Buon Natale {nome}!', true) returning id", [DATI.tipoAuguri]);
  deveRiuscire("aggiunge un modello al tipo nuovo", r);
  r = await come(PROPRIETARIA, "update public.tipi_messaggio set nome = 'Offerte della settimana' where chiave = 'offerta'");
  controlla("può rinominare un tipo di base", r.errore === null && r.affette === 1, messaggioErrore(r));
  await come(PROPRIETARIA, "update public.tipi_messaggio set nome = 'Offerta' where chiave = 'offerta'");

  // avvisi e invii si creano solo con la funzione
  r = await come(PROPRIETARIA, "insert into public.avvisi (testo) values ('ciao')");
  deveFallire("non scrive avvisi direttamente (solo con crea_coda_avviso)", r, "permission denied");
  r = await come(PROPRIETARIA, "insert into public.registro (tabella, azione) values ('x', 'INSERT')");
  deveFallire("non scrive nel registro", r, "permission denied");
  r = await come(PROPRIETARIA, "insert into public.staff (user_id) values ($1)", [ID_ESTRANEO]);
  deveFallire("non può aggiungere persone allo staff", r, "permission denied");
}


// ---------------------------------------------------------------------
// 3. Preferiti, tipi di base e vincoli
// ---------------------------------------------------------------------

async function provaPreferitiETipi() {
  titolo("Un solo preferito per tipo, tipi di base protetti");

  var tipoOrdine = DATI.tipi.ordine_arrivato;
  var breve = await valoreAdmin("select id as v from public.modelli where nome = 'Avviso breve'");
  var r = await come(PROPRIETARIA, "update public.modelli set preferito = true where id = $1", [breve]);
  deveRiuscire("segna 'Avviso breve' come preferito", r);
  var preferiti = await admin("select nome from public.modelli where tipo_id = $1 and preferito", [tipoOrdine]);
  controlla("resta un solo preferito ed è 'Avviso breve'", preferiti.length === 1 && preferiti[0].nome === "Avviso breve");
  r = await come(PROPRIETARIA, "insert into public.modelli (tipo_id, nome, testo, preferito) values ($1, 'Terzo', 'Ciao {nome}', true) returning id", [tipoOrdine]);
  deveRiuscire("aggiunge un modello già preferito", r);
  preferiti = await admin("select nome from public.modelli where tipo_id = $1 and preferito", [tipoOrdine]);
  controlla("anche così resta un solo preferito ('Terzo')", preferiti.length === 1 && preferiti[0].nome === "Terzo");
  r = await come(PROPRIETARIA, "delete from public.modelli where nome = 'Terzo'");
  await come(PROPRIETARIA, "update public.modelli set preferito = true where nome = 'Avviso completo'");

  var chiavi = ["ordine_arrivato", "offerta", "giornata", "chiusura", "altro"];
  for (var i = 0; i < chiavi.length; i++) {
    r = await come(PROPRIETARIA, "delete from public.tipi_messaggio where chiave = $1", [chiavi[i]]);
    deveFallire("il tipo di base '" + chiavi[i] + "' non si cancella", r, "non si può cancellare");
  }
  r = await come(PROPRIETARIA, "update public.tipi_messaggio set chiave = 'altro2' where chiave = 'altro'");
  deveFallire("la chiave di un tipo di base non si cambia", r);
  r = await come(PROPRIETARIA, "update public.tipi_messaggio set di_base = false where chiave = 'altro'");
  deveFallire("di_base di un tipo di base non si cambia", r);
  r = await come(PROPRIETARIA, "update public.tipi_messaggio set di_base = true where id = $1", [DATI.tipoAuguri]);
  deveFallire("un tipo creato da lei non diventa di base", r);
  r = await come(PROPRIETARIA, "insert into public.tipi_messaggio (nome, chiave, di_base) values ('Finto', 'offerta', true)");
  deveFallire("non si crea un altro tipo con una chiave di base", r);
  r = await come(PROPRIETARIA, "insert into public.tipi_messaggio (nome, di_base) values ('Finto', true)");
  deveFallire("non si crea un tipo 'di base' dall'app", r);
  r = await come(PROPRIETARIA, "insert into public.tipi_messaggio (nome, destinatari) values ('Singolo finto', 'singolo')");
  deveFallire("un tipo nuovo non può essere 'singolo'", r, "tipi_nuovi_solo_consenso");
  r = await come(PROPRIETARIA, "update public.tipi_messaggio set destinatari = 'consenso' where chiave = 'ordine_arrivato'");
  deveFallire("'Ordine arrivato' resta 'singolo'", r, "tipo di base");
  r = await come(PROPRIETARIA, "update public.tipi_messaggio set destinatari = 'consenso_e_ordini' where chiave = 'offerta'");
  deveFallire("le offerte restano solo per chi ha detto sì", r, "tipo di base");
  r = await come(PROPRIETARIA, "insert into public.tipi_messaggio (nome, destinatari) values ('Promo furba', 'consenso_e_ordini')");
  deveFallire("un tipo nuovo non può andare a chi non ha detto sì", r, "tipi_nuovi_solo_consenso");
  r = await come(PROPRIETARIA, "update public.tipi_messaggio set destinatari = 'pochi' where id = $1", [DATI.tipoAuguri]);
  deveFallire("destinatari sconosciuti rifiutati", r, "tipi_destinatari_validi");

  // un tipo creato da lei si cancella, con i suoi modelli
  r = await come(PROPRIETARIA, "insert into public.tipi_messaggio (nome) values ('Da cancellare') returning id");
  var daCancellare = r.righe[0].id;
  await come(PROPRIETARIA, "insert into public.modelli (tipo_id, nome, testo) values ($1, 'M', 'Testo')", [daCancellare]);
  r = await come(PROPRIETARIA, "delete from public.tipi_messaggio where id = $1", [daCancellare]);
  var rimasti = await valoreAdmin("select count(*)::int as v from public.modelli where tipo_id = $1", [daCancellare]);
  controlla("un tipo creato da lei si cancella, e i suoi modelli con lui", r.errore === null && r.affette === 1 && rimasti === 0, messaggioErrore(r));
}

async function provaVincoli() {
  titolo("Vincoli su telefono, lunghezze, stati e numeri");

  var casi = [
    ["telefono con il +", "insert into public.clienti (nome, telefono) values ('X', '+393331234567')", "clienti_telefono_valido"],
    ["telefono con spazi", "insert into public.clienti (nome, telefono) values ('X', '39 333 1234567')", "clienti_telefono_valido"],
    ["telefono con lettere", "insert into public.clienti (nome, telefono) values ('X', '39333123456a')", "clienti_telefono_valido"],
    ["telefono di 7 cifre", "insert into public.clienti (nome, telefono) values ('X', '1234567')", "clienti_telefono_valido"],
    ["telefono di 16 cifre", "insert into public.clienti (nome, telefono) values ('X', '1234567890123456')", "clienti_telefono_valido"],
    ["nome cliente vuoto", "insert into public.clienti (nome, telefono) values ('', '393331234567')", "clienti_nome_valido"],
    ["nome cliente di soli spazi", "insert into public.clienti (nome, telefono) values ('   ', '393331234567')", "clienti_nome_valido"],
    ["nome cliente di 81 caratteri", "insert into public.clienti (nome, telefono) values ('" + testoLungo(81) + "', '393331234567')", "clienti_nome_valido"],
    ["cognome di 81 caratteri", "insert into public.clienti (nome, cognome, telefono) values ('X', '" + testoLungo(81) + "', '393331234567')", "clienti_cognome_valido"],
    ["note cliente di 501 caratteri", "insert into public.clienti (nome, telefono, note) values ('X', '393331234567', '" + testoLungo(501) + "')", "clienti_note_valide"],
    ["stato ordine sconosciuto", "update public.ordini set stato = 'boh' where id = '" + DATI.ordineAnna2 + "'", "ordini_stato_valido"],
    ["quantità 0", "update public.ordini set quantita = 0 where id = '" + DATI.ordineAnna2 + "'", "ordini_quantita_valida"],
    ["quantità 1000", "update public.ordini set quantita = 1000 where id = '" + DATI.ordineAnna2 + "'", "ordini_quantita_valida"],
    ["prodotto vuoto", "update public.ordini set prodotto = '' where id = '" + DATI.ordineAnna2 + "'", "ordini_prodotto_valido"],
    ["prodotto di 201 caratteri", "update public.ordini set prodotto = '" + testoLungo(201) + "' where id = '" + DATI.ordineAnna2 + "'", "ordini_prodotto_valido"],
    ["codice prodotto di 41 caratteri", "update public.ordini set prodotto_codice = '" + testoLungo(41) + "' where id = '" + DATI.ordineAnna2 + "'", "ordini_codice_valido"],
    ["mesi di conservazione 5", "update public.impostazioni set mesi_conservazione = 5 where id = 1", "impostazioni_mesi_validi"],
    ["mesi di conservazione 121", "update public.impostazioni set mesi_conservazione = 121 where id = 1", "impostazioni_mesi_validi"],
    ["limite giornaliero 4", "update public.impostazioni set limite_giornaliero = 4 where id = 1", "impostazioni_limite_valido"],
    ["limite giornaliero 501", "update public.impostazioni set limite_giornaliero = 501 where id = 1", "impostazioni_limite_valido"],
    ["whatsapp_pc sconosciuto", "update public.impostazioni set whatsapp_pc = 'telegram' where id = 1", "impostazioni_whatsapp_pc_valido"],
    ["numero whatsapp con il +", "update public.impostazioni set numero_whatsapp = '+393331234567' where id = 1", "impostazioni_numero_valido"],
    ["nome negozio vuoto", "update public.impostazioni set nome_negozio = '' where id = 1", "impostazioni_nome_valido"],
    ["orari di 201 caratteri", "update public.impostazioni set orari = '" + testoLungo(201) + "' where id = 1", "impostazioni_orari_validi"],
    ["frase stop di 301 caratteri", "update public.impostazioni set frase_stop = '" + testoLungo(301) + "' where id = 1", "impostazioni_frase_stop_valida"],
    ["testo modello vuoto", "update public.modelli set testo = '' where nome = 'Avviso breve'", "modelli_testo_valido"],
    ["testo modello di 2001 caratteri", "update public.modelli set testo = '" + testoLungo(2001) + "' where nome = 'Avviso breve'", "modelli_testo_valido"],
    ["nome modello di 61 caratteri", "update public.modelli set nome = '" + testoLungo(61) + "' where nome = 'Avviso breve'", "modelli_nome_valido"],
    ["percorso immagine di 201 caratteri", "update public.modelli set immagine = '" + testoLungo(201) + "' where nome = 'Avviso breve'", "modelli_immagine_"],
    ["nome tipo di 61 caratteri", "insert into public.tipi_messaggio (nome) values ('" + testoLungo(61) + "')", "tipi_nome_valido"],
    ["nome tipo doppio", "insert into public.tipi_messaggio (nome) values ('Offerta')", "tipi_messaggio_nome_key"],
    ["nome prodotto di 201 caratteri", "insert into public.miei_prodotti (nome) values ('" + testoLungo(201) + "')", "miei_prodotti_nome_valido"]
  ];
  for (var i = 0; i < casi.length; i++) {
    var r = await come(PROPRIETARIA, casi[i][1]);
    deveFallire("rifiutato: " + casi[i][0], r, casi[i][2]);
  }

  var giusti = [
    ["telefono di 8 cifre", "insert into public.clienti (nome, telefono) values ('Otto', '12345678')"],
    ["telefono di 15 cifre", "insert into public.clienti (nome, telefono) values ('Quindici', '123456789012345')"],
    ["nome di 80 caratteri", "insert into public.clienti (nome, telefono) values ('" + testoLungo(80) + "', '393331234567')"],
    ["numero whatsapp vuoto", "update public.impostazioni set numero_whatsapp = '' where id = 1"],
    ["mesi di conservazione 6 e 120", "update public.impostazioni set mesi_conservazione = 120 where id = 1"]
  ];
  for (var j = 0; j < giusti.length; j++) {
    var g = await come(PROPRIETARIA, giusti[j][1]);
    deveRiuscire("accettato: " + giusti[j][0], g);
  }
  await come(PROPRIETARIA, "update public.impostazioni set mesi_conservazione = 24 where id = 1");
  await come(PROPRIETARIA, "delete from public.clienti where nome in ('Otto', 'Quindici') or char_length(nome) = 80");
}


// ---------------------------------------------------------------------
// 4. Avvisi: crea_coda_avviso, segna_invio, invii_di_oggi
// ---------------------------------------------------------------------

async function provaAvvisi() {
  titolo("Avvisi e coda");

  // Maria e Mamma hanno il consenso; Luca no; Anna no ma ha un ordine in attesa
  var r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Offerte {nome}', null, null, $2) as id",
    [DATI.tipi.offerta, [DATI.maria, DATI.luca]]);
  deveFallire("offerta: rifiuta un cliente senza consenso (Luca)", r, "consenso");
  var avvisi = await valoreAdmin("select count(*)::int as v from public.avvisi");
  controlla("se un cliente non va bene non si crea niente", avvisi === 0, avvisi);

  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Offerte {nome}', null, null, $2) as id",
    [DATI.tipi.offerta, [DATI.anna]]);
  deveFallire("offerta: rifiuta anche chi ha solo un ordine aperto (Anna)", r, "consenso");

  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Offerte {nome}', 'avvisi/abc.jpg', null, $2) as id",
    [DATI.tipi.offerta, [DATI.maria, DATI.mamma, DATI.maria]]);
  deveRiuscire("offerta: accetta chi ha il consenso", r);
  DATI.avvisoOfferta = primoValore(r);
  var invii = await admin("select cliente_id, posizione from public.invii where avviso_id = $1 order by posizione", [DATI.avvisoOfferta]);
  controlla("gli invii sono nell'ordine dato, senza doppioni",
    invii.length === 2 && invii[0].cliente_id === DATI.maria && invii[0].posizione === 1 &&
    invii[1].cliente_id === DATI.mamma && invii[1].posizione === 2, JSON.stringify(invii));
  var avviso = await admin("select * from public.avvisi where id = $1", [DATI.avvisoOfferta]);
  controlla("l'avviso ha stato in_corso, tipo_nome e immagine",
    avviso[0].stato === "in_corso" && avviso[0].tipo_nome === "Offerta" && avviso[0].immagine === "avvisi/abc.jpg");

  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Chiusi {data}', null, '2026-12-27', $2) as id",
    [DATI.tipi.chiusura, [DATI.maria, DATI.anna]]);
  deveRiuscire("chiusura: accetta chi ha il consenso e chi ha un ordine in attesa (Anna)", r);
  DATI.avvisoChiusura = primoValore(r);
  var data = await valoreAdmin("select data_avviso::text as v from public.avvisi where id = $1", [DATI.avvisoChiusura]);
  controlla("la data dell'avviso è salvata", data === "2026-12-27", data);
  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Chiusi', null, null, $2) as id",
    [DATI.tipi.chiusura, [DATI.luca]]);
  deveFallire("chiusura: rifiuta chi non ha consenso né ordini aperti (Luca)", r, "ordini da ritirare");

  // un ordine 'arrivato' conta come aperto
  await admin("update public.ordini set stato = 'arrivato' where id = $1", [DATI.ordineAnna2]);
  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Chiusi', null, null, $2) as id",
    [DATI.tipi.chiusura, [DATI.anna]]);
  deveRiuscire("chiusura: anche un ordine 'arrivato' conta come aperto", r);
  await admin("delete from public.avvisi where id = $1", [primoValore(r)]);
  await admin("update public.ordini set stato = 'in_attesa', avvisato_il = null where id = $1", [DATI.ordineAnna2]);

  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Auguri {nome}', null, null, $2) as id",
    [DATI.tipoAuguri, [DATI.luca]]);
  deveFallire("scelta: rifiuta chi non ha il consenso", r, "consenso");
  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Auguri {nome}', null, null, $2) as id",
    [DATI.tipoAuguri, [DATI.mamma]]);
  deveRiuscire("scelta: accetta un cliente con il consenso", r);
  DATI.avvisoAuguri = primoValore(r);

  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Arrivato', null, null, $2) as id",
    [DATI.tipi.ordine_arrivato, [DATI.maria]]);
  deveFallire("rifiuta il tipo 'singolo' (ordine arrivato)", r, "un cliente alla volta");
  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Ciao', null, null, $2) as id",
    [DATI.tipi.offerta, []]);
  deveFallire("rifiuta un elenco di clienti vuoto", r, "almeno un cliente");
  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Ciao', null, null, $2) as id",
    [DATI.tipi.offerta, [ID_INESISTENTE]]);
  deveFallire("rifiuta un cliente inesistente", r, "non trovato");
  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Ciao', null, null, $2) as id",
    [ID_INESISTENTE, [DATI.maria]]);
  deveFallire("rifiuta un tipo inesistente", r, "non trovato");
  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, '  ', null, null, $2) as id",
    [DATI.tipi.offerta, [DATI.maria]]);
  deveFallire("rifiuta un testo vuoto", r, "vuoto");

  // segna_invio sulla coda della chiusura: Maria mandata (con frase), Anna saltata
  var codaChiusura = await admin("select id, cliente_id from public.invii where avviso_id = $1 order by posizione", [DATI.avvisoChiusura]);
  r = await come(PROPRIETARIA, "select public.segna_invio($1, false, true) as r", [codaChiusura[0].id]);
  deveRiuscire("segna_invio: mandato", r);
  var esito = primoValore(r);
  controlla("segna_invio restituisce {fatti:1, totale:2, finito:false}",
    esito !== null && esito.fatti === 1 && esito.totale === 2 && esito.finito === false, JSON.stringify(esito));
  var invitata = await valoreAdmin("select invitato_a_salvare as v from public.clienti where id = $1", [DATI.maria]);
  controlla("con la frase per salvare il numero, Maria risulta invitata", invitata === true);
  var inviato = await valoreAdmin("select inviato_il as v from public.invii where id = $1", [codaChiusura[0].id]);
  controlla("inviato_il messo", inviato !== null);
  r = await come(PROPRIETARIA, "select public.segna_invio($1, true, true) as r", [codaChiusura[1].id]);
  esito = primoValore(r);
  controlla("segna_invio: saltato -> {fatti:2, totale:2, finito:true}",
    r.errore === null && esito.fatti === 2 && esito.totale === 2 && esito.finito === true, messaggioErrore(r) + " " + JSON.stringify(esito));
  var annaInvitata = await valoreAdmin("select invitato_a_salvare as v from public.clienti where id = $1", [DATI.anna]);
  controlla("un cliente saltato non risulta invitato", annaInvitata === false);
  avviso = await admin("select stato, finito_il from public.avvisi where id = $1", [DATI.avvisoChiusura]);
  controlla("finita la coda, l'avviso diventa 'finito' con la data", avviso[0].stato === "finito" && avviso[0].finito_il !== null);
  var saltato = await admin("select saltato, inviato_il from public.invii where id = $1", [codaChiusura[1].id]);
  controlla("l'invio saltato ha saltato = true e nessuna data", saltato[0].saltato === true && saltato[0].inviato_il === null);

  // coda dell'offerta: mandato senza frase
  var codaOfferta = await admin("select id from public.invii where avviso_id = $1 order by posizione", [DATI.avvisoOfferta]);
  r = await come(PROPRIETARIA, "select public.segna_invio($1, false, false) as r", [codaOfferta[1].id]);
  var mamma = await valoreAdmin("select invitato_a_salvare as v from public.clienti where id = $1", [DATI.mamma]);
  controlla("senza la frase, il cliente non risulta invitato", r.errore === null && mamma === false);
  r = await come(PROPRIETARIA, "select public.segna_invio($1, false, false) as r", [ID_INESISTENTE]);
  deveFallire("segna_invio: invio inesistente dà errore", r, "non trovato");

  // avviso annullato: non si segna più niente
  await come(PROPRIETARIA, "update public.avvisi set stato = 'annullato' where id = $1", [DATI.avvisoAuguri]);
  var codaAuguri = await admin("select id from public.invii where avviso_id = $1", [DATI.avvisoAuguri]);
  r = await come(PROPRIETARIA, "select public.segna_invio($1, false, false) as r", [codaAuguri[0].id]);
  deveFallire("segna_invio su un avviso annullato dà errore", r, "annullato");

  // invii e registro non si toccano a mano
  r = await come(PROPRIETARIA, "update public.invii set inviato_il = now() where id = $1", [codaAuguri[0].id]);
  deveFallire("gli invii non si modificano direttamente (solo segna_invio)", r, "permission denied");

  // invii_di_oggi
  r = await come(PROPRIETARIA, "select public.invii_di_oggi() as n");
  var oggi = primoValore(r);
  var atteso = await valoreAdmin(
    "select ((select count(*) from public.invii where (inviato_il at time zone 'Europe/Rome')::date = (now() at time zone 'Europe/Rome')::date) + " +
    "(select count(*) from public.ordini where (avvisato_il at time zone 'Europe/Rome')::date = (now() at time zone 'Europe/Rome')::date))::int as v");
  controlla("invii_di_oggi conta coda + ordini avvisati oggi (" + atteso + ")", r.errore === null && oggi === atteso && oggi >= 3, messaggioErrore(r) + " " + oggi);
  await admin("insert into public.ordini (cliente_id, prodotto, stato, avvisato_il) values ($1, 'Vecchio', 'arrivato', now() - interval '2 days')", [DATI.maria]);
  r = await come(PROPRIETARIA, "select public.invii_di_oggi() as n");
  controlla("invii_di_oggi non conta i giorni passati", primoValore(r) === oggi, primoValore(r));
}


// ---------------------------------------------------------------------
// 5. dati_cliente, copia_di_tutto, immagini
// ---------------------------------------------------------------------

async function provaDatiECopia() {
  titolo("Dati del cliente e copia di sicurezza");

  var r = await come(PROPRIETARIA, "select public.dati_cliente($1) as r", [DATI.anna]);
  deveRiuscire("dati_cliente", r);
  var dati = primoValore(r);
  controlla("dati_cliente: il cliente, i suoi 2 ordini e l'avviso ricevuto",
    dati !== null && dati.cliente.nome === "Anna" && dati.ordini.length === 2 && dati.avvisi_ricevuti.length === 1 &&
    dati.avvisi_ricevuti[0].saltato === true, JSON.stringify(dati));
  r = await come(PROPRIETARIA, "select public.dati_cliente($1) as r", [ID_INESISTENTE]);
  deveFallire("dati_cliente: cliente inesistente dà errore", r, "non trovato");

  var prima = await valoreAdmin("select ultima_copia as v from public.impostazioni");
  controlla("all'inizio ultima_copia è vuota", prima === null);
  r = await come(PROPRIETARIA, "select public.copia_di_tutto() as r");
  deveRiuscire("copia_di_tutto", r);
  var copia = primoValore(r);
  var chiavi = ["impostazioni", "staff", "clienti", "ordini", "tipi_messaggio", "modelli", "miei_prodotti", "avvisi", "invii"];
  var mancano = [];
  for (var i = 0; i < chiavi.length; i++) {
    if (copia === null || copia[chiavi[i]] === undefined) {
      mancano.push(chiavi[i]);
    }
  }
  controlla("copia_di_tutto contiene tutte le tabelle", mancano.length === 0, mancano.join(", "));
  controlla("copia_di_tutto non contiene il registro", copia !== null && copia.registro === undefined);
  var clientiVeri = await valoreAdmin("select count(*)::int as v from public.clienti");
  controlla("copia_di_tutto ha tutti i clienti", copia.clienti.length === clientiVeri);
  var dopo = await valoreAdmin("select ultima_copia as v from public.impostazioni");
  controlla("copia_di_tutto aggiorna impostazioni.ultima_copia", dopo !== null && copia.impostazioni.ultima_copia !== null);
}

async function provaImmagini() {
  titolo("Spazio immagini (storage.objects)");

  await admin("insert into storage.buckets (id, name, public) values ('altro', 'altro', true) on conflict do nothing");
  var r = await come(PROPRIETARIA,
    "insert into storage.objects (bucket_id, name) values ('immagini', 'modelli/3f2a1b4c-1111-4111-8111-111111111111.jpg') returning id");
  deveRiuscire("la proprietaria carica un'immagine in modelli/", r);
  r = await come(PROPRIETARIA, "insert into storage.objects (bucket_id, name) values ('immagini', 'avvisi/abc.jpg')");
  deveRiuscire("la proprietaria carica un'immagine in avvisi/", r);
  r = await come(PROPRIETARIA, "insert into storage.objects (bucket_id, name) values ('immagini', 'altro/x.jpg')");
  deveFallire("non si carica fuori da modelli/ e avvisi/", r, "row-level security");
  r = await come(PROPRIETARIA, "insert into storage.objects (bucket_id, name) values ('immagini', 'modelli/../x.jpg')");
  deveFallire("non si carica con un nome strano (../)", r, "row-level security");
  r = await come(PROPRIETARIA, "insert into storage.objects (bucket_id, name) values ('immagini', 'modelli/x.svg')");
  deveFallire("non si carica un file .svg", r, "row-level security");
  r = await come(PROPRIETARIA, "insert into storage.objects (bucket_id, name) values ('altro', 'modelli/x.jpg')");
  deveFallire("non si carica in un altro spazio", r, "row-level security");
  r = await come(PROPRIETARIA, "select name from storage.objects where bucket_id = 'immagini'");
  controlla("la proprietaria vede le sue 2 immagini", r.righe.length === 2, r.righe.length);
  r = await come(PROPRIETARIA, "delete from storage.objects where name = 'avvisi/abc.jpg'");
  controlla("la proprietaria cancella un'immagine", r.errore === null && r.affette === 1, messaggioErrore(r));
}


// ---------------------------------------------------------------------
// 6. Chi non deve vedere niente: anonimo, estraneo, proprietaria senza codice
// ---------------------------------------------------------------------

function chiamateRpc() {
  var chiamate = [
    ["prodotto_usato", "select public.prodotto_usato('Prova intrusa', null, true)", []],
    ["cambia_stato_ordine", "select public.cambia_stato_ordine($1, 'annullato')", [DATI.ordineAnna2]],
    ["segna_cliente_invitato", "select public.segna_cliente_invitato($1)", [DATI.anna]],
    ["crea_coda_avviso", "select public.crea_coda_avviso($1, 'Intruso', null, null, $2)", [DATI.tipi.offerta, [DATI.maria]]],
    ["segna_invio", "select public.segna_invio($1, false, true)", [DATI.invioAperto]],
    ["invii_di_oggi", "select public.invii_di_oggi()", []],
    ["dati_cliente", "select public.dati_cliente($1)", [DATI.maria]],
    ["copia_di_tutto", "select public.copia_di_tutto()", []]
  ];
  return chiamate;
}

// Una "fotografia" dei dati, per vedere che nessuno ha cambiato niente
async function fotografia() {
  var righe = await admin(
    "select (select count(*) from public.clienti)::text || '/' || (select count(*) from public.ordini)::text || '/' || " +
    "(select count(*) from public.avvisi)::text || '/' || (select count(*) from public.invii where inviato_il is not null or saltato)::text || '/' || " +
    "(select count(*) from public.miei_prodotti)::text || '/' || (select count(*) from public.tipi_messaggio)::text || '/' || " +
    "(select count(*) from public.modelli)::text || '/' || (select count(*) from storage.objects)::text || '/' || " +
    "(select string_agg(stato, ',' order by id) from public.ordini) || '/' || " +
    "(select nome_negozio || coalesce(ultima_copia::text, '') from public.impostazioni) || '/' || " +
    "(select count(*) from public.clienti where invitato_a_salvare)::text as v");
  return righe[0].v;
}

async function provaChiNonPuo(utente) {
  titolo("Non vede e non scrive niente: " + utente.nome);
  var anonimo = utente.ruolo === "anon";
  var primaFoto = await fotografia();

  // tabelle
  for (var i = 0; i < TABELLE.length; i++) {
    var r = await come(utente, "select * from public." + TABELLE[i]);
    if (anonimo) {
      deveFallire("non legge " + TABELLE[i], r, "permission denied");
    } else {
      controlla("non legge " + TABELLE[i] + " (0 righe)", r.errore === null && r.righe.length === 0, messaggioErrore(r) + " righe: " + r.righe.length);
    }
  }
  var scritture = [
    ["aggiunge un cliente", "insert into public.clienti (nome, telefono) values ('Intruso', '393330000000')"],
    ["aggiunge un ordine", "insert into public.ordini (cliente_id, prodotto) values ('" + DATI.maria + "', 'Intruso')"],
    ["aggiunge un tipo", "insert into public.tipi_messaggio (nome) values ('Intruso')"],
    ["aggiunge un modello", "insert into public.modelli (tipo_id, nome, testo) values ('" + DATI.tipi.offerta + "', 'Intruso', 'x')"],
    ["aggiunge un prodotto", "insert into public.miei_prodotti (nome) values ('Intruso')"],
    ["aggiunge un avviso", "insert into public.avvisi (testo) values ('Intruso')"],
    ["si aggiunge allo staff", "insert into public.staff (user_id) values ('" + ID_ESTRANEO + "')"],
    ["scrive nel registro", "insert into public.registro (tabella, azione) values ('x', 'INSERT')"]
  ];
  for (var j = 0; j < scritture.length; j++) {
    var s = await come(utente, scritture[j][1]);
    deveFallire("non " + scritture[j][0], s);
  }
  var modifiche = [
    ["cambia le impostazioni", "update public.impostazioni set nome_negozio = 'Rubato'"],
    ["cambia i clienti", "update public.clienti set telefono = '393330000000'"],
    ["cambia gli ordini", "update public.ordini set stato = 'annullato'"],
    ["cancella i clienti", "delete from public.clienti"],
    ["cancella gli ordini", "delete from public.ordini"],
    ["cancella i modelli", "delete from public.modelli"],
    ["cancella gli avvisi", "delete from public.avvisi"],
    ["cancella il registro", "delete from public.registro"]
  ];
  for (var k = 0; k < modifiche.length; k++) {
    var m = await come(utente, modifiche[k][1]);
    controlla("non " + modifiche[k][0], m.errore !== null || m.affette === 0, "righe toccate: " + m.affette);
  }

  // funzioni rpc
  var chiamate = chiamateRpc();
  for (var c = 0; c < chiamate.length; c++) {
    var f = await come(utente, chiamate[c][1], chiamate[c][2]);
    if (anonimo) {
      deveFallire("non chiama " + chiamate[c][0], f, "permission denied");
    } else {
      deveFallire("non chiama " + chiamate[c][0], f, "Accesso non permesso");
    }
  }
  var p = await come(utente, "select public.pulizia_automatica()");
  deveFallire("non chiama pulizia_automatica", p, "permission denied");
  var sv = await come(utente, "select public.sveglia() as r");
  controlla("può chiamare sveglia() e risponde 'ok'", sv.errore === null && primoValore(sv) === "ok", messaggioErrore(sv));
  var so = await come(utente, "select public.sono_staff() as r");
  if (anonimo) {
    deveFallire("non chiama sono_staff", so, "permission denied");
  } else {
    var attesoStaff = utente === SENZA_CODICE;
    controlla("sono_staff() risponde " + attesoStaff, so.errore === null && primoValore(so) === attesoStaff, messaggioErrore(so));
    var es = await come(utente, "select public.e_staff() as r");
    controlla("e_staff() risponde false", es.errore === null && primoValore(es) === false, messaggioErrore(es));
  }

  // spazio immagini
  var o = await come(utente, "select * from storage.objects");
  controlla("non vede le immagini", o.errore !== null || o.righe.length === 0, "righe: " + o.righe.length);
  o = await come(utente, "insert into storage.objects (bucket_id, name) values ('immagini', 'modelli/intruso.jpg')");
  deveFallire("non carica immagini", o);
  o = await come(utente, "update storage.objects set name = 'modelli/rinominato.jpg' where bucket_id = 'immagini'");
  controlla("non rinomina immagini", o.errore !== null || o.affette === 0, "righe toccate: " + o.affette);
  o = await come(utente, "delete from storage.objects where bucket_id = 'immagini'");
  controlla("non cancella immagini", o.errore !== null || o.affette === 0, "righe toccate: " + o.affette);

  var dopoFoto = await fotografia();
  controlla("alla fine i dati sono identici a prima", primaFoto === dopoFoto, primaFoto + "  ->  " + dopoFoto);
}

async function provaTokenStrani() {
  titolo("Token strani");
  var senzaAal = { nome: "senza aal", ruolo: "authenticated", token: { sub: ID_PROPRIETARIA, role: "authenticated" } };
  var r = await come(senzaAal, "select public.e_staff() as r");
  controlla("token senza 'aal': e_staff() è false", r.errore === null && primoValore(r) === false);
  r = await come(senzaAal, "select count(*)::int as n from public.clienti");
  controlla("token senza 'aal': non vede i clienti", r.errore === null && primoValore(r) === 0);
  var aalFinto = { nome: "aal3", ruolo: "authenticated", token: { sub: ID_PROPRIETARIA, role: "authenticated", aal: "AAL2 " } };
  r = await come(aalFinto, "select count(*)::int as n from public.clienti");
  controlla("token con aal scritto diverso: non vede i clienti", r.errore === null && primoValore(r) === 0);
}


// ---------------------------------------------------------------------
// 7. Cancellazioni, registro, pulizia automatica
// ---------------------------------------------------------------------

async function provaCancellazioneCliente() {
  titolo("Cancellare un cliente");
  var ordini = await valoreAdmin("select count(*)::int as v from public.ordini where cliente_id = $1", [DATI.maria]);
  var invii = await valoreAdmin("select count(*)::int as v from public.invii where cliente_id = $1", [DATI.maria]);
  controlla("Maria ha ordini e invii prima della cancellazione", ordini > 0 && invii > 0, ordini + " / " + invii);
  var r = await come(PROPRIETARIA, "delete from public.clienti where id = $1", [DATI.maria]);
  controlla("la proprietaria cancella Maria", r.errore === null && r.affette === 1, messaggioErrore(r));
  ordini = await valoreAdmin("select count(*)::int as v from public.ordini where cliente_id = $1", [DATI.maria]);
  invii = await valoreAdmin("select count(*)::int as v from public.invii where cliente_id = $1", [DATI.maria]);
  controlla("con il cliente spariscono i suoi ordini e i suoi invii", ordini === 0 && invii === 0, ordini + " / " + invii);
}

async function provaRegistro() {
  titolo("Registro");
  var righe = await admin("select tabella, azione, chi from public.registro where chi = $1", [ID_PROPRIETARIA]);
  var visti = {};
  for (var i = 0; i < righe.length; i++) {
    visti[righe[i].tabella + " " + righe[i].azione] = true;
  }
  controlla("il registro ha le aggiunte con chi le ha fatte", visti["clienti INSERT"] === true && visti["ordini INSERT"] === true);
  controlla("il registro ha le modifiche", visti["clienti UPDATE"] === true && visti["impostazioni UPDATE"] === true);
  controlla("il registro ha le cancellazioni (anche a cascata)", visti["clienti DELETE"] === true && visti["ordini DELETE"] === true && visti["invii DELETE"] === true);
  var colonne = await admin("select column_name from information_schema.columns where table_schema = 'public' and table_name = 'registro' order by ordinal_position");
  var nomi = [];
  for (var c = 0; c < colonne.length; c++) {
    nomi.push(colonne[c].column_name);
  }
  controlla("il registro non contiene i dati delle righe", nomi.join(",") === "id,quando,chi,tabella,azione,riga_id", nomi.join(","));
  var conId = await valoreAdmin("select count(*)::int as v from public.registro where riga_id is null");
  controlla("ogni riga del registro dice quale riga è stata toccata", conId === 0, conId);

  var r = await come(PROPRIETARIA, "select count(*)::int as n from public.registro");
  controlla("la proprietaria legge il registro", r.errore === null && primoValore(r) > 0);
  r = await come(PROPRIETARIA, "update public.registro set tabella = 'x'");
  deveFallire("la proprietaria non modifica il registro", r, "permission denied");
  r = await come(PROPRIETARIA, "delete from public.registro");
  deveFallire("la proprietaria non cancella il registro", r, "permission denied");
  r = await come(PROPRIETARIA, "truncate public.registro");
  deveFallire("la proprietaria non svuota il registro", r, "permission denied");
  var errore = null;
  try {
    await admin("update public.registro set tabella = 'x'");
  } catch (e) {
    errore = e;
  }
  controlla("nemmeno l'amministratore modifica il registro", errore !== null && errore.message.indexOf("non si può modificare") >= 0, errore && errore.message);
}

async function provaPulizia() {
  titolo("Pulizia automatica");
  await admin("insert into public.clienti (nome, telefono, creato) values ('Vecchio', '393330000001', now() - interval '30 months')");
  await admin("insert into public.clienti (nome, telefono) values ('Recente', '393330000002')");
  await admin("insert into public.clienti (nome, telefono, creato, ultimo_ordine) values ('Vecchio ma ordina', '393330000003', now() - interval '30 months', now() - interval '2 months')");
  var righe = await admin("insert into public.clienti (nome, telefono, creato) values ('Vecchio con ordine aperto', '393330000004', now() - interval '30 months') returning id");
  await admin("insert into public.ordini (cliente_id, prodotto, creato) values ($1, 'Mai ritirato', now() - interval '30 months')", [righe[0].id]);
  righe = await admin("insert into public.clienti (nome, telefono, creato) values ('Vecchio con ordine ritirato', '393330000005', now() - interval '30 months') returning id");
  await admin("insert into public.ordini (cliente_id, prodotto, stato, creato) values ($1, 'Ritirato', 'ritirato', now() - interval '26 months')", [righe[0].id]);
  await admin("insert into public.avvisi (testo, stato, finito_il) values ('Vecchio', 'finito', now() - interval '13 months')");
  await admin("insert into public.avvisi (testo, stato, finito_il) values ('Recente', 'finito', now() - interval '1 month')");
  await admin("insert into public.registro (quando, tabella, azione, riga_id) values (now() - interval '25 months', 'clienti', 'INSERT', 'vecchio')");

  var esito = await valoreAdmin("select public.pulizia_automatica() as v");
  controlla("pulizia_automatica restituisce i numeri {clienti:2, avvisi:1, registro:1}",
    esito !== null && esito.clienti === 2 && esito.avvisi === 1 && esito.registro === 1, JSON.stringify(esito));
  var nomi = await admin("select nome from public.clienti where nome like 'Vecchio%' or nome = 'Recente' order by nome");
  var elenco = [];
  for (var i = 0; i < nomi.length; i++) {
    elenco.push(nomi[i].nome);
  }
  controlla("cancella il cliente vecchio (anche con un vecchio ordine ritirato) e tiene quelli recenti o con ordini aperti",
    elenco.join(",") === "Recente,Vecchio con ordine aperto,Vecchio ma ordina", elenco.join(","));
  var avvisi = await admin("select testo from public.avvisi where testo in ('Vecchio', 'Recente')");
  controlla("cancella l'avviso finito da più di 12 mesi e tiene quello recente", avvisi.length === 1 && avvisi[0].testo === "Recente");
  var vecchio = await valoreAdmin("select count(*)::int as v from public.registro where riga_id = 'vecchio'");
  var registroResto = await valoreAdmin("select count(*)::int as v from public.registro");
  controlla("cancella il registro più vecchio di 24 mesi e tiene il resto", vecchio === 0 && registroResto > 0);
}

async function provaSecondoCaricamento() {
  titolo("database.sql eseguito una seconda volta");
  var prima = await fotografia();
  var modelliPrima = await valoreAdmin("select string_agg(nome, ',' order by nome) as v from public.modelli");
  await admin("delete from public.modelli where nome = 'Avviso breve'");
  modelliPrima = await valoreAdmin("select string_agg(nome, ',' order by nome) as v from public.modelli");
  await admin("update public.impostazioni set nome_negozio = 'Nome scelto da lei' where id = 1");
  prima = await fotografia();

  var errore = null;
  try {
    await db.exec(fs.readFileSync(FILE_DATABASE, "utf8"));
  } catch (e) {
    errore = e;
  }
  controlla("database.sql si esegue una seconda volta senza errori", errore === null, errore && errore.message);
  var dopo = await fotografia();
  controlla("i dati restano uguali (clienti, ordini, avvisi, impostazioni...)", prima === dopo, prima + "  ->  " + dopo);
  var modelliDopo = await valoreAdmin("select string_agg(nome, ',' order by nome) as v from public.modelli");
  controlla("un modello di partenza cancellato non torna", modelliPrima === modelliDopo, modelliDopo);
  var tipi = await valoreAdmin("select count(*)::int as v from public.tipi_messaggio where di_base");
  controlla("i tipi di base restano 5", tipi === 5, tipi);
  var regole = await valoreAdmin(
    "select count(*)::int as v from pg_policies where (schemaname = 'public') or (schemaname = 'storage' and policyname like 'immagini_staff_%')");
  controlla("le regole sono ancora tutte (12 + 4)", regole === 16, regole);

  // dopo il secondo giro le protezioni valgono ancora
  var r = await come(ANONIMO, "select * from public.clienti");
  deveFallire("dopo il secondo giro anon non legge ancora i clienti", r, "permission denied");
  r = await come(ESTRANEO, "select count(*)::int as n from public.clienti");
  controlla("dopo il secondo giro l'estraneo non vede ancora i clienti", r.errore === null && primoValore(r) === 0);
  r = await come(PROPRIETARIA, "select count(*)::int as n from public.clienti");
  controlla("dopo il secondo giro la proprietaria vede i clienti", r.errore === null && primoValore(r) > 0);
}


// ---------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------

// Un cliente risponde STOP mentre la coda è a metà: non deve più ricevere l'avviso
async function provaStop() {
  titolo("STOP a metà coda e percorsi delle immagini");
  var r = await come(PROPRIETARIA, "insert into public.clienti (nome, telefono, consenso) values ('Stoppina', '393330000001', true) returning id");
  var stoppina = r.righe[0].id;
  r = await come(PROPRIETARIA, "insert into public.clienti (nome, telefono, consenso) values ('Ordinina', '393330000002', true) returning id");
  var ordinina = r.righe[0].id;
  await come(PROPRIETARIA, "insert into public.ordini (cliente_id, prodotto) values ($1, 'Garze')", [ordinina]);

  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Offerte {nome}', null, null, $2) as id", [DATI.tipi.offerta, [stoppina]]);
  var offerta = primoValore(r);
  r = await come(PROPRIETARIA, "select public.crea_coda_avviso($1, 'Chiusi', null, null, $2) as id", [DATI.tipi.chiusura, [stoppina, ordinina]]);
  var chiusura = primoValore(r);

  // tutte e due rispondono STOP
  await come(PROPRIETARIA, "update public.clienti set consenso = false where id = any($1::uuid[])", [[stoppina, ordinina]]);
  var invioOfferta = await valoreAdmin("select saltato as v from public.invii where avviso_id = $1 and cliente_id = $2", [offerta, stoppina]);
  controlla("dopo lo STOP l'offerta in coda viene saltata da sola", invioOfferta === true, invioOfferta);
  var invioChiusura = await valoreAdmin("select saltato as v from public.invii where avviso_id = $1 and cliente_id = $2", [chiusura, stoppina]);
  controlla("dopo lo STOP anche la chiusura viene saltata (nessun ordine aperto)", invioChiusura === true, invioChiusura);
  var invioConOrdine = await valoreAdmin("select saltato as v from public.invii where avviso_id = $1 and cliente_id = $2", [chiusura, ordinina]);
  controlla("la chiusura resta per chi ha un ordine da ritirare", invioConOrdine === false, invioConOrdine);

  // anche se l'app prova lo stesso a segnarlo come mandato, il database dice di no
  await admin("update public.invii set saltato = false where avviso_id = $1 and cliente_id = $2", [offerta, stoppina]);
  var idInvio = await valoreAdmin("select id as v from public.invii where avviso_id = $1 and cliente_id = $2", [offerta, stoppina]);
  r = await come(PROPRIETARIA, "select public.segna_invio($1, false, false)", [idInvio]);
  deveFallire("segna_invio rifiuta chi ha detto STOP", r, "non ricevere più");

  // percorsi delle immagini
  r = await come(PROPRIETARIA, "insert into public.modelli (tipo_id, nome, testo, immagine) values ($1, 'Strana', 'Ciao', '../altro/x.html')", [DATI.tipi.offerta]);
  deveFallire("il percorso di un'immagine strana viene rifiutato", r, "modelli_immagine_percorso");
  r = await come(PROPRIETARIA, "insert into public.modelli (tipo_id, nome, testo, immagine) values ($1, 'Giusta', 'Ciao', 'modelli/3f2a-99.jpg')", [DATI.tipi.offerta]);
  deveRiuscire("il percorso fatto dall'app va bene", r);
  await come(PROPRIETARIA, "delete from public.modelli where nome = 'Giusta'");
}

// Giornate speciali e prenotazioni con gli orari a scaglioni
async function provaGiornate() {
  titolo("Giornate speciali e prenotazioni");
  var r = await come(PROPRIETARIA, "insert into public.clienti (nome, telefono) values ('Gina', '393330000011') returning id");
  var gina = r.righe[0].id;
  r = await come(PROPRIETARIA, "insert into public.clienti (nome, telefono) values ('Pino', '393330000012') returning id");
  var pino = r.righe[0].id;

  // 9:00-10:00, una visita ogni 20 minuti: orari 9:00, 9:20, 9:40
  r = await come(PROPRIETARIA, "insert into public.giornate (titolo, data, ora_inizio, ora_fine, durata_minuti) values ('Controllo dell''udito', current_date + 10, '09:00', '10:00', 20) returning id");
  deveRiuscire("la proprietaria crea una giornata", r);
  var giornata = r.righe[0].id;
  r = await come(PROPRIETARIA, "insert into public.giornate (titolo, data, ora_inizio, ora_fine) values ('Sbagliata', current_date, '10:00', '09:00')");
  deveFallire("una giornata che finisce prima di iniziare è rifiutata", r, "giornate_orari_validi");

  r = await come(PROPRIETARIA, "insert into public.prenotazioni (giornata_id, cliente_id, orario) values ($1, $2, '09:00')", [giornata, gina]);
  deveRiuscire("prenota Gina alle 9:00", r);
  r = await come(PROPRIETARIA, "insert into public.prenotazioni (giornata_id, cliente_id, orario) values ($1, $2, '09:00')", [giornata, pino]);
  deveFallire("le 9:00 sono già occupate", r, "già occupato");
  r = await come(PROPRIETARIA, "insert into public.prenotazioni (giornata_id, cliente_id, orario) values ($1, $2, '09:10')", [giornata, pino]);
  deveFallire("le 9:10 non sono un orario della giornata", r, "non è uno degli orari");
  r = await come(PROPRIETARIA, "insert into public.prenotazioni (giornata_id, cliente_id, orario) values ($1, $2, '09:50')", [giornata, pino]);
  deveFallire("le 9:50 non bastano per una visita di 20 minuti", r, "fuori dalla giornata");
  r = await come(PROPRIETARIA, "insert into public.prenotazioni (giornata_id, cliente_id, orario) values ($1, $2, '09:40')", [giornata, pino]);
  deveRiuscire("prenota Pino alle 9:40, l'ultimo orario", r);
  r = await come(PROPRIETARIA, "insert into public.prenotazioni (giornata_id, cliente_id, orario) values ($1, $2, '09:20')", [giornata, gina]);
  deveFallire("Gina non si prenota due volte alla stessa giornata", r, "prenotazioni_una_per_cliente");
  r = await come(PROPRIETARIA, "update public.prenotazioni set orario = '09:20' where giornata_id = $1 and cliente_id = $2", [giornata, gina]);
  deveRiuscire("Gina si sposta alle 9:20", r);

  // con 2 posti per orario ci stanno due persone alla stessa ora
  await come(PROPRIETARIA, "update public.giornate set posti_per_orario = 2 where id = $1", [giornata]);
  r = await come(PROPRIETARIA, "update public.prenotazioni set orario = '09:20' where giornata_id = $1 and cliente_id = $2", [giornata, pino]);
  deveRiuscire("con 2 posti per orario Pino sta alle 9:20 con Gina", r);

  // chi non è la proprietaria con il codice non vede e non scrive niente
  var intrusi = [ANONIMO, ESTRANEO, SENZA_CODICE];
  for (var i = 0; i < intrusi.length; i++) {
    r = await come(intrusi[i], "select count(*)::int as n from public.prenotazioni");
    var visti = 0;
    if (r.errore === null) {
      visti = r.righe[0].n;
    }
    controlla(intrusi[i].nome + " non vede le prenotazioni", visti === 0, messaggioErrore(r));
    r = await come(intrusi[i], "insert into public.giornate (titolo, data, ora_inizio, ora_fine) values ('Intrusa', current_date, '09:00', '10:00')");
    deveFallire(intrusi[i].nome + " non crea giornate", r);
  }

  // dati del cliente e copia di sicurezza
  r = await come(PROPRIETARIA, "select public.dati_cliente($1) as v", [gina]);
  var dati = primoValore(r);
  controlla("i dati di Gina comprendono la sua prenotazione", dati !== null && dati.prenotazioni.length === 1 && dati.prenotazioni[0].giornata === "Controllo dell'udito", JSON.stringify(dati && dati.prenotazioni));
  r = await come(PROPRIETARIA, "select public.copia_di_tutto() as v");
  var copia = primoValore(r);
  controlla("la copia di sicurezza comprende giornate e prenotazioni", copia !== null && copia.giornate.length >= 1 && copia.prenotazioni.length >= 2);

  // pulizia: una giornata di più di 12 mesi fa sparisce, chi è prenotato a una giornata futura resta
  await admin("update public.clienti set creato = now() - interval '30 months', ultimo_ordine = null where id = $1", [gina]);
  r = await admin("insert into public.giornate (titolo, data, ora_inizio, ora_fine) values ('Vecchia', current_date - interval '13 months', '09:00', '10:00') returning id");
  await admin("select public.pulizia_automatica()");
  var vecchia = await valoreAdmin("select count(*)::int as v from public.giornate where titolo = 'Vecchia'");
  controlla("la pulizia cancella la giornata di più di 12 mesi fa", vecchia === 0, vecchia);
  var ginaResta = await valoreAdmin("select count(*)::int as v from public.clienti where id = $1", [gina]);
  controlla("la pulizia non cancella chi è prenotato a una giornata che deve ancora venire", ginaResta === 1, ginaResta);

  // cancellando un cliente spariscono anche le sue prenotazioni
  await come(PROPRIETARIA, "delete from public.clienti where id = $1", [pino]);
  var restano = await valoreAdmin("select count(*)::int as v from public.prenotazioni where cliente_id = $1", [pino]);
  controlla("cancellando Pino sparisce anche la sua prenotazione", restano === 0, restano);
}

async function principale() {
  db = new pglite.PGlite();
  try {
    await caricaTutto();
    await provaStruttura();
    await provaProprietaria();
    await provaPreferitiETipi();
    await provaVincoli();
    await provaAvvisi();
    await provaDatiECopia();
    await provaImmagini();

    // un invio ancora aperto, per provare segna_invio con gli intrusi
    var aperti = await admin("select id from public.invii where inviato_il is null and not saltato limit 1");
    DATI.invioAperto = aperti[0].id;
    await provaChiNonPuo(ANONIMO);
    await provaChiNonPuo(ESTRANEO);
    await provaChiNonPuo(SENZA_CODICE);
    await provaTokenStrani();

    await provaCancellazioneCliente();
    await provaRegistro();
    await provaPulizia();
    await provaStop();
    await provaGiornate();
    await provaSecondoCaricamento();
  } catch (errore) {
    quantiErrori = quantiErrori + 1;
    console.log("ERRORE  le prove si sono fermate: " + errore.message);
    console.log(errore.stack);
  }

  console.log("");
  console.log("Totale: " + (quantiOk + quantiErrori) + " controlli, " + quantiOk + " OK, " + quantiErrori + " ERRORI");
  await db.close();
  if (quantiErrori > 0) {
    process.exit(1);
  }
}

principale();
