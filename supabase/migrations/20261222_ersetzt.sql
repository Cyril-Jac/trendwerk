-- Eine Ausgabe durch eine neue ersetzen: Die alte Zeile bleibt unverändert (Unveränderlichkeit), eine Korrektur verweist auf die neue.
-- Die App führt ersetzte Ausgaben nicht mehr in den Listen; über alte Verweise bleiben sie lesbar.
alter table public.zt_korrekturen add column if not exists ersetzt_durch text references public.zt_ausgaben (id);
