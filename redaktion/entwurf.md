# Format des Entwurfs (`entwurf.json`)

Die Vorlage legt `python3 -m werk.redaktion start` an. Felder, die es bei einer Art nicht braucht, bleiben leer oder fehlen.

Alle Symbole, Namen, Themen und Zahlen im Beispiel sind Platzhalter. Sie sagen nichts darüber, welche Titel oder Themen in Frage kommen; die Auswahl ergibt sich allein aus Recherche und Statut.

```json
{
  "art": "ausgabe",
  "dachzeile": "<Thema der Ausgabe>",
  "titel": "<Schlagzeile in ganzen Wörtern>",
  "lead": "Zwei bis vier Sätze, die das Wichtigste der Ausgabe sagen.",
  "kurz": ["Erster Kernsatz, höchstens 180 Zeichen [F1].", "Zweiter Kernsatz.", "Dritter Kernsatz."],
  "abschnitte": [
    {"titel": "Was sich seit Freitag geändert hat", "text": "Fliesstext mit Belegen [F1] und Kursen [D:KURS:SYMBOL:2026-12-07]. Absätze mit Leerzeile."},
    {"titel": "Unsere offenen Calls", "text": "…"},
    {"titel": "Der beste Kandidat", "text": "…"}
  ],
  "kandidaten": [
    {"name": "<Name>", "symbol": "SYMBOL", "urteil": "nein", "grund": "Ein Satz, warum nicht, mit Beleg [F2]."},
    {"name": "<Name>", "symbol": "SYMBOL", "urteil": "bedingt", "grund": "Ein Satz, unter welcher Bedingung."}
  ],
  "diesmal_nichts": false,
  "bester_kandidat": {"symbol": "SYMBOL", "name": "<Name>", "kaufen": true,
                      "begruendung": "Mindestens zwei Sätze, warum ja oder nein, mit Belegen [F4]."},
  // nur wenn die Gegenlesung ein Ja in ein Nein gekippt hat (dann kaufen: false):
  //   "urteil_vorher": "kauf", "gekippt_weil": "Ein Satz, welcher Einwand das Ja gekippt hat."
  "haltungen": [
    {"call": "C-0001", "haltung": "bleibt", "begruendung": "Mindestens zwei Sätze mit Belegen.", "aenderung": {}},
    {"call": "C-0002", "haltung": "aendert", "begruendung": "…", "aenderung": {"stopp": 92.0, "horizont_bis": "2027-09-30", "plan": "…"}},
    {"call": "C-0003", "haltung": "raus", "begruendung": "…"}
  ],
  "calls": [
    {
      "lokal": "N1", "art": "kauf", "symbol": "SYMBOL", "name": "<Name>", "waehrung": "<Währung>",
      "ausfuehrung": {"typ": "limit", "limit": 255.0, "gueltig_bis": "2026-12-19"},
      "these": "Ganze Sätze: warum dieser Titel, warum jetzt [F4] [F5].",
      "fahrplan": [
        {"ereignis": "<Konkretes, prüfbares Ereignis>", "erwartet_bis": "2027-01-28", "pruefung": "<Wo man es nachprüft, z. B. Medienmitteilung oder Behördenentscheid>"}
      ],
      "outperformance_ab": "2027-03-31",
      "horizont_bis": "2027-09-30",
      "ausstieg": {"plan": "Raus, wenn …", "kursziel": 310.0, "stopp": 225.0, "signale": ["<Konkretes Signal, das die These widerlegt>"]},
      "scheitern": "Angenommen, der Call ist in einem Jahr gescheitert: am wahrscheinlichsten, weil …",
      "einsatz": "normal", "ueberzeugung": "mittel", "faktenlage": "belegt",
      "benchmark_thema": "THEMEN-ETF",
      "fakten": ["F4", "F5"]
    }
  ],
  "treiber": [
    {"eintrag": "neu", "lokal": "T1", "titel": "<Kurzer Name>", "art": "ereignis",
     "beschreibung": "Was eintreten kann, wer entscheidet, bis wann.", "bis": "2027-06-30",
     "zwischenschritte": [{"ereignis": "<Schritt>", "bis": "2027-02-28"}],
     "wahrscheinlichkeit": 0.35, "markt": {"url": "https://polymarket.com/event/<ereignis>", "auspraegung": "<Ausprägung>", "frage": "<Frage>"},
     "firmen": [{"symbol": "SYMBOL", "name": "<Name>", "rolle": "zweite_reihe", "wirkung": "Wie stark, mit Beleg [F6]."}],
     "fakten": ["F6", "F7"], "aenderung": "Neu aufgenommen, weil … [F6]."},
    {"eintrag": "aenderung", "id": "T-0001", "wahrscheinlichkeit": 0.5, "fakten": ["F8"],
     "aenderung": "Was sich bewegt hat und warum die Wahrscheinlichkeit steigt [F8]."},
    {"eintrag": "schluss", "id": "T-0002", "status": "eingetreten", "fakten": ["F9"],
     "aenderung": "Eingetreten am … [F9]. Die Zeitung hatte das für wahrscheinlich gehalten."}
  ],
  "fahrplan_pruefung": [],
  "gegenlesung": [
    {"einwand": "…", "antwort": "…", "geaendert": true}
  ]
}
```

## Kurzfassung und Kandidaten
Die App zeigt auf der Startseite nur ein Briefing; die Ausgabe liest man kapitelweise. Darum bei jeder Ausgabe:
- `kurz`: genau drei Kernsätze, je höchstens 180 Zeichen. Sie sagen, was sich geändert hat, was mit den offenen Calls ist und ob gekauft wird. Zahlen darin brauchen Belege wie im Text.
- `kandidaten`: jeder geprüfte Titel mit `urteil` (`ja`, `nein`, `bedingt`) und einem Satz `grund`. Die ausführliche Prüfung steht weiter im Abschnitt; die Liste ersetzt sie nicht.

## Treiber
Die Liste künftiger Ereignisse und Trends, an denen Kandidaten und Calls hängen. Sie bleibt über die Ausgaben hinaus bestehen; jede Bewegung wird mit der Ausgabe gespeichert.
- `eintrag`: `neu` (mit lokaler Kennung `T1`, `T2` …; die Zeitung vergibt `T-0001` …), `aenderung` oder `schluss` (mit `id`).
- Neu braucht `titel`, `art` (`ereignis` oder `trend`), `beschreibung`, `bis` (Datum, höchstens zwölf Monate; weiter nur mit `zwischenschritte` innerhalb dieser Frist), `firmen` (je `symbol`, `rolle`: `profiteur`, `verlierer` oder `zweite_reihe`, und `wirkung`), `fakten`.
- Jeder Eintrag braucht `aenderung`: was neu ist, was sich bewegt hat oder warum geschlossen. Bei einer Änderung stehen nur die Felder, die sich ändern; neue `fakten` kommen zu den alten dazu.
- `wahrscheinlichkeit` ist das Urteil des Autors, von 0 bis 1. `markt` verknüpft den Prognosemarkt, der dieselbe Frage stellt: `url` (Polymarket-Ereignis oder Kalshi-Serie, wie in `quellen/`), `auspraegung` und `frage`; die Zeitung holt seinen Wert dann jede Nacht. Nennt ein Beleg des Treibers einen Prognosemarkt oder ist der alte abgelaufen, muss `markt` gesetzt sein, notfalls auf `null`.
- In einer Ausgabe muss jeder fällige Treiber (`bis` vorbei) geschlossen oder mit neuem `bis` verlängert werden. Höchstens 20 offene.
- Im Fliesstext stehen Treiber mit Namen, nicht mit Kennung.

## Ausführungsarten
- `{"typ": "markt"}` – zur nächsten Eröffnung nach der Veröffentlichung.
- `{"typ": "limit", "limit": 255.0, "gueltig_bis": "JJJJ-MM-TT"}` – nur, wenn der Kurs das Limit erreicht.
- `{"typ": "kurs_bedingung", "richtung": "ueber", "kurs": 700.0, "gueltig_bis": "…"}` – kaufen, wenn der Kurs über (oder unter) die Schwelle geht.
- `{"typ": "ereignis_bedingung", "ereignis": "Zulassung durch die FDA", "gueltig_bis": "…"}` – kaufen, wenn eine spätere Ausgabe das Ereignis bestätigt (Haltung `bedingung_erfuellt`).

## Haltungen
`bleibt`, `aendert` (mit `aenderung`: `stopp`, `kursziel`, `horizont_bis`, `plan`), `raus`, und bei Ereignisbedingung `bedingung_erfuellt` oder `bedingung_faellt`.

## Belegmarken
`[F3]` Fakt dieses Laufs (aus `fakten.json`) · `[F-A-2026-12-09-3]` Fakt aus der Faktenbank · `[D:KURS:SYMBOL:DATUM]` Kurs aus dem Archiv · `[D:FRED:DGS10:DATUM]` Datenreihe · `[N1]` neuer Call dieses Entwurfs · `[C-0003]` bestehender Call.

Markdown im Text: Absätze mit Leerzeile, `**fett**`, `*kursiv*`, Aufzählungen mit `- `. Keine Überschriften im Text (dafür gibt es Abschnitte), keine Tabellen, keine Bilder.
