-- Kursmodell nach Statut 0.10 (21.12.2026): keine Gegenprüfung mehr mit Zweitquellen, stattdessen eine Plausibilitätsprüfung
-- jeder Reihe in sich (werk/kurse.py plausibel). Auffällige Tage tragen den Grund und dürfen nicht als Beleg dienen.
-- zweitquelle_abw bleibt für die alten Zeilen stehen, wird aber nicht mehr geschrieben.
alter table public.zt_kurse add column if not exists pruefung text;
alter table public.zt_kurse drop constraint if exists zt_kurse_pruefung_check;
alter table public.zt_kurse add constraint zt_kurse_pruefung_check check (pruefung is null or pruefung in ('sprung', 'kerze', 'luecke'));
comment on column public.zt_kurse.pruefung is 'Plausibilität: null = unauffällig; sprung (über 20 % ohne Split), kerze (Hoch/Tief passt nicht), luecke (über 10 Tage ohne Kurs)';
comment on column public.zt_kurse.quelle is 'Quelle des Tages: massive (US, jüngste Tage), ezb (Devisen), yahoo (übrige und Verlauf)';

-- Quellenarten nach Statut 0.10 (3.2): A amtlich/primär, B Marktpreis mit Geld dahinter, C Journalismus und Fachdienste,
-- D Aufmerksamkeit (nie Beleg für eine Tatsache über die Welt). Fakten vor 0.10 behalten ihre Stufe in der alten Bedeutung.
alter table public.zt_fakten drop constraint if exists zt_fakten_stufe_check;
alter table public.zt_fakten add constraint zt_fakten_stufe_check check (stufe in ('A', 'B', 'C', 'D'));
