-- Treiber-Liste der Redaktion: künftige Ereignisse und Trends, aus denen sie Kandidaten ableitet. Wissen über die Ausgaben
-- hinweg, damit nicht jede Ausgabe bei null beginnt. Geschrieben nur beim Veröffentlichen (Edge Function, service_role, in
-- derselben Transaktion wie die Ausgabe), gelesen von der Redaktion über die Lage und von Cyril in der App. Nichts über Cyril.
create table if not exists public.zt_treiber (
  id text primary key,                     -- T-0001
  titel text not null,
  art text not null check (art in ('ereignis', 'trend')),
  beschreibung text not null,
  bis date not null,                       -- bis wann es sich zeigt; über 12 Monate nur mit Zwischenschritten
  zwischenschritte jsonb not null default '[]',   -- [{ereignis, bis}]
  wahrscheinlichkeit numeric check (wahrscheinlichkeit is null or (wahrscheinlichkeit >= 0 and wahrscheinlichkeit <= 1)),
  markt jsonb,                             -- Prognosemarkt {slug, frage}; das Werk holt die Wahrscheinlichkeit jede Nacht
  firmen jsonb not null default '[]',      -- [{symbol, name, rolle: profiteur|verlierer|zweite_reihe, wirkung}]
  fakten text[] not null default '{}',
  status text not null default 'offen' check (status in ('offen', 'eingetreten', 'verworfen', 'abgelaufen')),
  abschluss jsonb,                         -- {datum, begruendung}
  erstellt_ausgabe text not null references public.zt_ausgaben (id),
  aktualisiert_ausgabe text not null references public.zt_ausgaben (id),
  erstellt_at timestamptz not null default now(),
  aktualisiert_at timestamptz not null default now()
);
create index if not exists zt_treiber_status on public.zt_treiber (status);

create table if not exists public.zt_treiber_verlauf (
  id bigint generated always as identity primary key,
  treiber_id text not null references public.zt_treiber (id),
  ausgabe_id text not null references public.zt_ausgaben (id),
  eintrag text not null check (eintrag in ('neu', 'aenderung', 'schluss')),
  daten jsonb not null default '{}',
  erfasst_at timestamptz not null default now()
);
create index if not exists zt_treiber_verlauf_treiber on public.zt_treiber_verlauf (treiber_id);

alter table public.zt_treiber enable row level security;
alter table public.zt_treiber_verlauf enable row level security;
drop policy if exists zt_treiber_lesen on public.zt_treiber;
drop policy if exists zt_treiber_verlauf_lesen on public.zt_treiber_verlauf;
create policy zt_treiber_lesen on public.zt_treiber for select to authenticated using (public.ist_cyril());
create policy zt_treiber_verlauf_lesen on public.zt_treiber_verlauf for select to authenticated using (public.ist_cyril());

-- Veröffentlichen wie bisher, dazu die Treiber
create or replace function public.zt_veroeffentlichen(b jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := b -> 'ausgabe';
  c jsonb; f jsonb; e jsonb; t jsonb;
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

  -- Treiber: neu anlegen oder ändern, jede Bewegung im Verlauf (gleiche Transaktion wie die Ausgabe)
  for t in select * from jsonb_array_elements(coalesce(b -> 'treiber', '[]')) loop
    if (t ->> 'eintrag') = 'neu' then
      insert into public.zt_treiber (id, titel, art, beschreibung, bis, zwischenschritte, wahrscheinlichkeit, markt, firmen, fakten,
        status, erstellt_ausgabe, aktualisiert_ausgabe, erstellt_at, aktualisiert_at)
      values (t ->> 'id', t ->> 'titel', t ->> 'art', t ->> 'beschreibung', (t ->> 'bis')::date, coalesce(t -> 'zwischenschritte', '[]'),
        nullif(t ->> 'wahrscheinlichkeit', '')::numeric, t -> 'markt', coalesce(t -> 'firmen', '[]'),
        coalesce(array(select jsonb_array_elements_text(coalesce(t -> 'fakten', '[]'))), '{}'), 'offen', aid, aid, zeit, zeit);
    else
      update public.zt_treiber set
        titel = coalesce(t ->> 'titel', titel), beschreibung = coalesce(t ->> 'beschreibung', beschreibung),
        bis = coalesce(nullif(t ->> 'bis', '')::date, bis), zwischenschritte = coalesce(t -> 'zwischenschritte', zwischenschritte),
        wahrscheinlichkeit = case when t ? 'wahrscheinlichkeit' then nullif(t ->> 'wahrscheinlichkeit', '')::numeric else wahrscheinlichkeit end,
        markt = case when t ? 'markt' then t -> 'markt' else markt end, firmen = coalesce(t -> 'firmen', firmen),
        fakten = (select array(select distinct x from unnest(fakten || coalesce(array(select jsonb_array_elements_text(coalesce(t -> 'fakten', '[]'))), '{}')) x)),
        status = coalesce(t ->> 'status', status),
        abschluss = case when coalesce(t ->> 'status', 'offen') <> 'offen' then jsonb_build_object('datum', zeit::date, 'begruendung', t ->> 'aenderung') else abschluss end,
        aktualisiert_ausgabe = aid, aktualisiert_at = zeit
      where id = t ->> 'id' and status = 'offen';
      if not found then raise exception 'Treiber % unbekannt oder nicht mehr offen', t ->> 'id'; end if;
    end if;
    insert into public.zt_treiber_verlauf (treiber_id, ausgabe_id, eintrag, daten, erfasst_at)
    values (t ->> 'id', aid, t ->> 'eintrag', t - 'id' - 'eintrag', zeit);
  end loop;

  return jsonb_build_object('id', aid, 'veroeffentlicht_at', zeit);
end $$;
revoke all on function public.zt_veroeffentlichen(jsonb) from public, anon, authenticated;
