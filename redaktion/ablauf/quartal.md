# Ablauf des Quartalsrückblicks (Ombudsmann)

**Keine Freigaben:** Im Lauf ist niemand da, der eine Frage oder Freigabe beantwortet; ein Schritt, der eine verlangt, hält den ganzen Lauf an. Webseiten darum nur über Treffer der Websuche abrufen oder über Links auf einer schon abgerufenen Seite, nie eine Adresse selbst zusammensetzen, aus einer Datei übernehmen oder ihren Pfad ändern (EDGAR, FRED, Firmenseiten). Findet sich eine Quelle so nicht: andere Suchbegriffe oder als Lücke vermerken. Diese Regel gibst du jedem Unteragenten wörtlich mit.

Läuft am 5. Januar, April, Juli und Oktober, und einmal am Ende des Probebetriebs.

## 0. Vorbereitung
Wie in `ausgabe.md`, Abschnitt 0.

## 1. Start
```bash
TW_RK=<Wert> python3 -m werk.redaktion start --art quartal --neu
```

## 2. Bilanz schreiben (Rolle Ombudsmann, eigene Instanz, Modell opus)
Unteragent mit `model: "opus"`, Auftrag `/tmp/tw/redaktion/rollen/ombudsmann.md`, Arbeitsordner `/tmp/redaktion`. Er liest `lage.json` (Zeugnis unter `zeugnis`, alle Calls) und schreibt `entwurf.json` (Art `quartal`) und, falls nötig, `statut_vorschlag.md`.

## 3. Prüfen
Faktenprüfer (Unteragent, `model: "sonnet"`): Stimmen alle Zahlen mit `lage.json` überein? Ergebnis `faktenpruefung.json`. Dann `python3 -m werk.redaktion pruefen --endgueltig` bis fehlerfrei.

## 4. Veröffentlichen
```bash
TW_RK=<Wert> python3 -m werk.redaktion einreichen
```
Falls ein Statut-Vorschlag vorliegt:
```bash
TW_RK=<Wert> python3 -m werk.redaktion statut-vorschlag /tmp/redaktion/statut_vorschlag.md --version <x.y> --begruendung "<ein Satz>"
```
Er tritt erst mit dem Ja des Herausgebers in der App in Kraft. Letzte Antwort `ok` oder `fehler`.
