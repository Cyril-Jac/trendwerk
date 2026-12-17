-- Verzicht als Schatten-Signal (Chat 17.12.2026): Das Werk misst den besten Kandidaten einer Ausgabe mit «diesmal nichts»
-- wie eine Warnung und schreibt den Stand unter quelle «verzicht» (id «V-<Ausgabe>»). Zählt nie ins Zeugnis des Autors.
alter table public.zt_prognose_stand drop constraint if exists zt_prognose_stand_quelle_check;
alter table public.zt_prognose_stand add constraint zt_prognose_stand_quelle_check
  check (quelle in ('autor', 'anfrage', 'verzicht'));
