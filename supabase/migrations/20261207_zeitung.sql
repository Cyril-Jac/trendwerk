-- Trendwerk 3: Zeitung, Prognose-Protokoll, Bewertung, Depot-Sicht.
-- Grundsätze:
--   * Veröffentlichtes ist unveränderlich (Ausgaben, Calls, Fakten, Ereignisse, Korrekturen): kein UPDATE, kein DELETE.
--   * Der Zeitstempel der Veröffentlichung kommt vom Server (now()), nie vom Schreibenden.
--   * Lesen: nur Cyril mit Login (ist_cyril). Schreiben: Cyril nur Fragen, Anfragen, Zuordnungen, Einstellungen,
--     Statut-Entscheid; alles andere schreibt die Edge Function «zeitung» mit der Service-Rolle.
--   * Die Redaktion kommt nie an Cyrils Daten: Die Edge Function gibt ihr nur Zeitung, Kurse und eigene Bilanz.

create or replace function public.zt_unveraenderlich() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Trendwerk: % in % ist nicht erlaubt (Veröffentlichtes bleibt, wie es ist; Korrekturen als neue Zeile)',
    tg_op, tg_table_name using errcode = 'P0001';
end $$;

-- ---------------------------------------------------------------- Statut
create table if not exists public.zt_statut (
  version text primary key,
  text text not null,
  sha text not null,
  status text not null check (status in ('vorgeschlagen', 'in_kraft', 'abgeloest', 'abgelehnt')),
  begruendung text,
  vorgeschlagen_at timestamptz not null default now(),
  entschieden_at timestamptz
);
comment on table public.zt_statut is 'Trendwerk 3: Statut der Redaktion. Änderungen nur mit Cyrils Ja (zt_statut_entscheiden).';

-- ---------------------------------------------------------------- Instrumente (Stammdaten)
create table if not exists public.zt_instrumente (
  symbol text primary key,                 -- Yahoo-Symbol
  name text,
  boerse text,                             -- Yahoo exchangeName oder MIC
  mic text,
  waehrung text,
  art text,                                -- Aktie, ETF, ETP
  thema text,
  region text,
  land text,
  benchmark text,                          -- Themen-ETF (Yahoo-Symbol)
  saxo text,                               -- Saxo-Symbol, z. B. SAP:xetr
  hebel numeric not null default 1,
  handelbar boolean,
  umsatz_chf numeric,                      -- Median Tagesumsatz 20 Tage in CHF
  quelle text,
  aktualisiert_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- Kursarchiv (öffentliche Marktdaten)
create table if not exists public.zt_kurse (
  symbol text not null,
  datum date not null,
  eroeffnung numeric,
  hoch numeric,
  tief numeric,
  schluss numeric not null,
  dividende numeric not null default 0,    -- Dividende mit Ex-Tag an diesem Tag (je Stück)
  volumen numeric,
  waehrung text,
  quelle text not null default 'yahoo',
  zweitquelle_abw numeric,                 -- Abweichung Schlusskurs zur Zweitquelle in Prozent (null = nicht geprüft)
  geholt_at timestamptz not null default now(),
  primary key (symbol, datum)
);
create index if not exists zt_kurse_datum on public.zt_kurse (datum);

-- ---------------------------------------------------------------- Datenfakten aus Code (FRED, EDGAR, Polymarket ...)
create table if not exists public.zt_daten (
  quelle text not null,                    -- fred, edgar, polymarket
  schluessel text not null,                -- z. B. DGS10, MSFT, slug
  datum date not null,
  wert jsonb not null,
  url text,
  geholt_at timestamptz not null default now(),
  primary key (quelle, schluessel, datum)
);

-- ---------------------------------------------------------------- Zeitung
create table if not exists public.zt_ausgaben (
  id text primary key,                     -- A-2026-12-09, E-2026-12-09-1, T-..., Q-2027-1
  art text not null check (art in ('ausgabe', 'eilmeldung', 'these', 'quartal')),
  nummer integer not null,
  titel text not null,
  dachzeile text,
  lead text,
  inhalt jsonb not null,                   -- {abschnitte:[{titel, text}]}
  diesmal_nichts boolean not null default false,
  bester_kandidat jsonb,
  haltungen jsonb not null default '[]',
  gegenlesung jsonb not null default '[]',
  faktenpruefung jsonb not null default '{}',
  kennzahlen jsonb not null default '{}',
  statut_version text not null references public.zt_statut (version),
  modelle jsonb not null default '{}',
  tokens jsonb not null default '{}',
  probe boolean not null default true,
  veroeffentlicht_at timestamptz not null default now()
);
create unique index if not exists zt_ausgaben_nummer on public.zt_ausgaben (nummer);

create table if not exists public.zt_fakten (
  id text primary key,                     -- F-<ausgabe>-<n>
  ausgabe_id text not null references public.zt_ausgaben (id),
  aussage text not null,
  typ text not null check (typ in ('zahl', 'datum', 'ereignis', 'zitat', 'aussage')),
  wert jsonb,
  quelle_url text not null,
  quelle_titel text,
  quelle_datum date,
  stufe text not null check (stufe in ('A', 'B', 'C')),
  original text,
  uebersetzung text,
  symbole text[] not null default '{}',
  pruefung jsonb not null default '{}',
  erfasst_at timestamptz not null default now()
);
create index if not exists zt_fakten_ausgabe on public.zt_fakten (ausgabe_id);
create index if not exists zt_fakten_symbole on public.zt_fakten using gin (symbole);

create table if not exists public.zt_calls (
  id text primary key,                     -- C-0001
  ausgabe_id text not null references public.zt_ausgaben (id),
  art text not null check (art in ('kauf', 'warnung')),
  symbol text not null,
  name text not null,
  waehrung text,
  ausfuehrung jsonb not null,              -- {typ: markt|limit|kurs_bedingung|ereignis_bedingung, limit, richtung, kurs, ereignis, gueltig_bis}
  these text not null,
  fahrplan jsonb not null,                 -- [{ereignis, erwartet_bis, pruefung}]
  outperformance_ab date,
  horizont_bis date not null,
  ausstieg jsonb not null,                 -- {plan, kursziel, stopp, signale[]}
  scheitern text not null,
  einsatz text not null check (einsatz in ('klein', 'normal', 'gross')),
  ueberzeugung text not null check (ueberzeugung in ('niedrig', 'mittel', 'hoch')),
  faktenlage text not null check (faktenlage in ('belegt', 'teilweise', 'spekulation')),
  benchmark_welt text not null,
  benchmark_thema text not null,
  fakten text[] not null default '{}',
  probe boolean not null default true,
  erstellt_at timestamptz not null default now()
);
create index if not exists zt_calls_ausgabe on public.zt_calls (ausgabe_id);

-- Alles, was nach der Veröffentlichung mit einem Call geschieht: Haltung der Redaktion, Ausführung, Ausstieg, Fahrplan-Urteil.
create table if not exists public.zt_call_ereignisse (
  id bigint generated always as identity primary key,
  call_id text not null references public.zt_calls (id),
  art text not null check (art in ('haltung', 'ausgefuehrt', 'nicht_ausgefuehrt', 'bedingung_erfuellt', 'bedingung_verfallen',
                                   'ausgestiegen', 'fahrplan', 'korrektur')),
  ausgabe_id text references public.zt_ausgaben (id),
  datum date,
  kurs numeric,
  daten jsonb not null default '{}',
  quelle text not null,                    -- ausgabe | werk
  erfasst_at timestamptz not null default now()
);
create index if not exists zt_call_ereignisse_call on public.zt_call_ereignisse (call_id);
create unique index if not exists zt_call_ereignisse_einmal on public.zt_call_ereignisse (call_id, art)
  where art in ('ausgefuehrt', 'nicht_ausgefuehrt', 'ausgestiegen', 'bedingung_verfallen');

create table if not exists public.zt_korrekturen (
  id bigint generated always as identity primary key,
  ausgabe_id text not null references public.zt_ausgaben (id),
  text text not null,
  erfasst_at timestamptz not null default now()
);

-- Abgeleitete Bewertung je Prognose (Calls des Autors und Anfrage-Analysen), täglich neu gerechnet.
create table if not exists public.zt_prognose_stand (
  quelle text not null check (quelle in ('autor', 'anfrage')),
  id text not null,
  daten jsonb not null,
  aktualisiert_at timestamptz not null default now(),
  primary key (quelle, id)
);

-- Abgeleitete Gesamtstände (Zeugnis, Depot-Analyse, Vergleich, Anlässe, Kostenmodell, Datenqualität).
create table if not exists public.zt_stand (
  schluessel text primary key,
  daten jsonb not null,
  aktualisiert_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- Leserseite (Cyril)
create table if not exists public.zt_fragen (
  id uuid primary key default gen_random_uuid(),
  bezug_art text check (bezug_art in ('ausgabe', 'call', 'allgemein')),
  bezug_id text,
  frage text not null check (length(frage) between 2 and 4000),
  status text not null default 'offen' check (status in ('offen', 'beantwortet', 'fehler')),
  antwort text,
  quellen jsonb not null default '[]',
  modell text,
  gestellt_at timestamptz not null default now(),
  beantwortet_at timestamptz
);

create table if not exists public.zt_anfragen (
  id uuid primary key default gen_random_uuid(),
  symbol text not null check (length(symbol) between 1 and 30),
  name text,
  status text not null default 'offen' check (status in ('offen', 'fertig', 'fehler')),
  ergebnis jsonb,
  prognose jsonb,                          -- {art: kauf|warnung|neutral, horizont_bis, ...} wie ein Call
  modell text,
  gestellt_at timestamptz not null default now(),
  beantwortet_at timestamptz
);

create table if not exists public.zt_zuordnung (
  trade_id text primary key,
  call_id text references public.zt_calls (id),
  art text not null check (art in ('gefolgt', 'eigene_idee', 'auto')),
  gesetzt_at timestamptz not null default now()
);

create table if not exists public.zt_einstellungen (
  schluessel text primary key,
  wert jsonb not null,
  aktualisiert_at timestamptz not null default now()
);

create table if not exists public.zt_laeufe (
  id bigint generated always as identity primary key,
  art text not null,                       -- redaktion, wache, auskunft, quartal, werk
  status text not null check (status in ('laeuft', 'ok', 'teilweise', 'fehler', 'nichts')),
  start_at timestamptz not null default now(),
  ende_at timestamptz,
  modelle jsonb not null default '{}',
  tokens jsonb not null default '{}',
  kennzahlen jsonb not null default '{}',
  text text
);

-- ---------------------------------------------------------------- Unveränderlichkeit
create trigger zt_ausgaben_fest before update or delete on public.zt_ausgaben for each row execute function public.zt_unveraenderlich();
create trigger zt_calls_fest before update or delete on public.zt_calls for each row execute function public.zt_unveraenderlich();
create trigger zt_fakten_fest before update or delete on public.zt_fakten for each row execute function public.zt_unveraenderlich();
create trigger zt_call_ereignisse_fest before update or delete on public.zt_call_ereignisse for each row execute function public.zt_unveraenderlich();
create trigger zt_korrekturen_fest before update or delete on public.zt_korrekturen for each row execute function public.zt_unveraenderlich();

-- Statut: Text und Version bleiben; nur der Status darf wechseln (über zt_statut_entscheiden oder die Edge Function).
create or replace function public.zt_statut_schutz() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'Trendwerk: Statut-Fassungen werden nicht gelöscht'; end if;
  if new.text is distinct from old.text or new.version is distinct from old.version or new.sha is distinct from old.sha then
    raise exception 'Trendwerk: Statut-Text ist unveränderlich, neue Fassung als neue Version vorschlagen';
  end if;
  return new;
end $$;
create trigger zt_statut_fest before update or delete on public.zt_statut for each row execute function public.zt_statut_schutz();

-- Fragen: Cyril stellt, die Auskunft beantwortet einmal; die Frage selbst bleibt.
create or replace function public.zt_fragen_schutz() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'Trendwerk: Fragen werden nicht gelöscht'; end if;
  if new.frage is distinct from old.frage or new.gestellt_at is distinct from old.gestellt_at
     or new.bezug_id is distinct from old.bezug_id then
    raise exception 'Trendwerk: Eine gestellte Frage bleibt, wie sie ist';
  end if;
  if old.status = 'beantwortet' and new.antwort is distinct from old.antwort then
    raise exception 'Trendwerk: Eine Antwort wird nicht überschrieben';
  end if;
  return new;
end $$;
create trigger zt_fragen_fest before update or delete on public.zt_fragen for each row execute function public.zt_fragen_schutz();

create or replace function public.zt_anfragen_schutz() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'Trendwerk: Anfragen werden nicht gelöscht'; end if;
  if new.symbol is distinct from old.symbol or new.gestellt_at is distinct from old.gestellt_at then
    raise exception 'Trendwerk: Eine Anfrage bleibt, wie sie ist';
  end if;
  if old.status = 'fertig' and (new.ergebnis is distinct from old.ergebnis or new.prognose is distinct from old.prognose
     or new.beantwortet_at is distinct from old.beantwortet_at) then
    raise exception 'Trendwerk: Eine fertige Anfrage-Analyse bleibt, wie sie ist';
  end if;
  return new;
end $$;
create trigger zt_anfragen_fest before update or delete on public.zt_anfragen for each row execute function public.zt_anfragen_schutz();

-- ---------------------------------------------------------------- Veröffentlichen (atomar, nur Service-Rolle)
-- Erwartet fertige, global nummerierte Daten (die Edge Function vergibt IDs und ersetzt die Belegmarken).
create or replace function public.zt_veroeffentlichen(b jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := b -> 'ausgabe';
  c jsonb; f jsonb; e jsonb;
  zeit timestamptz := now();
  aid text := a ->> 'id';
begin
  if aid is null then raise exception 'Ausgabe ohne id'; end if;
  insert into public.zt_ausgaben (id, art, nummer, titel, dachzeile, lead, inhalt, diesmal_nichts, bester_kandidat, haltungen,
    gegenlesung, faktenpruefung, kennzahlen, statut_version, modelle, tokens, probe, veroeffentlicht_at)
  values (aid, a ->> 'art', (a ->> 'nummer')::int, a ->> 'titel', a ->> 'dachzeile', a ->> 'lead', coalesce(a -> 'inhalt', '{}'),
    coalesce((a ->> 'diesmal_nichts')::boolean, false), a -> 'bester_kandidat', coalesce(a -> 'haltungen', '[]'),
    coalesce(a -> 'gegenlesung', '[]'), coalesce(a -> 'faktenpruefung', '{}'), coalesce(a -> 'kennzahlen', '{}'),
    a ->> 'statut_version', coalesce(a -> 'modelle', '{}'), coalesce(a -> 'tokens', '{}'), coalesce((a ->> 'probe')::boolean, true), zeit);

  for f in select * from jsonb_array_elements(coalesce(b -> 'fakten', '[]')) loop
    insert into public.zt_fakten (id, ausgabe_id, aussage, typ, wert, quelle_url, quelle_titel, quelle_datum, stufe, original,
      uebersetzung, symbole, pruefung, erfasst_at)
    values (f ->> 'id', aid, f ->> 'aussage', f ->> 'typ', f -> 'wert', f ->> 'quelle_url', f ->> 'quelle_titel',
      nullif(f ->> 'quelle_datum', '')::date, f ->> 'stufe', f ->> 'original', f ->> 'uebersetzung',
      coalesce(array(select jsonb_array_elements_text(coalesce(f -> 'symbole', '[]'))), '{}'), coalesce(f -> 'pruefung', '{}'), zeit);
  end loop;

  for c in select * from jsonb_array_elements(coalesce(b -> 'calls', '[]')) loop
    insert into public.zt_calls (id, ausgabe_id, art, symbol, name, waehrung, ausfuehrung, these, fahrplan, outperformance_ab,
      horizont_bis, ausstieg, scheitern, einsatz, ueberzeugung, faktenlage, benchmark_welt, benchmark_thema, fakten, probe, erstellt_at)
    values (c ->> 'id', aid, c ->> 'art', c ->> 'symbol', c ->> 'name', c ->> 'waehrung', c -> 'ausfuehrung', c ->> 'these',
      c -> 'fahrplan', nullif(c ->> 'outperformance_ab', '')::date, (c ->> 'horizont_bis')::date, c -> 'ausstieg', c ->> 'scheitern',
      c ->> 'einsatz', c ->> 'ueberzeugung', c ->> 'faktenlage', c ->> 'benchmark_welt', c ->> 'benchmark_thema',
      coalesce(array(select jsonb_array_elements_text(coalesce(c -> 'fakten', '[]'))), '{}'), coalesce((a ->> 'probe')::boolean, true), zeit);
  end loop;

  for e in select * from jsonb_array_elements(coalesce(b -> 'ereignisse', '[]')) loop
    insert into public.zt_call_ereignisse (call_id, art, ausgabe_id, datum, kurs, daten, quelle, erfasst_at)
    values (e ->> 'call_id', e ->> 'art', aid, nullif(e ->> 'datum', '')::date, nullif(e ->> 'kurs', '')::numeric,
      coalesce(e -> 'daten', '{}'), 'ausgabe', zeit);
  end loop;

  return jsonb_build_object('id', aid, 'veroeffentlicht_at', zeit);
end $$;
revoke all on function public.zt_veroeffentlichen(jsonb) from public, anon, authenticated;

-- Cyril entscheidet über eine vorgeschlagene Statut-Fassung.
create or replace function public.zt_statut_entscheiden(v text, ja boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  if not public.ist_cyril() then raise exception 'nur Cyril'; end if;
  select status into s from public.zt_statut where version = v;
  if s is distinct from 'vorgeschlagen' then raise exception 'Fassung % ist nicht vorgeschlagen', v; end if;
  if ja then
    update public.zt_statut set status = 'abgeloest', entschieden_at = now() where status = 'in_kraft';
    update public.zt_statut set status = 'in_kraft', entschieden_at = now() where version = v;
  else
    update public.zt_statut set status = 'abgelehnt', entschieden_at = now() where version = v;
  end if;
  return jsonb_build_object('version', v, 'status', case when ja then 'in_kraft' else 'abgelehnt' end);
end $$;
revoke all on function public.zt_statut_entscheiden(text, boolean) from public, anon;
grant execute on function public.zt_statut_entscheiden(text, boolean) to authenticated;

-- ---------------------------------------------------------------- RLS
do $$
declare t text;
begin
  foreach t in array array['zt_statut', 'zt_instrumente', 'zt_kurse', 'zt_daten', 'zt_ausgaben', 'zt_fakten', 'zt_calls',
    'zt_call_ereignisse', 'zt_korrekturen', 'zt_prognose_stand', 'zt_stand', 'zt_fragen', 'zt_anfragen', 'zt_zuordnung',
    'zt_einstellungen', 'zt_laeufe'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.ist_cyril())', t || '_lesen', t);
  end loop;
end $$;

create policy zt_fragen_stellen on public.zt_fragen for insert to authenticated
  with check (public.ist_cyril() and status = 'offen' and antwort is null);
create policy zt_anfragen_stellen on public.zt_anfragen for insert to authenticated
  with check (public.ist_cyril() and status = 'offen' and ergebnis is null and prognose is null);
create policy zt_zuordnung_setzen on public.zt_zuordnung for insert to authenticated with check (public.ist_cyril());
create policy zt_zuordnung_aendern on public.zt_zuordnung for update to authenticated using (public.ist_cyril()) with check (public.ist_cyril());
create policy zt_einstellungen_setzen on public.zt_einstellungen for insert to authenticated with check (public.ist_cyril());
create policy zt_einstellungen_aendern on public.zt_einstellungen for update to authenticated using (public.ist_cyril()) with check (public.ist_cyril());
create policy zt_instrumente_aendern on public.zt_instrumente for update to authenticated using (public.ist_cyril()) with check (public.ist_cyril());

-- Schlüssel für die beiden KI-Rollen (nur serverseitig erzeugt, nie im Code).
insert into privat.geheim (name, wert, stand)
select n, encode(extensions.gen_random_bytes(32), 'hex'), now()
from unnest(array['zeitung_redaktion_key', 'zeitung_auskunft_key']) n
where not exists (select 1 from privat.geheim g where g.name = n);
