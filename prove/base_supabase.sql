-- =====================================================================
-- Il "Supabase finto" minimo per le prove con PGlite
--
-- Su Supabase vero queste cose esistono già. Qui le ricreiamo uguali
-- quanto basta perché database.sql giri SENZA modifiche:
--   - i ruoli anon, authenticated e service_role;
--   - i permessi che Supabase dà da solo nello schema public
--     (è proprio la "trappola" da cui database.sql si deve difendere);
--   - lo schema auth: la tabella users e le funzioni uid(), role(), jwt();
--   - lo schema storage: le tabelle buckets e objects, con RLS accesa.
--
-- Come si simula un utente (dentro una transazione):
--   begin;
--   select set_config('request.jwt.claims',
--     '{"sub":"<uuid>","role":"authenticated","aal":"aal2"}', true);
--   set local role authenticated;
--   ... le query ...
--   commit;   (oppure rollback)
--
-- Si può eseguire più volte sullo stesso database.
-- NON va mai eseguito su Supabase vero.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. I ruoli (nessuno può fare login: si usano con "set role")
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  -- service_role è la chiave segreta: su Supabase salta le regole RLS
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 2. Lo schema public con i permessi "di fabbrica" di Supabase
--    Ogni tabella, funzione e sequenza nuova creata da postgres
--    diventa usabile da anon e authenticated, se nessuno li toglie.
--    In più ogni funzione nuova è eseguibile da PUBLIC (regola di Postgres).
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;


-- ---------------------------------------------------------------------
-- 3. Lo schema auth
-- ---------------------------------------------------------------------
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

-- Gli account (su Supabase ha molte più colonne: qui bastano queste)
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  created_at timestamptz not null default now()
);
-- anon e authenticated non leggono gli account, come su Supabase
revoke all on table auth.users from anon, authenticated;

-- Le tre funzioni leggono il token (JWT) che Supabase mette in
-- "request.jwt.claims" a ogni richiesta, proprio come su Supabase.

-- L'id dell'utente collegato (null se non c'è nessuno)
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;

-- Il ruolo scritto nel token: 'anon' o 'authenticated'
create or replace function auth.role()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text;
$$;

-- Tutto il token, per esempio auth.jwt() ->> 'aal'
create or replace function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb;
$$;

grant execute on function auth.uid() to anon, authenticated, service_role;
grant execute on function auth.role() to anon, authenticated, service_role;
grant execute on function auth.jwt() to anon, authenticated, service_role;


-- ---------------------------------------------------------------------
-- 4. Lo schema storage (lo spazio per i file)
-- ---------------------------------------------------------------------
create schema if not exists storage;
grant usage on schema storage to anon, authenticated, service_role;

-- Gli "spazi" (bucket), per esempio "immagini"
create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  owner uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  public boolean default false,
  avif_autodetection boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  owner_id text
);
create unique index if not exists bname on storage.buckets (name);

-- I file: una riga per file. Il contenuto vero, su Supabase, sta fuori
-- dal database; qui interessano solo le righe e le regole RLS.
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  last_accessed_at timestamptz default now(),
  metadata jsonb,
  path_tokens text[] generated always as (string_to_array(name, '/')) stored,
  version text,
  owner_id text,
  user_metadata jsonb
);
create unique index if not exists bucketid_objname on storage.objects (bucket_id, name);

-- Come su Supabase: RLS accesa e permessi larghi, decidono le regole
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant all on table storage.buckets to anon, authenticated, service_role;
grant all on table storage.objects to anon, authenticated, service_role;

-- Le cartelle di un percorso: 'modelli/a.jpg' -> {modelli}
create or replace function storage.foldername(name text)
returns text[]
language plpgsql
immutable
as $$
declare
  parti text[];
begin
  parti := string_to_array(name, '/');
  return parti[1:array_length(parti, 1) - 1];
end;
$$;

-- Il nome del file: 'modelli/a.jpg' -> 'a.jpg'
create or replace function storage.filename(name text)
returns text
language plpgsql
immutable
as $$
declare
  parti text[];
begin
  parti := string_to_array(name, '/');
  return parti[array_length(parti, 1)];
end;
$$;

-- L'estensione: 'modelli/a.jpg' -> 'jpg'
create or replace function storage.extension(name text)
returns text
language plpgsql
immutable
as $$
declare
  parti text[];
begin
  parti := string_to_array(storage.filename(name), '.');
  return parti[array_length(parti, 1)];
end;
$$;
