Trendwerk – App-Hülle (statisch). Die Daten liegen geschützt in Supabase; ohne Login ist hier nichts sichtbar.

## Aufbau (Version 2.0, 07.12.2026)
- `index.html`, `tw-app.js`, `tw-basis.js`: die App. Unten fünf Reiter (Heute, Signale, Radar, Depot, Mehr), oben Glocke (Zentrale) und Analyst.
- `ui/schale.css`, `ui/schale.js`: Bedienoberfläche fürs Handy. Lange Ansichten bekommen Reiter (Wischen wechselt), lange Karten klappen auf,
  Erklärtexte sind auf zwei Zeilen gekürzt, «Mehr» ist eine Liste mit Symbolen. Die Render-Funktionen bleiben unverändert.
- `app/module/rahmen.js`: Modul-Rahmen mit «Zentrale» (Kommandozentrale, Inbox mit Regel-Alarmen aller Module, Märkte, Schlagzeilen).
  Er lädt die Module aus `app/module/registry.json`; je Modul beschreibt `<name>.registry.json` Titel, Dateien, Alarme, eigene Ansicht oder Reiter.
- Module (Rechnung in `module/<name>`, Oberfläche in `app/module/<name>.js`, Workflow in `.github/workflows/<name>.yml`):
  - `kern`: Datenpipeline (Kurse, Fundamentaldaten, Kalender, Polymarket, FRED, SEC EDGAR, Schlagzeilen) mit Regel-Alarmen.
  - `radar-pro`: Reiter «Radar» mit Trend-Landkarte, Rangliste je Trend, Kandidaten, Depot-Plätzen. Der klassische Kursfilter bleibt unter «Mehr».
  - `thesen`: eigene Thesen der KI je Titel mit Gegenthese, Ampel der Bruchkriterien und Vergleich mit dem Radar.
  - `labor`: Entscheid-Bilanz (jeder Vorschlag der Entscheidvorlage, befolgt gegen gehalten, in Franken; Verlauf in `entscheide.json`),
    Rückrechnung der Radar-Regel, Trefferquote der Signale, Coach, Regel-Wächter, Journal-Abgleich.
  - `risiko`: Monte-Carlo, Stresstests, Korrelation, Faktoren, Hebel-ETF, CFD-Ausstieg, Positionsgrössen.
- Schlüssel fürs Gedächtnis: `.github/actions/laufschluessel` nimmt das Actions-Secret `TRENDWERK_KEY`, falls gesetzt,
  sonst einen Laufschlüssel über den OIDC-Ausweis von GitHub (nur main, Zeitplan oder Start von Hand).
- Prüfungen: `.github/workflows/pruefen.yml` (Sperrliste, alle Python- und Oberflächentests).
  Lokal: `for m in module/*/; do python -m pytest "$m" -q; done` und `node --test app/module/tests/*.test.js app/module/*.test.js module/*/tests/*.test.js ui/*.test.js`.
- Vorschau mit erfundenen Daten: `python werkzeug/beispieldaten.py <ordner>/testdaten`, App-Ordner daneben als `<ordner>/app`, dann `index.html?test` über einen lokalen Server öffnen.
- Im Repo stehen nur Code und erfundene Testdaten. Alles Persönliche liest die App nach dem Login und lesen die Workflows zur Laufzeit aus Supabase.
