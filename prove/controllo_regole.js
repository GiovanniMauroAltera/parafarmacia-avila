// =====================================================================
// Controllo automatico delle regole del codice
// ---------------------------------------------------------------------
// Cerca nei file dell'app le cose vietate (vedi accordi.md §1 e §10):
//   - innerHTML e simili (pericolo di codice iniettato, XSS)
//   - funzioni freccia, map/filter/forEach..., ternario (codice non semplice)
//   - confirm/alert/prompt (bloccati in alcuni browser)
//   - chiavi segrete di Supabase (service_role, sb_secret)
//   - script e stili scritti dentro l'HTML (bloccati dalla CSP)
// Uso: node prove/controllo_regole.js   (esce con 1 se trova qualcosa)
// =====================================================================

var fs = require("fs");
var path = require("path");

var CARTELLA = path.join(__dirname, "..");

// File da non controllare: librerie copiate da fuori e strumenti delle prove
var DA_SALTARE = ["qr.js", "supabase-2.120.0.js"];

// Regole per i file JavaScript dell'app
var REGOLE_JS = [
  { cosa: "innerHTML / outerHTML / insertAdjacentHTML / document.write", cerca: /\.(innerHTML|outerHTML)\b|insertAdjacentHTML|document\.write/ },
  { cosa: "funzione freccia =>", cerca: /=>/ },
  { cosa: ".map / .filter / .reduce / .forEach / .find / .some / .every", cerca: /\.(map|filter|reduce|forEach|find|findIndex|some|every)\s*\(/ },
  { cosa: "confirm / alert / prompt", cerca: /(^|[^.\w])(confirm|alert|prompt)\s*\(/ },
  { cosa: "chiave segreta di Supabase", cerca: /service_role|sb_secret_/ },
  { cosa: "eval / new Function", cerca: /\beval\s*\(|new\s+Function\s*\(/ },
  { cosa: "operatore ternario (? :)", cerca: /[^?\s]\s*\?\s*[^.?:\s][^:;]*\s:\s/ }
];

// Regole per i file HTML
var REGOLE_HTML = [
  { cosa: "script scritto dentro l'HTML", cerca: /<script(?![^>]*\bsrc=)[^>]*>/i },
  { cosa: "attributo style=", cerca: /\sstyle\s*=/i },
  { cosa: "attributo onclick/onload/on...=", cerca: /\son[a-z]+\s*=/i },
  { cosa: "chiave segreta di Supabase", cerca: /service_role|sb_secret_/ }
];

// Toglie i commenti // e /* */ e il contenuto delle stringhe e delle regex
// semplici, così le regole non scattano su una parola scritta in un commento.
function togliCommentiEStringhe(testo) {
  var risultato = "";
  var i = 0;
  while (i < testo.length) {
    var carattere = testo.charAt(i);
    var prossimo = testo.charAt(i + 1);
    if (carattere === "/" && prossimo === "/") {
      while (i < testo.length && testo.charAt(i) !== "\n") {
        i = i + 1;
      }
      continue;
    }
    if (carattere === "/" && prossimo === "*") {
      i = i + 2;
      while (i < testo.length && !(testo.charAt(i) === "*" && testo.charAt(i + 1) === "/")) {
        if (testo.charAt(i) === "\n") {
          risultato = risultato + "\n";
        }
        i = i + 1;
      }
      i = i + 2;
      continue;
    }
    if (carattere === "\"" || carattere === "'" || carattere === "`") {
      var chiusura = carattere;
      risultato = risultato + chiusura;
      i = i + 1;
      while (i < testo.length && testo.charAt(i) !== chiusura) {
        if (testo.charAt(i) === "\\") {
          i = i + 1;
        }
        if (testo.charAt(i) === "\n") {
          risultato = risultato + "\n";
        }
        i = i + 1;
      }
      risultato = risultato + chiusura;
      i = i + 1;
      continue;
    }
    risultato = risultato + carattere;
    i = i + 1;
  }
  return risultato;
}

function elencaFile(cartella, estensioni) {
  var trovati = [];
  var voci = fs.readdirSync(cartella, { withFileTypes: true });
  for (var i = 0; i < voci.length; i++) {
    var nome = voci[i].name;
    if (voci[i].isDirectory()) {
      continue;
    }
    if (DA_SALTARE.indexOf(nome) >= 0) {
      continue;
    }
    for (var j = 0; j < estensioni.length; j++) {
      if (nome.slice(-estensioni[j].length) === estensioni[j]) {
        trovati.push(path.join(cartella, nome));
      }
    }
  }
  return trovati;
}

function controllaFile(file, regole, togliStringhe) {
  var problemi = [];
  var testo = fs.readFileSync(file, "utf8");
  var daControllare = testo;
  if (togliStringhe) {
    daControllare = togliCommentiEStringhe(testo);
  }
  var righe = daControllare.split("\n");
  for (var r = 0; r < righe.length; r++) {
    for (var k = 0; k < regole.length; k++) {
      // le chiavi segrete si cercano anche dentro le stringhe
      var riga = righe[r];
      if (regole[k].cosa === "chiave segreta di Supabase") {
        riga = testo.split("\n")[r] || "";
      }
      if (regole[k].cerca.test(riga)) {
        problemi.push(path.basename(file) + ":" + (r + 1) + "  " + regole[k].cosa + "  →  " + righe[r].trim().substring(0, 90));
      }
    }
  }
  return problemi;
}

// Cerca chiavi segrete anche quando sono scritte come JWT (eyJ...): la parola
// "service_role" lì dentro è codificata e non si vede a occhio.
function cercaChiaviSegrete(file) {
  var trovate = [];
  var testo = fs.readFileSync(file, "utf8");
  if (/sb_secret_[A-Za-z0-9]/.test(testo)) {
    trovate.push(path.basename(file) + "  chiave segreta sb_secret_");
  }
  var token = testo.match(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*/g);
  if (token === null) {
    return trovate;
  }
  for (var i = 0; i < token.length; i++) {
    var pezzi = token[i].split(".");
    var contenuto = "";
    try {
      contenuto = Buffer.from(pezzi[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    } catch (errore) {
      contenuto = "";
    }
    if (contenuto.indexOf("\"anon\"") < 0) {
      trovate.push(path.basename(file) + "  JWT che non è la chiave anon (forse una chiave segreta)");
    }
  }
  return trovate;
}

function principale() {
  var tutti = [];
  var fileJs = elencaFile(CARTELLA, [".js"]);
  for (var i = 0; i < fileJs.length; i++) {
    var problemiJs = controllaFile(fileJs[i], REGOLE_JS, true);
    for (var a = 0; a < problemiJs.length; a++) {
      tutti.push(problemiJs[a]);
    }
  }
  var fileHtml = elencaFile(CARTELLA, [".html"]);
  for (var j = 0; j < fileHtml.length; j++) {
    var problemiHtml = controllaFile(fileHtml[j], REGOLE_HTML, false);
    for (var b = 0; b < problemiHtml.length; b++) {
      tutti.push(problemiHtml[b]);
    }
  }
  var altri = elencaFile(CARTELLA, [".yml", ".md", ".sql", ".json"]);
  var cartellaWorkflow = path.join(CARTELLA, ".github", "workflows");
  if (fs.existsSync(cartellaWorkflow)) {
    var workflow = elencaFile(cartellaWorkflow, [".yml"]);
    for (var w = 0; w < workflow.length; w++) {
      altri.push(workflow[w]);
    }
  }
  var tuttiITesti = fileJs.concat(fileHtml).concat(altri);
  for (var t = 0; t < tuttiITesti.length; t++) {
    var segreti = cercaChiaviSegrete(tuttiITesti[t]);
    for (var s = 0; s < segreti.length; s++) {
      tutti.push(segreti[s]);
    }
  }
  console.log("File controllati: " + fileJs.length + " JavaScript, " + fileHtml.length + " HTML, " + altri.length + " altri (chiavi segrete)");
  if (tutti.length === 0) {
    console.log("Nessun problema trovato.");
    return;
  }
  console.log("Problemi trovati: " + tutti.length);
  for (var p = 0; p < tutti.length; p++) {
    console.log("  " + tutti[p]);
  }
  process.exitCode = 1;
}

principale();
