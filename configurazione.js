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

var CONFIGURAZIONE = {
  indirizzoSupabase: "http://127.0.0.1:8768",   // nelle prove: il Supabase finto. Alla pubblicazione: https://<ref>.supabase.co
  chiavePubblica: "chiave-finta-per-le-prove",   // solo la chiave publishable, MAI quella segreta
  indirizzoSito: "http://127.0.0.1:8767/"        // per il ritorno dall'email di ripristino
};
