-- Kontaktadresse für die US-Börsenaufsicht (SEC): Ohne erklärten Absender mit E-Mail weist EDGAR jeden automatischen
-- Abruf ab («Undeclared Automated Tool»). Cyril trägt sie in der App (Betrieb) ein; gelesen wird sie nur von der Edge
-- Function (Einreichungen für die Redaktion, Insider-Geschäfte für das Werk) und nur im Kopf des Abrufs mitgeschickt.
create or replace function public.zt_quellen_schluessel_setzen(n text, w text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.ist_cyril() then raise exception 'nur Cyril'; end if;
  if n not in ('massive_apikey', 'eodhd_apikey', 'sec_kontakt') then raise exception 'unbekannte Quelle'; end if;
  w := btrim(coalesce(w, ''));
  if n = 'sec_kontakt' then
    if length(w) > 200 or w !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Das sieht nicht wie eine E-Mail-Adresse aus'; end if;
  elsif length(w) < 8 or length(w) > 200 or w ~ '\s' then raise exception 'Das sieht nicht wie ein Schlüssel aus'; end if;
  insert into privat.geheim (name, wert, stand) values (n, w, now())
    on conflict (name) do update set wert = excluded.wert, stand = now();
end $$;

create or replace function public.zt_quellen_schluessel_stand()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when public.ist_cyril() then jsonb_build_object(
    'massive', (select stand from privat.geheim where name = 'massive_apikey' and wert <> ''),
    'eodhd', (select stand from privat.geheim where name = 'eodhd_apikey' and wert <> ''),
    'sec', (select stand from privat.geheim where name = 'sec_kontakt' and wert <> ''))
  else '{}'::jsonb end
$$;

revoke all on function public.zt_quellen_schluessel_setzen(text, text) from public, anon;
revoke all on function public.zt_quellen_schluessel_stand() from public, anon;
grant execute on function public.zt_quellen_schluessel_setzen(text, text) to authenticated;
grant execute on function public.zt_quellen_schluessel_stand() to authenticated;
