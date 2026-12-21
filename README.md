# Trendwerk 3

Eine Zeitung über Märkte für einen einzigen Leser, geschrieben von einer unabhängigen KI-Redaktion, die nichts über ihren Leser weiss – dazu ein Prognose-Protokoll, das jeden Kauf, Ausstieg und jede Warnung ehrlich ausführt und ohne Gnade misst, und eine Depot-Sicht ohne KI.

## Aufbau

| Teil | Wo | Was |
|---|---|---|
| Redaktion | `redaktion/` | Statut (`statut/0.10.md`: Recherche von der Lage zur Firma, Quellenarten A–D mit Sperrliste, Prognosemärkte als Konsens, Ich-Form), Rollen (Rechercheur, Autor, Gegenleser, Faktenprüfer, Ombudsmann), Abläufe für Ausgabe, Eilmeldung, Quartal, Auskunft und Anfrage. Anbieterunabhängig: jeder KI-Agent mit Shell, Websuche und Unteragenten kann die Abläufe ausführen. |
| Rechenwerk | `werk/` | Kurse (je Markt eine Quelle: Massive für die jüngsten Tage der US-Titel, EZB für Devisen, Yahoo für alles übrige und den Verlauf; statt Gegenprüfung eine Plausibilitätsprüfung jeder Reihe; eigenes Archiv), Quellen der Recherche (`werk/recherche.py`: Prognosemärkte, Nachrichten, SEC-Volltext, ETF-Bestände, Aufmerksamkeit, Positionierung, Notenbanken, Termine), Börsen und Handelbarkeit, Saxo-Kosten, ehrliche Ausführung, Bewertung gegen Welt und Thema, Zeugnis, Depot-Sicht, Datenfakten (FRED, SEC EDGAR, Polymarket), Werkzeuge der Redaktion und der Auskunft. Tests in `werk/tests`. |
| Schnittstelle | `supabase/functions/zeitung` | Edge Function (`index.ts`, Quellen der Recherche in `quellen.ts`) mit drei Rollen und getrennten Wegen: `redaktion` (nie Leserdaten), `auskunft` (Anfragen nur mit Symbol), `werk` (GitHub Actions per OIDC). |
| Datenbank | `supabase/migrations` | Tabellen `zt_*`. Veröffentlichtes ist unveränderlich (Trigger), der Zeitstempel kommt vom Server, Lesen nur mit Login (RLS). |
| Oberfläche | `src/` → `app/` | TypeScript mit Preact, ohne Bauschritt auf GitHub Pages (übersetztes JavaScript liegt im Repo). Heute, Calls, Depot, Duell, Betrieb; Chat und Ordermaske als Blätter. Bedienung «Antwort zuerst» (`src/lage.ts`): jede Seite beantwortet ihre Frage auf dem ersten Handybildschirm, Details klappen auf; Grün und Rot nur für gemessene Ergebnisse, Entgangenes neutral. Die Depotseite folgt dem Aufbau von Broker-Apps (`src/depotrechnen.ts`): Wert und letzter Tag, Zeiträume gegen die Welt (Verlauf seit Kontoeröffnung aus Saxos Zeitreihe, Einzahlungen bereinigt), Beweger, Positionen mit Mini-Chart, Aufteilung als kleiner Ring (Handy) bzw. schmales Band (Laptop) mit Legende. Gewinn oder Verlust je Position und die Rückschau seit Eröffnung kommen aus den Saxo-Buchungen (`werk/depot.py` Bilanz): Courtage, Stempel, Dividenden nach Quellensteuer und CFD-Finanzierung sind enthalten. |

## Ablauf

- **Redaktion** (geplante Aufgabe, Mo/Mi/Fr ab 4:47): Lage holen, Recherche, Schreiben, Gegenlesen, Faktenprüfung, Veröffentlichung bis 7:00.
- **Eilmeldung** (Börsentage 23:53): nur wenn das Werk einen Anlass zu einem offenen Call meldet.
- **Auskunft** (7:41, 12:41, 18:41, 21:41): beantwortet Fragen aus der App und erstellt Anfrage-Analysen im Reinraum.
- **Werk** (GitHub Actions, nach US-Börsenschluss und vor der Redaktion): Kurse, Ausführung, Bewertung, Zeugnis, Anlässe, Depot-Sicht.
- **Quartalsrückblick** (5. Jan/Apr/Jul/Okt): Bilanz des Ombudsmanns, Vorschläge zum Statut; in Kraft nur mit Ja in der App.

## Ehrliche Ausführung (Kurzfassung)

Ein Call gilt ab dem Server-Zeitstempel der Veröffentlichung, zur ersten Börseneröffnung danach; Lücken zählen. Limits nur bei Erreichen, sonst «nicht ausgeführt» (mit dem, was ein Marktkauf gebracht hätte). Stopp und Ziel gegen Tageshoch und -tief, bei beidem am selben Tag der schlechtere Fall. Gemessen wird in Franken mit Dividenden, nach demselben Saxo-Kostenmodell wie die Ordermaske. Einzelheiten: `werk/ausfuehrung.py` und Statut Abschnitt 7.

## Entwickeln

```bash
npm ci && npm run bau          # TypeScript übersetzen, Preact und Schriften nach vendor/ und fonts/
npm test                       # Einheitstests der Oberfläche
python -m pytest werk/tests    # Rechenwerk
python -m pytest tests/ui      # Oberfläche im Testmodus: Barrierefreiheit, Überlauf, Bildvergleich, Budget
python -m http.server          # dann http://localhost:8000/?test (erfundene Daten)
```

Im öffentlichen Repo stehen nur Code und erfundene Beispieldaten. Echte Daten liegen in Supabase. `werkzeug/sperrliste.py` bricht ab, wenn etwas Persönliches oder ein Schlüssel im Baum liegt. Schlüssel stehen nie im Code: Actions holen ihn per OIDC, die KI-Läufe lesen ihn mit genau einer Abfrage und setzen ihn nur auf die Befehlszeile.
