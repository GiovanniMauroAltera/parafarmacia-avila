// =====================================================================
// Configurazione dell'app: dove si trova Supabase
// ---------------------------------------------------------------------
// Qui va SOLO la chiave pubblica (quella "publishable" o "anon").
// La chiave segreta non deve MAI finire in questo file né nel sito.
//
// Nelle prove sul PC:
//   - indirizzoSupabase è il Supabase finto (prove/finto_supabase.js)
//   - indirizzoSito è il server locale della pagina
// Alla pubblicazione si mettono l'indirizzo del progetto Supabase vero
// (https://<codice-progetto>.supabase.co), la sua chiave pubblica e
// l'indirizzo del sito su GitHub Pages.
// =====================================================================

// Per le prove sul PC con il Supabase finto si rimettono, solo in locale:
//   indirizzoSupabase: "http://127.0.0.1:8768"
//   chiavePubblica: "chiave-finta-per-le-prove"
//   indirizzoSito: "http://127.0.0.1:8767/"
// (e nella CSP di index.html anche http://127.0.0.1:8768 in connect-src)

var CONFIGURAZIONE = {
  indirizzoSupabase: "https://teyabnywgosrcvuwutue.supabase.co",   // il progetto Supabase della parafarmacia
  chiavePubblica: "sb_publishable_eu27T63VsseQBkeVzGED5Q_k1lNyoYR", // solo la chiave publishable, MAI quella segreta
  indirizzoSito: "https://giovannimauroaltera.github.io/parafarmacia-avila/" // per il ritorno dall'email di ripristino
};
