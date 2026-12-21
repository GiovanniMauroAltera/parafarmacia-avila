-- =====================================================================
-- Avvisi parafarmacia: il database
--
-- Come si usa: su Supabase apri "SQL Editor", premi "New query",
-- incolla tutto questo file e premi "Run".
-- Si può rilanciare quante volte vuoi: non cancella clienti, ordini
-- né messaggi, e non rimette i modelli di partenza già cancellati.
--
-- Come è protetto:
--   - ogni tabella ha le regole RLS: si legge e si scrive solo se
--     e_staff() è vero, cioè se chi chiede è nell'elenco "staff" E ha
--     inserito il codice a 6 cifre dell'Authenticator (aal2 nel token);
--   - chi non ha fatto l'accesso (ruolo anon) non può fare niente,
--     tranne chiamare sveglia();
--   - il database controlla da solo lunghezze, telefono e stati;
--   - ogni aggiunta, modifica o cancellazione finisce nel "registro"
--     (solo chi, cosa e quando), che dall'app si può solo leggere.
--
-- In fondo c'è la riga (commentata) per aggiungere la proprietaria.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. Permessi "di fabbrica"
--    Supabase dà da solo tutti i permessi ad anon e authenticated su
--    ogni tabella e funzione nuova dello schema public. Li togliamo:
--    così una tabella aggiunta in futuro resta chiusa finché non la
--    apriamo noi apposta. (Più sotto togliamo comunque i permessi
--    anche tabella per tabella.)
-- ---------------------------------------------------------------------
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 1. Le tabelle
-- ---------------------------------------------------------------------

-- Chi può usare l'app (si aggiunge a mano, vedi in fondo)
create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nome text not null default '',
  creato timestamptz not null default now(),
  constraint staff_nome_valido check (char_length(nome) <= 80)
);

-- Le impostazioni: una sola riga, con id = 1
create table if not exists public.impostazioni (
  id int primary key default 1,
  nome_negozio text not null default 'Parafarmacia Ávila',
  numero_whatsapp text not null default '',
  orari text not null default '',
  mesi_conservazione int not null default 24,
  whatsapp_pc text not null default 'web',
  frase_salva_numero text not null default 'Salvi questo numero in rubrica per ricevere i nostri avvisi.',
  frase_salva_attiva boolean not null default true,
  frase_stop text not null default 'Per non ricevere più questi messaggi risponda STOP.',
  limite_giornaliero int not null default 40,
  ultima_copia timestamptz,
  aggiornato timestamptz not null default now(),
  constraint impostazioni_una_sola_riga check (id = 1),
  constraint impostazioni_nome_valido check (char_length(nome_negozio) between 1 and 80 and btrim(nome_negozio) <> ''),
  constraint impostazioni_numero_valido check (numero_whatsapp = '' or numero_whatsapp ~ '^[0-9]{8,15}$'),
  constraint impostazioni_orari_validi check (char_length(orari) <= 200),
  constraint impostazioni_mesi_validi check (mesi_conservazione between 6 and 120),
  constraint impostazioni_whatsapp_pc_valido check (whatsapp_pc in ('web', 'desktop')),
  constraint impostazioni_frase_salva_valida check (char_length(frase_salva_numero) <= 300),
  constraint impostazioni_frase_stop_valida check (char_length(frase_stop) <= 300),
  constraint impostazioni_limite_valido check (limite_giornaliero between 5 and 500)
);

-- La rubrica dei clienti
create table if not exists public.clienti (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cognome text not null default '',
  telefono text not null,                      -- solo cifre con il prefisso: 393331234567
  consenso boolean not null default false,     -- vuole ricevere avvisi e offerte
  consenso_data timestamptz,                   -- la mette il database (vedi i trigger)
  invitato_a_salvare boolean not null default false,
  note text not null default '',
  ultimo_ordine timestamptz,                   -- la mette il database quando si crea un ordine
  creato timestamptz not null default now(),
  aggiornato timestamptz not null default now(),
  constraint clienti_nome_valido check (char_length(nome) between 1 and 80 and btrim(nome) <> ''),
  constraint clienti_cognome_valido check (char_length(cognome) <= 80),
  constraint clienti_telefono_valido check (telefono ~ '^[0-9]{8,15}$'),
  constraint clienti_note_valide check (char_length(note) <= 500)
);
create index if not exists clienti_per_telefono on public.clienti (telefono);

-- Le ordinazioni
create table if not exists public.ordini (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clienti (id) on delete cascade,
  prodotto text not null,
  prodotto_codice text,                        -- 'AIC:012745016', 'DM:123456' oppure null
  quantita int not null default 1,
  note text not null default '',
  stato text not null default 'in_attesa',
  avvisato_il timestamptz,
  ritirato_il timestamptz,
  creato timestamptz not null default now(),
  aggiornato timestamptz not null default now(),
  constraint ordini_prodotto_valido check (char_length(prodotto) between 1 and 200 and btrim(prodotto) <> ''),
  constraint ordini_codice_valido check (prodotto_codice is null or char_length(prodotto_codice) <= 40),
  constraint ordini_quantita_valida check (quantita between 1 and 999),
  constraint ordini_note_valide check (char_length(note) <= 500),
  constraint ordini_stato_valido check (stato in ('in_attesa', 'arrivato', 'ritirato', 'annullato'))
);
create index if not exists ordini_per_cliente on public.ordini (cliente_id);
create index if not exists ordini_per_stato on public.ordini (stato);

-- I tipi di messaggio: i 4 di base più quelli creati dalla proprietaria
create table if not exists public.tipi_messaggio (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  chiave text unique,                          -- solo per i tipi di base, null per gli altri
  di_base boolean not null default false,
  destinatari text not null default 'consenso',
  ordine int not null default 100,             -- posizione negli elenchi
  creato timestamptz not null default now(),
  constraint tipi_nome_valido check (char_length(nome) between 1 and 60 and btrim(nome) <> ''),
  constraint tipi_chiave_valida check (chiave is null or chiave in ('ordine_arrivato', 'offerta', 'giornata', 'chiusura', 'altro')),
  -- di base se e solo se ha una chiave: così dall'app non si può creare un tipo "di base"
  constraint tipi_di_base_con_chiave check (di_base = (chiave is not null)),
  constraint tipi_destinatari_validi check (destinatari in ('singolo', 'consenso', 'consenso_e_ordini', 'scelta')),
  -- 'singolo' vale solo (e sempre) per "Ordine arrivato"
  constraint tipi_singolo_solo_ordine check ((destinatari = 'singolo') = (chiave is not distinct from 'ordine_arrivato')),
  constraint tipi_ordine_valido check (ordine between 0 and 100000)
);

-- I testi salvati dalla proprietaria
create table if not exists public.modelli (
  id uuid primary key default gen_random_uuid(),
  tipo_id uuid not null references public.tipi_messaggio (id) on delete cascade,
  nome text not null,
  testo text not null,
  immagine text,                               -- 'modelli/<uuid>.jpg' oppure null
  preferito boolean not null default false,
  creato timestamptz not null default now(),
  aggiornato timestamptz not null default now(),
  constraint modelli_nome_valido check (char_length(nome) between 1 and 60 and btrim(nome) <> ''),
  constraint modelli_testo_valido check (char_length(testo) between 1 and 2000 and btrim(testo) <> ''),
  constraint modelli_immagine_valida check (immagine is null or char_length(immagine) between 1 and 200)
);
create index if not exists modelli_per_tipo on public.modelli (tipo_id);
-- Al massimo un preferito per tipo (il trigger più sotto toglie gli altri da solo)
create unique index if not exists modelli_un_preferito_per_tipo on public.modelli (tipo_id) where preferito;

-- "I miei prodotti": scritti a mano o scelti spesso
create table if not exists public.miei_prodotti (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  codice text,
  a_mano boolean not null default true,
  volte int not null default 1,
  ultimo_uso timestamptz not null default now(),
  creato timestamptz not null default now(),
  constraint miei_prodotti_nome_valido check (char_length(nome) between 1 and 200 and btrim(nome) <> ''),
  constraint miei_prodotti_codice_valido check (codice is null or char_length(codice) <= 40),
  constraint miei_prodotti_volte_valide check (volte >= 1)
);
-- Un nome una volta sola, senza distinguere maiuscole e minuscole
create unique index if not exists miei_prodotti_nome_unico on public.miei_prodotti (lower(btrim(nome)));

-- Gli avvisi: ogni avviso è una "coda" di invii
create table if not exists public.avvisi (
  id uuid primary key default gen_random_uuid(),
  tipo_id uuid references public.tipi_messaggio (id) on delete set null,
  tipo_nome text,                              -- copia del nome, se poi il tipo viene cancellato
  testo text not null,
  immagine text,                               -- 'avvisi/<uuid>.jpg' oppure null
  data_avviso date,                            -- la data che riempie {data}
  stato text not null default 'in_corso',
  creato timestamptz not null default now(),
  finito_il timestamptz,
  constraint avvisi_tipo_nome_valido check (tipo_nome is null or char_length(tipo_nome) <= 60),
  constraint avvisi_testo_valido check (char_length(testo) between 1 and 2000 and btrim(testo) <> ''),
  constraint avvisi_immagine_valida check (immagine is null or char_length(immagine) between 1 and 200),
  constraint avvisi_stato_valido check (stato in ('in_corso', 'finito', 'annullato'))
);

-- Una riga per ogni cliente dentro una coda
create table if not exists public.invii (
  id uuid primary key default gen_random_uuid(),
  avviso_id uuid not null references public.avvisi (id) on delete cascade,
  cliente_id uuid not null references public.clienti (id) on delete cascade,
  posizione int not null,
  inviato_il timestamptz,                      -- null finché non è mandato
  saltato boolean not null default false,
  constraint invii_un_cliente_per_avviso unique (avviso_id, cliente_id),
  constraint invii_posizione_valida check (posizione >= 1)
);
create index if not exists invii_per_cliente on public.invii (cliente_id);
create index if not exists invii_per_data on public.invii (inviato_il);

-- Il registro: chi ha fatto cosa e quando (senza i dati delle righe)
create table if not exists public.registro (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  chi uuid default auth.uid(),
  tabella text not null,
  azione text not null,
  riga_id text,
  constraint registro_azione_valida check (azione in ('INSERT', 'UPDATE', 'DELETE'))
);
create index if not exists registro_per_data on public.registro (quando);


-- ---------------------------------------------------------------------
-- 2. Chi è della parafarmacia
-- ---------------------------------------------------------------------

-- true solo se l'utente collegato è nello staff E ha inserito il codice
-- a 6 cifre (nel token c'è aal = 'aal2'). La usano tutte le regole.
create or replace function public.e_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from public.staff s where s.user_id = auth.uid());
$$;

-- true se l'utente collegato è nello staff (non guarda il codice):
-- serve all'app per dire "questo account non può usare l'app"
create or replace function public.sono_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff s where s.user_id = auth.uid());
$$;


-- ---------------------------------------------------------------------
-- 3. I trigger (lavori che il database fa da solo)
-- ---------------------------------------------------------------------

-- Mette la data dell'ultima modifica
create or replace function public.metti_aggiornato()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.aggiornato := now();
  return new;
end;
$$;

create or replace trigger impostazioni_aggiornato before update on public.impostazioni
  for each row execute function public.metti_aggiornato();
create or replace trigger clienti_aggiornato before update on public.clienti
  for each row execute function public.metti_aggiornato();
create or replace trigger ordini_aggiornato before update on public.ordini
  for each row execute function public.metti_aggiornato();
create or replace trigger modelli_aggiornato before update on public.modelli
  for each row execute function public.metti_aggiornato();

-- Clienti: campi vuoti e data del consenso
create or replace function public.clienti_prima_di_salvare()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- se l'app manda null, diventa testo vuoto
  if new.cognome is null then
    new.cognome := '';
  end if;
  if new.note is null then
    new.note := '';
  end if;
  -- la data del consenso: quando si crea il cliente o quando cambia sì/no
  if tg_op = 'INSERT' then
    if new.consenso_data is null then
      new.consenso_data := now();
    end if;
  else
    if new.consenso is distinct from old.consenso then
      new.consenso_data := now();
    end if;
  end if;
  return new;
end;
$$;

create or replace trigger clienti_controlli before insert or update on public.clienti
  for each row execute function public.clienti_prima_di_salvare();

-- Ordini: date di "arrivato" e "ritirato", in qualunque modo cambi lo stato
create or replace function public.ordini_prima_di_salvare()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.note is null then
    new.note := '';
  end if;
  if tg_op = 'UPDATE' and new.stato is distinct from old.stato then
    -- arrivato: si segna quando è stato avvisato (solo la prima volta)
    if new.stato = 'arrivato' and new.avvisato_il is null then
      new.avvisato_il := now();
    end if;
    -- ritirato: si segna quando; se torna indietro la data si toglie
    if new.stato = 'ritirato' then
      new.ritirato_il := now();
    else
      new.ritirato_il := null;
    end if;
  end if;
  return new;
end;
$$;

create or replace trigger ordini_controlli before insert or update on public.ordini
  for each row execute function public.ordini_prima_di_salvare();

-- Ordini: aggiorna clienti.ultimo_ordine (serve alla pulizia automatica)
create or replace function public.ordini_aggiorna_ultimo_ordine()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.clienti
     set ultimo_ordine = new.creato
   where id = new.cliente_id
     and (ultimo_ordine is null or ultimo_ordine < new.creato);
  return null;
end;
$$;

create or replace trigger ordini_ultimo_ordine after insert or update of cliente_id on public.ordini
  for each row execute function public.ordini_aggiorna_ultimo_ordine();

-- Modelli: un solo preferito per tipo. Se ne segni uno, gli altri
-- dello stesso tipo tornano "non preferiti".
create or replace function public.modelli_un_solo_preferito()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.preferito is null then
    new.preferito := false;
  end if;
  if new.preferito then
    update public.modelli
       set preferito = false
     where tipo_id = new.tipo_id
       and id <> new.id
       and preferito;
  end if;
  return new;
end;
$$;

create or replace trigger modelli_preferito before insert or update of preferito, tipo_id on public.modelli
  for each row execute function public.modelli_un_solo_preferito();

-- Tipi di base: non si cancellano, e chiave e di_base non si cambiano
create or replace function public.tipi_proteggi_base()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.di_base then
      raise exception 'Il tipo "%" è un tipo di base e non si può cancellare', old.nome;
    end if;
    return old;
  end if;
  if new.chiave is distinct from old.chiave or new.di_base is distinct from old.di_base then
    raise exception 'La chiave e il segno "di base" di un tipo non si possono cambiare';
  end if;
  -- chi riceve un tipo di base è fissato (privacy: le offerte solo a chi ha detto sì)
  if old.di_base and new.destinatari is distinct from old.destinatari then
    raise exception 'Chi riceve un tipo di base non si può cambiare';
  end if;
  return new;
end;
$$;

create or replace trigger tipi_protezione before update or delete on public.tipi_messaggio
  for each row execute function public.tipi_proteggi_base();

-- Registro: scrive chi, cosa e quando (non i dati della riga).
-- È "security definer" perché l'app non può scrivere nel registro.
create or replace function public.scrivi_registro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  riga jsonb;
begin
  if tg_op = 'DELETE' then
    riga := to_jsonb(old);
  else
    riga := to_jsonb(new);
  end if;
  insert into public.registro (chi, tabella, azione, riga_id)
  values (auth.uid(), tg_table_name, tg_op, coalesce(riga ->> 'id', riga ->> 'user_id'));
  return null;
end;
$$;

create or replace trigger registro_staff after insert or update or delete on public.staff
  for each row execute function public.scrivi_registro();
create or replace trigger registro_impostazioni after insert or update or delete on public.impostazioni
  for each row execute function public.scrivi_registro();
create or replace trigger registro_clienti after insert or update or delete on public.clienti
  for each row execute function public.scrivi_registro();
create or replace trigger registro_ordini after insert or update or delete on public.ordini
  for each row execute function public.scrivi_registro();
create or replace trigger registro_tipi_messaggio after insert or update or delete on public.tipi_messaggio
  for each row execute function public.scrivi_registro();
create or replace trigger registro_modelli after insert or update or delete on public.modelli
  for each row execute function public.scrivi_registro();
create or replace trigger registro_miei_prodotti after insert or update or delete on public.miei_prodotti
  for each row execute function public.scrivi_registro();
create or replace trigger registro_avvisi after insert or update or delete on public.avvisi
  for each row execute function public.scrivi_registro();
create or replace trigger registro_invii after insert or update or delete on public.invii
  for each row execute function public.scrivi_registro();

-- Il registro non si modifica mai (si cancella solo con la pulizia)
create or replace function public.registro_non_si_modifica()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Il registro non si può modificare';
end;
$$;

create or replace trigger registro_bloccato before update on public.registro
  for each row execute function public.registro_non_si_modifica();


-- ---------------------------------------------------------------------
-- 4. Le regole RLS: tutto solo se e_staff()
--    "(select public.e_staff())" fa calcolare e_staff() una volta sola
--    per richiesta, invece che per ogni riga.
-- ---------------------------------------------------------------------
alter table public.staff enable row level security;
alter table public.impostazioni enable row level security;
alter table public.clienti enable row level security;
alter table public.ordini enable row level security;
alter table public.tipi_messaggio enable row level security;
alter table public.modelli enable row level security;
alter table public.miei_prodotti enable row level security;
alter table public.avvisi enable row level security;
alter table public.invii enable row level security;
alter table public.registro enable row level security;

-- staff: si legge solo la propria riga (e solo con il codice)
drop policy if exists "staff_legge_se_stesso" on public.staff;
create policy "staff_legge_se_stesso" on public.staff
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.e_staff()));

drop policy if exists "solo_staff" on public.impostazioni;
create policy "solo_staff" on public.impostazioni
  for all to authenticated
  using ((select public.e_staff())) with check ((select public.e_staff()));

drop policy if exists "solo_staff" on public.clienti;
create policy "solo_staff" on public.clienti
  for all to authenticated
  using ((select public.e_staff())) with check ((select public.e_staff()));

drop policy if exists "solo_staff" on public.ordini;
create policy "solo_staff" on public.ordini
  for all to authenticated
  using ((select public.e_staff())) with check ((select public.e_staff()));

drop policy if exists "solo_staff" on public.tipi_messaggio;
create policy "solo_staff" on public.tipi_messaggio
  for all to authenticated
  using ((select public.e_staff())) with check ((select public.e_staff()));

drop policy if exists "solo_staff" on public.modelli;
create policy "solo_staff" on public.modelli
  for all to authenticated
  using ((select public.e_staff())) with check ((select public.e_staff()));

drop policy if exists "solo_staff" on public.miei_prodotti;
create policy "solo_staff" on public.miei_prodotti
  for all to authenticated
  using ((select public.e_staff())) with check ((select public.e_staff()));

drop policy if exists "solo_staff" on public.avvisi;
create policy "solo_staff" on public.avvisi
  for all to authenticated
  using ((select public.e_staff())) with check ((select public.e_staff()));

drop policy if exists "solo_staff" on public.invii;
create policy "solo_staff" on public.invii
  for all to authenticated
  using ((select public.e_staff())) with check ((select public.e_staff()));

-- registro: solo lettura
drop policy if exists "solo_staff_legge" on public.registro;
create policy "solo_staff_legge" on public.registro
  for select to authenticated
  using ((select public.e_staff()));


-- ---------------------------------------------------------------------
-- 5. I permessi sulle tabelle
--    Prima si toglie tutto, poi si dà ad authenticated solo il
--    necessario. Le regole RLS qui sopra fanno il resto.
-- ---------------------------------------------------------------------
revoke all on table public.staff, public.impostazioni, public.clienti, public.ordini,
  public.tipi_messaggio, public.modelli, public.miei_prodotti, public.avvisi,
  public.invii, public.registro
  from public, anon, authenticated;
revoke all on sequence public.registro_id_seq from public, anon, authenticated;

grant select on table public.staff to authenticated;
grant select, update on table public.impostazioni to authenticated;
grant select, insert, update, delete on table public.clienti, public.ordini,
  public.tipi_messaggio, public.modelli, public.miei_prodotti to authenticated;
-- avvisi e invii si creano solo con crea_coda_avviso, e gli invii si
-- segnano solo con segna_invio (così le regole sui destinatari valgono sempre)
grant select, update, delete on table public.avvisi to authenticated;
grant select on table public.invii to authenticated;
grant select on table public.registro to authenticated;


-- ---------------------------------------------------------------------
-- 6. Le funzioni che l'app chiama con db().rpc(nome, parametri)
--    Sono "security definer" (saltano le regole RLS), quindi la prima
--    cosa che fanno è controllare e_staff().
-- ---------------------------------------------------------------------

-- Per la sveglia automatica: tiene acceso il progetto, non legge niente
create or replace function public.sveglia()
returns text
language sql
stable
set search_path = ''
as $$
  select 'ok'::text;
$$;

-- Aggiunge un prodotto a "I miei prodotti", o ne aumenta il contatore
create or replace function public.prodotto_usato(p_nome text, p_codice text, p_a_mano boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  nome_pulito text;
  codice_pulito text;
begin
  if not public.e_staff() then
    raise exception 'Accesso non permesso' using errcode = '42501';
  end if;

  nome_pulito := btrim(coalesce(p_nome, ''));
  if nome_pulito = '' or char_length(nome_pulito) > 200 then
    raise exception 'Il nome del prodotto deve avere da 1 a 200 caratteri';
  end if;
  codice_pulito := nullif(btrim(coalesce(p_codice, '')), '');

  insert into public.miei_prodotti as p (nome, codice, a_mano, volte, ultimo_uso)
  values (nome_pulito, codice_pulito, coalesce(p_a_mano, true), 1, now())
  on conflict ((lower(btrim(nome)))) do update
    set volte = p.volte + 1,
        ultimo_uso = now(),
        codice = coalesce(excluded.codice, p.codice),
        a_mano = p.a_mano and excluded.a_mano;
end;
$$;

-- Cambia lo stato di un ordine. Le date (avvisato_il, ritirato_il)
-- le mette il trigger ordini_prima_di_salvare. Restituisce la riga.
create or replace function public.cambia_stato_ordine(p_ordine_id uuid, p_stato text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  riga public.ordini;
begin
  if not public.e_staff() then
    raise exception 'Accesso non permesso' using errcode = '42501';
  end if;

  if p_stato is null or p_stato not in ('in_attesa', 'arrivato', 'ritirato', 'annullato') then
    raise exception 'Stato non valido: %', coalesce(p_stato, 'vuoto');
  end if;

  update public.ordini set stato = p_stato where id = p_ordine_id returning * into riga;
  if not found then
    raise exception 'Ordine non trovato';
  end if;
  return row_to_json(riga);
end;
$$;

-- Segna che il cliente ha già ricevuto la frase "salvi questo numero"
create or replace function public.segna_cliente_invitato(p_cliente_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.e_staff() then
    raise exception 'Accesso non permesso' using errcode = '42501';
  end if;

  update public.clienti set invitato_a_salvare = true where id = p_cliente_id;
  if not found then
    raise exception 'Cliente non trovato';
  end if;
end;
$$;

-- Crea un avviso e la sua coda, nell'ordine dato.
-- Controlla che ogni cliente rispetti la regola del tipo:
--   consenso / scelta    -> solo chi ha detto sì
--   consenso_e_ordini    -> chi ha detto sì o ha un ordine in attesa o arrivato
-- Se anche un solo cliente non va bene, non crea niente.
-- Lo stesso cliente scritto due volte entra una volta sola.
create or replace function public.crea_coda_avviso(
  p_tipo_id uuid, p_testo text, p_immagine text, p_data date, p_clienti uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  tipo_scelto public.tipi_messaggio;
  nuovo_avviso uuid;
  cliente_scelto uuid;
  posizione_attuale int := 0;
  ha_consenso boolean;
  ha_ordine_aperto boolean;
begin
  if not public.e_staff() then
    raise exception 'Accesso non permesso' using errcode = '42501';
  end if;

  select * into tipo_scelto from public.tipi_messaggio where id = p_tipo_id;
  if not found then
    raise exception 'Tipo di messaggio non trovato';
  end if;
  if tipo_scelto.destinatari = 'singolo' then
    raise exception 'Il tipo "%" si manda a un cliente alla volta dalla scheda Ordini', tipo_scelto.nome;
  end if;
  if p_testo is null or btrim(p_testo) = '' then
    raise exception 'Il testo del messaggio è vuoto';
  end if;
  if p_clienti is null or cardinality(p_clienti) = 0 then
    raise exception 'Scegli almeno un cliente';
  end if;
  if cardinality(p_clienti) > 5000 then
    raise exception 'Troppi clienti in una volta sola (massimo 5000)';
  end if;

  insert into public.avvisi (tipo_id, tipo_nome, testo, immagine, data_avviso, stato)
  values (tipo_scelto.id, tipo_scelto.nome, p_testo,
          nullif(btrim(coalesce(p_immagine, '')), ''), p_data, 'in_corso')
  returning id into nuovo_avviso;

  foreach cliente_scelto in array p_clienti loop
    if cliente_scelto is null then
      raise exception 'Nell''elenco dei clienti c''è un valore vuoto';
    end if;

    -- già in coda: si salta il doppione
    if exists (select 1 from public.invii i
                where i.avviso_id = nuovo_avviso and i.cliente_id = cliente_scelto) then
      continue;
    end if;

    select c.consenso into ha_consenso from public.clienti c where c.id = cliente_scelto;
    if not found then
      raise exception 'Cliente non trovato (%)', cliente_scelto;
    end if;

    ha_ordine_aperto := exists (select 1 from public.ordini o
                                 where o.cliente_id = cliente_scelto
                                   and o.stato in ('in_attesa', 'arrivato'));

    if tipo_scelto.destinatari = 'consenso_e_ordini' then
      if not ha_consenso and not ha_ordine_aperto then
        raise exception 'Un cliente scelto non ha dato il consenso e non ha ordini da ritirare (%)', cliente_scelto;
      end if;
    else
      if not ha_consenso then
        raise exception 'Un cliente scelto non ha dato il consenso agli avvisi (%)', cliente_scelto;
      end if;
    end if;

    posizione_attuale := posizione_attuale + 1;
    insert into public.invii (avviso_id, cliente_id, posizione)
    values (nuovo_avviso, cliente_scelto, posizione_attuale);
  end loop;

  return nuovo_avviso;
end;
$$;

-- Il cliente può ancora ricevere questo avviso? Stessa regola di crea_coda_avviso:
-- 'consenso_e_ordini' = ha detto sì oppure ha un ordine da ritirare;
-- tutti gli altri tipi (o tipo cancellato) = solo chi ha detto sì.
create or replace function public.cliente_puo_ricevere(p_cliente_id uuid, p_avviso_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select c.consenso from public.clienti c where c.id = p_cliente_id), false)
      or (
        coalesce((select t.destinatari from public.avvisi a join public.tipi_messaggio t on t.id = a.tipo_id
                   where a.id = p_avviso_id), '') = 'consenso_e_ordini'
        and exists (select 1 from public.ordini o
                     where o.cliente_id = p_cliente_id and o.stato in ('in_attesa', 'arrivato'))
      );
$$;
revoke all on function public.cliente_puo_ricevere(uuid, uuid) from public, anon, authenticated;

-- Quando un cliente toglie il consenso (STOP), gli invii non ancora mandati
-- delle code in corso che non può più ricevere diventano "saltati".
create or replace function public.clienti_stop_ferma_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.consenso and not new.consenso then
    update public.invii i
       set saltato = true
      from public.avvisi a
     where a.id = i.avviso_id
       and a.stato = 'in_corso'
       and i.cliente_id = new.id
       and i.inviato_il is null
       and not i.saltato
       and not public.cliente_puo_ricevere(new.id, a.id);
  end if;
  return new;
end;
$$;
revoke all on function public.clienti_stop_ferma_code() from public, anon, authenticated;

create or replace trigger clienti_stop after update of consenso on public.clienti
  for each row execute function public.clienti_stop_ferma_code();

-- Controlli in più (si possono rieseguire):
-- i percorsi delle immagini devono essere quelli che crea l'app,
-- e i tipi creati dalla proprietaria vanno solo a chi ha detto sì.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'modelli_immagine_percorso') then
    alter table public.modelli add constraint modelli_immagine_percorso
      check (immagine is null or immagine ~ '^modelli/[A-Za-z0-9-]{1,64}\.jpg$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'avvisi_immagine_percorso') then
    alter table public.avvisi add constraint avvisi_immagine_percorso
      check (immagine is null or immagine ~ '^(modelli|avvisi)/[A-Za-z0-9-]{1,64}\.jpg$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tipi_nuovi_solo_consenso') then
    alter table public.tipi_messaggio add constraint tipi_nuovi_solo_consenso
      check (di_base or destinatari in ('consenso', 'scelta'));
  end if;
end $$;

-- Segna un invio della coda come mandato o saltato.
-- Restituisce {fatti, totale, finito}. Quando non resta niente,
-- l'avviso diventa 'finito'.
create or replace function public.segna_invio(p_invio_id uuid, p_saltato boolean, p_con_frase_salva boolean)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  riga_invio public.invii;
  stato_avviso text;
  quanti_fatti int;
  quanti_totale int;
  tutto_fatto boolean;
begin
  if not public.e_staff() then
    raise exception 'Accesso non permesso' using errcode = '42501';
  end if;

  select * into riga_invio from public.invii where id = p_invio_id;
  if not found then
    raise exception 'Invio non trovato';
  end if;

  select a.stato into stato_avviso from public.avvisi a where a.id = riga_invio.avviso_id;
  if stato_avviso = 'annullato' then
    raise exception 'Questo avviso è stato annullato';
  end if;

  -- Prima di segnare "mandato" ricontrollo che il cliente lo voglia ancora
  -- (per esempio ha risposto STOP mentre la coda era a metà)
  if not coalesce(p_saltato, false) and riga_invio.inviato_il is null then
    if not public.cliente_puo_ricevere(riga_invio.cliente_id, riga_invio.avviso_id) then
      raise exception 'Questo cliente ha chiesto di non ricevere più avvisi: è stato saltato';
    end if;
  end if;

  if coalesce(p_saltato, false) then
    -- saltato (se non era già stato mandato)
    update public.invii set saltato = true where id = p_invio_id and inviato_il is null;
  else
    -- mandato: si tiene l'ora del primo invio
    update public.invii set inviato_il = coalesce(inviato_il, now()), saltato = false where id = p_invio_id;
    if coalesce(p_con_frase_salva, false) then
      update public.clienti set invitato_a_salvare = true where id = riga_invio.cliente_id;
    end if;
  end if;

  select count(*), count(*) filter (where i.inviato_il is not null or i.saltato)
    into quanti_totale, quanti_fatti
    from public.invii i
   where i.avviso_id = riga_invio.avviso_id;

  tutto_fatto := quanti_fatti >= quanti_totale;
  if tutto_fatto then
    update public.avvisi
       set stato = 'finito', finito_il = now()
     where id = riga_invio.avviso_id and stato = 'in_corso';
  end if;

  return json_build_object('fatti', quanti_fatti, 'totale', quanti_totale, 'finito', tutto_fatto);
end;
$$;

-- Quanti messaggi sono partiti oggi (fuso Europe/Rome):
-- invii della coda + ordini avvisati oggi
create or replace function public.invii_di_oggi()
returns int
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  inizio timestamptz;
  fine timestamptz;
  dalla_coda int;
  dagli_ordini int;
begin
  if not public.e_staff() then
    raise exception 'Accesso non permesso' using errcode = '42501';
  end if;

  inizio := date_trunc('day', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome';
  fine := (date_trunc('day', now() at time zone 'Europe/Rome') + interval '1 day') at time zone 'Europe/Rome';

  select count(*) into dalla_coda from public.invii i
   where i.inviato_il >= inizio and i.inviato_il < fine;
  select count(*) into dagli_ordini from public.ordini o
   where o.avvisato_il >= inizio and o.avvisato_il < fine;

  return dalla_coda + dagli_ordini;
end;
$$;

-- Tutti i dati di un cliente, per "Scarica i suoi dati"
create or replace function public.dati_cliente(p_cliente_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  riga_cliente public.clienti;
  risultato json;
begin
  if not public.e_staff() then
    raise exception 'Accesso non permesso' using errcode = '42501';
  end if;

  select * into riga_cliente from public.clienti where id = p_cliente_id;
  if not found then
    raise exception 'Cliente non trovato';
  end if;

  select json_build_object(
    'scaricato_il', now(),
    'cliente', row_to_json(riga_cliente),
    'ordini', coalesce((select json_agg(o order by o.creato)
                          from public.ordini o
                         where o.cliente_id = p_cliente_id), '[]'::json),
    'avvisi_ricevuti', coalesce((select json_agg(json_build_object(
                                          'tipo', a.tipo_nome,
                                          'testo', a.testo,
                                          'data_avviso', a.data_avviso,
                                          'inviato_il', i.inviato_il,
                                          'saltato', i.saltato) order by a.creato)
                                   from public.invii i
                                   join public.avvisi a on a.id = i.avviso_id
                                  where i.cliente_id = p_cliente_id), '[]'::json),
    'prenotazioni', coalesce((select json_agg(json_build_object(
                                       'giornata', g.titolo,
                                       'data', g.data,
                                       'orario', p.orario,
                                       'presente', p.presente) order by g.data, p.orario)
                                from public.prenotazioni p
                                join public.giornate g on g.id = p.giornata_id
                               where p.cliente_id = p_cliente_id), '[]'::json)
  ) into risultato;

  return risultato;
end;
$$;

-- La copia di sicurezza: tutte le tabelle tranne il registro.
-- Segna anche la data in impostazioni.ultima_copia.
create or replace function public.copia_di_tutto()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  risultato json;
begin
  if not public.e_staff() then
    raise exception 'Accesso non permesso' using errcode = '42501';
  end if;

  update public.impostazioni set ultima_copia = now() where id = 1;

  select json_build_object(
    'creata_il', now(),
    'versione', 1,
    'impostazioni', (select row_to_json(x) from public.impostazioni x where x.id = 1),
    'staff', coalesce((select json_agg(x order by x.creato) from public.staff x), '[]'::json),
    'clienti', coalesce((select json_agg(x order by x.creato) from public.clienti x), '[]'::json),
    'ordini', coalesce((select json_agg(x order by x.creato) from public.ordini x), '[]'::json),
    'tipi_messaggio', coalesce((select json_agg(x order by x.ordine, x.nome) from public.tipi_messaggio x), '[]'::json),
    'modelli', coalesce((select json_agg(x order by x.creato) from public.modelli x), '[]'::json),
    'miei_prodotti', coalesce((select json_agg(x order by x.creato) from public.miei_prodotti x), '[]'::json),
    'avvisi', coalesce((select json_agg(x order by x.creato) from public.avvisi x), '[]'::json),
    'invii', coalesce((select json_agg(x order by x.avviso_id, x.posizione) from public.invii x), '[]'::json),
    'giornate', coalesce((select json_agg(x order by x.data, x.ora_inizio) from public.giornate x), '[]'::json),
    'prenotazioni', coalesce((select json_agg(x order by x.giornata_id, x.orario) from public.prenotazioni x), '[]'::json)
  ) into risultato;

  return risultato;
end;
$$;

-- La pulizia della notte (la lancia pg_cron, non l'app):
--   - clienti senza ordini da "mesi_conservazione" mesi (contando da
--     ultimo_ordine o, se non ha mai ordinato, da quando è stato creato),
--     tranne chi ha ancora un ordine in attesa o arrivato;
--   - avvisi finiti o annullati da più di 12 mesi;
--   - giornate (con le loro prenotazioni) passate da più di 12 mesi;
--   - righe del registro più vecchie di 24 mesi.
-- Non controlla e_staff(): nessuno dall'app la può chiamare.
create or replace function public.pulizia_automatica()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  mesi int;
  clienti_cancellati int;
  avvisi_cancellati int;
  giornate_cancellate int;
  registro_cancellato int;
begin
  select x.mesi_conservazione into mesi from public.impostazioni x where x.id = 1;
  if mesi is null then
    mesi := 24;
  end if;

  delete from public.clienti c
   where coalesce(c.ultimo_ordine, c.creato) < now() - mesi * interval '1 month'
     and not exists (select 1 from public.ordini o
                      where o.cliente_id = c.id
                        and o.stato in ('in_attesa', 'arrivato'))
     and not exists (select 1 from public.prenotazioni p
                      join public.giornate g on g.id = p.giornata_id
                      where p.cliente_id = c.id
                        and g.data >= current_date);
  get diagnostics clienti_cancellati = row_count;

  delete from public.avvisi a
   where a.stato in ('finito', 'annullato')
     and coalesce(a.finito_il, a.creato) < now() - interval '12 months';
  get diagnostics avvisi_cancellati = row_count;

  delete from public.giornate g
   where g.data < current_date - interval '12 months';
  get diagnostics giornate_cancellate = row_count;

  delete from public.registro r
   where r.quando < now() - interval '24 months';
  get diagnostics registro_cancellato = row_count;

  return json_build_object('clienti', clienti_cancellati,
                           'avvisi', avvisi_cancellati,
                           'giornate', giornate_cancellate,
                           'registro', registro_cancellato);
end;
$$;


-- ---------------------------------------------------------------------
-- 7. I permessi sulle funzioni
--    Postgres dà da solo a tutti (PUBLIC) il permesso di eseguire una
--    funzione nuova, e Supabase lo dà anche ad anon e authenticated.
--    Togliamo tutto e ridiamo solo quello che serve.
-- ---------------------------------------------------------------------
revoke all on function public.e_staff() from public, anon, authenticated;
revoke all on function public.sono_staff() from public, anon, authenticated;
revoke all on function public.metti_aggiornato() from public, anon, authenticated;
revoke all on function public.clienti_prima_di_salvare() from public, anon, authenticated;
revoke all on function public.ordini_prima_di_salvare() from public, anon, authenticated;
revoke all on function public.ordini_aggiorna_ultimo_ordine() from public, anon, authenticated;
revoke all on function public.modelli_un_solo_preferito() from public, anon, authenticated;
revoke all on function public.tipi_proteggi_base() from public, anon, authenticated;
revoke all on function public.scrivi_registro() from public, anon, authenticated;
revoke all on function public.registro_non_si_modifica() from public, anon, authenticated;
revoke all on function public.sveglia() from public, anon, authenticated;
revoke all on function public.prodotto_usato(text, text, boolean) from public, anon, authenticated;
revoke all on function public.cambia_stato_ordine(uuid, text) from public, anon, authenticated;
revoke all on function public.segna_cliente_invitato(uuid) from public, anon, authenticated;
revoke all on function public.crea_coda_avviso(uuid, text, text, date, uuid[]) from public, anon, authenticated;
revoke all on function public.segna_invio(uuid, boolean, boolean) from public, anon, authenticated;
revoke all on function public.invii_di_oggi() from public, anon, authenticated;
revoke all on function public.dati_cliente(uuid) from public, anon, authenticated;
revoke all on function public.copia_di_tutto() from public, anon, authenticated;
-- la pulizia non la può chiamare nessuno dall'app (la lancia pg_cron)
revoke all on function public.pulizia_automatica() from public, anon, authenticated;

-- e_staff() serve alle regole RLS (anche quelle dello spazio immagini)
grant execute on function public.e_staff() to authenticated;
grant execute on function public.sono_staff() to authenticated;
grant execute on function public.sveglia() to anon, authenticated;
grant execute on function public.prodotto_usato(text, text, boolean) to authenticated;
grant execute on function public.cambia_stato_ordine(uuid, text) to authenticated;
grant execute on function public.segna_cliente_invitato(uuid) to authenticated;
grant execute on function public.crea_coda_avviso(uuid, text, text, date, uuid[]) to authenticated;
grant execute on function public.segna_invio(uuid, boolean, boolean) to authenticated;
grant execute on function public.invii_di_oggi() to authenticated;
grant execute on function public.dati_cliente(uuid) to authenticated;
grant execute on function public.copia_di_tutto() to authenticated;


-- ---------------------------------------------------------------------
-- 8. I dati di partenza
-- ---------------------------------------------------------------------

-- La riga delle impostazioni (con i valori di partenza)
insert into public.impostazioni (id) values (1) on conflict do nothing;

-- Il tipo di base "Giornata speciale" è stato aggiunto dopo: su un database
-- già creato bisogna allargare il controllo sulle chiavi ammesse
-- e far posto nell'ordine (Chiusura passa a 4, Altro a 5).
alter table public.tipi_messaggio drop constraint if exists tipi_chiave_valida;
alter table public.tipi_messaggio add constraint tipi_chiave_valida
  check (chiave is null or chiave in ('ordine_arrivato', 'offerta', 'giornata', 'chiusura', 'altro'));
update public.tipi_messaggio set ordine = 4 where chiave = 'chiusura' and ordine = 3;
update public.tipi_messaggio set ordine = 5 where chiave = 'altro' and ordine = 4;

-- I 5 tipi di base e i loro modelli. I modelli si inseriscono solo
-- quando il tipo viene creato adesso: se la proprietaria li ha
-- cancellati, rilanciando il file non tornano.
do $$
declare
  nuovo_tipo uuid;
begin
  insert into public.tipi_messaggio (nome, chiave, di_base, destinatari, ordine)
  values ('Ordine arrivato', 'ordine_arrivato', true, 'singolo', 1)
  on conflict do nothing
  returning id into nuovo_tipo;
  if nuovo_tipo is not null then
    insert into public.modelli (tipo_id, nome, testo, preferito) values
      (nuovo_tipo, 'Avviso completo', 'Buongiorno {nome}, il suo ordine è arrivato alla {negozio}. Può passare a ritirarlo negli orari di apertura: {orari}. Grazie!', true),
      (nuovo_tipo, 'Avviso breve', 'Buongiorno {nome}, è arrivato il suo ordine. La aspettiamo alla {negozio}!', false);
  end if;

  insert into public.tipi_messaggio (nome, chiave, di_base, destinatari, ordine)
  values ('Offerta', 'offerta', true, 'consenso', 2)
  on conflict do nothing
  returning id into nuovo_tipo;
  if nuovo_tipo is not null then
    insert into public.modelli (tipo_id, nome, testo, preferito) values
      (nuovo_tipo, 'Nuove offerte', 'Buongiorno {nome}, alla {negozio} ci sono nuove offerte! Le trova nell''immagine. La aspettiamo!', true);
  end if;

  -- Giornate gratuite in negozio (udito, pelle...): sono pubblicità,
  -- quindi solo a chi ha detto sì
  insert into public.tipi_messaggio (nome, chiave, di_base, destinatari, ordine)
  values ('Giornata speciale', 'giornata', true, 'consenso', 3)
  on conflict do nothing
  returning id into nuovo_tipo;
  if nuovo_tipo is not null then
    insert into public.modelli (tipo_id, nome, testo, preferito) values
      (nuovo_tipo, 'Giornata speciale', 'Buongiorno {nome}, {data} alla {negozio} c''è una giornata speciale gratuita! Trova tutte le informazioni nell''immagine. I posti sono limitati: per prenotare risponda a questo messaggio o passi in negozio.', true),
      (nuovo_tipo, 'Controllo dell''udito', 'Buongiorno {nome}, {data} alla {negozio} può fare un controllo gratuito dell''udito. I posti sono limitati: per prenotare risponda a questo messaggio o passi in negozio.', false),
      (nuovo_tipo, 'Analisi della pelle', 'Buongiorno {nome}, {data} alla {negozio} c''è una giornata gratuita di analisi della pelle, con consigli su misura per lei. I posti sono limitati: per prenotare risponda a questo messaggio o passi in negozio.', false);
  end if;

  insert into public.tipi_messaggio (nome, chiave, di_base, destinatari, ordine)
  values ('Chiusura', 'chiusura', true, 'consenso_e_ordini', 4)
  on conflict do nothing
  returning id into nuovo_tipo;
  if nuovo_tipo is not null then
    insert into public.modelli (tipo_id, nome, testo, preferito) values
      (nuovo_tipo, 'Chiusura straordinaria', 'Gentile {nome}, la avvisiamo che la {negozio} resterà chiusa {data}. Ci scusiamo per il disagio.', true);
  end if;

  insert into public.tipi_messaggio (nome, chiave, di_base, destinatari, ordine)
  values ('Altro', 'altro', true, 'consenso', 5)
  on conflict do nothing
  returning id into nuovo_tipo;
  if nuovo_tipo is not null then
    insert into public.modelli (tipo_id, nome, testo, preferito) values
      (nuovo_tipo, 'Messaggio libero', 'Buongiorno {nome}, ', true);
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 9. Lo spazio per le immagini (Storage): "immagini"
--    Privato, al massimo 2 MB a file, solo JPEG, PNG e WEBP.
--    Si legge, si carica e si cancella solo se e_staff().
--    I file si caricano solo in modelli/ o avvisi/, con un nome semplice.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('immagini', 'immagini', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "immagini_staff_legge" on storage.objects;
create policy "immagini_staff_legge" on storage.objects
  for select to authenticated
  using (bucket_id = 'immagini' and (select public.e_staff()));

drop policy if exists "immagini_staff_carica" on storage.objects;
create policy "immagini_staff_carica" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'immagini'
              and (select public.e_staff())
              and name ~ '^(modelli|avvisi)/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$');

drop policy if exists "immagini_staff_modifica" on storage.objects;
create policy "immagini_staff_modifica" on storage.objects
  for update to authenticated
  using (bucket_id = 'immagini' and (select public.e_staff()))
  with check (bucket_id = 'immagini'
              and (select public.e_staff())
              and name ~ '^(modelli|avvisi)/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$');

drop policy if exists "immagini_staff_cancella" on storage.objects;
create policy "immagini_staff_cancella" on storage.objects
  for delete to authenticated
  using (bucket_id = 'immagini' and (select public.e_staff()));


-- ---------------------------------------------------------------------
-- 10. La pulizia automatica ogni notte (pg_cron)
--     pg_cron usa l'ora UTC: 2:30 UTC sono le 3:30 in Italia d'inverno
--     (le 4:30 d'estate). Se pg_cron non c'è, il blocco non si ferma:
--     scrive solo un avviso.
-- ---------------------------------------------------------------------
do $$
begin
  begin
    create extension if not exists pg_cron with schema pg_catalog;
  exception when others then
    raise notice 'pg_cron non è disponibile (%): la pulizia automatica non è programmata', sqlerrm;
  end;

  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    -- con lo stesso nome il lavoro viene aggiornato, non duplicato
    perform cron.schedule('pulizia-automatica-parafarmacia', '30 2 * * *', 'select public.pulizia_automatica();');
    raise notice 'Pulizia automatica programmata ogni notte';
  end if;
end $$;


-- =====================================================================
-- DA FARE A MANO, una volta sola, dopo che la proprietaria ha creato il
-- suo account (Authentication -> Users). Togli i "--" davanti alle tre
-- righe qui sotto, scrivi la sua email e premi Run:
--
-- insert into public.staff (user_id, nome)
-- select id, 'Proprietaria' from auth.users where email = 'email.della.proprietaria@esempio.it'
-- on conflict (user_id) do nothing;
-- =====================================================================


-- =====================================================================
-- 8. Giornate speciali e prenotazioni (aggiunte il 21/12/2026)
--    Una giornata (per esempio "Controllo dell'udito") ha una data, un
--    orario di inizio e di fine e la durata di ogni visita: gli orari
--    sono 9:00, 9:20, 9:40... La proprietaria segna a mano chi si prenota.
-- =====================================================================

create table if not exists public.giornate (
  id uuid primary key default gen_random_uuid(),
  titolo text not null,
  data date not null,
  ora_inizio time not null,
  ora_fine time not null,
  durata_minuti int not null default 20,
  posti_per_orario int not null default 1,
  note text not null default '',
  annullata boolean not null default false,
  creato timestamptz not null default now(),
  aggiornato timestamptz not null default now(),
  constraint giornate_titolo_valido check (char_length(titolo) between 1 and 100 and btrim(titolo) <> ''),
  constraint giornate_orari_validi check (ora_fine > ora_inizio),
  constraint giornate_durata_valida check (durata_minuti between 5 and 240),
  constraint giornate_posti_validi check (posti_per_orario between 1 and 20),
  constraint giornate_note_valide check (char_length(note) <= 500)
);

create table if not exists public.prenotazioni (
  id uuid primary key default gen_random_uuid(),
  giornata_id uuid not null references public.giornate (id) on delete cascade,
  cliente_id uuid not null references public.clienti (id) on delete cascade,
  orario time not null,
  presente boolean,              -- null = non ancora segnato
  confermata_il timestamptz,     -- quando gli è stato mandato il messaggio di conferma
  promemoria_il timestamptz,     -- quando gli è stato mandato il promemoria
  note text not null default '',
  creato timestamptz not null default now(),
  aggiornato timestamptz not null default now(),
  constraint prenotazioni_una_per_cliente unique (giornata_id, cliente_id),
  constraint prenotazioni_note_valide check (char_length(note) <= 300)
);
create index if not exists prenotazioni_giornata on public.prenotazioni (giornata_id, orario);
create index if not exists prenotazioni_cliente on public.prenotazioni (cliente_id);

-- L'orario deve essere uno di quelli della giornata e non già pieno
create or replace function public.prenotazioni_controlla_orario()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  riga_giornata public.giornate;
  minuti int;
  occupati int;
begin
  -- blocco la giornata: due prenotazioni insieme non prendono lo stesso posto
  select * into riga_giornata from public.giornate where id = new.giornata_id for update;
  if not found then
    raise exception 'Giornata non trovata';
  end if;
  if new.orario < riga_giornata.ora_inizio
     or new.orario + (riga_giornata.durata_minuti || ' minutes')::interval > riga_giornata.ora_fine then
    raise exception 'L''orario % è fuori dalla giornata', to_char(new.orario, 'HH24:MI');
  end if;
  minuti := (extract(epoch from (new.orario - riga_giornata.ora_inizio)) / 60)::int;
  if minuti % riga_giornata.durata_minuti <> 0 then
    raise exception 'L''orario % non è uno degli orari della giornata', to_char(new.orario, 'HH24:MI');
  end if;
  select count(*) into occupati
    from public.prenotazioni p
   where p.giornata_id = new.giornata_id
     and p.orario = new.orario
     and p.id <> new.id;
  if occupati >= riga_giornata.posti_per_orario then
    raise exception 'L''orario % è già occupato', to_char(new.orario, 'HH24:MI');
  end if;
  return new;
end;
$$;

create or replace trigger prenotazioni_controlli before insert or update of orario, giornata_id on public.prenotazioni
  for each row execute function public.prenotazioni_controlla_orario();
create or replace trigger giornate_aggiornato before update on public.giornate
  for each row execute function public.metti_aggiornato();
create or replace trigger prenotazioni_aggiornato before update on public.prenotazioni
  for each row execute function public.metti_aggiornato();
create or replace trigger registro_giornate after insert or update or delete on public.giornate
  for each row execute function public.scrivi_registro();
create or replace trigger registro_prenotazioni after insert or update or delete on public.prenotazioni
  for each row execute function public.scrivi_registro();

alter table public.giornate enable row level security;
alter table public.prenotazioni enable row level security;

drop policy if exists "solo_staff" on public.giornate;
create policy "solo_staff" on public.giornate
  for all to authenticated
  using ((select public.e_staff())) with check ((select public.e_staff()));

drop policy if exists "solo_staff" on public.prenotazioni;
create policy "solo_staff" on public.prenotazioni
  for all to authenticated
  using ((select public.e_staff())) with check ((select public.e_staff()));

revoke all on table public.giornate, public.prenotazioni from public, anon, authenticated;
grant select, insert, update, delete on table public.giornate, public.prenotazioni to authenticated;
revoke all on function public.prenotazioni_controlla_orario() from public, anon, authenticated;

