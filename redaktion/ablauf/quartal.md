# Ablauf des Quartalsrückblicks (Ombudsmann)

**Keine Freigaben:** Im Lauf ist niemand da, der eine Freigabe beantwortet; ein Schritt, der eine verlangt, hält den ganzen Lauf an. Darum ruft niemand eine Adresse ab, die nicht Zeichen für Zeichen in einem eigenen Treffer der Websuche steht (kein Bauen, kein Kürzen, keine Adressen aus Dateien oder Feeds), und niemand nimmt curl oder einen Browser. Web heisst: Websuche, dann WebFetch auf die eigenen Treffer, und die eigenen Befehle (`quellen`, `kurse`, `einreichungen`). Das gilt für jede Rolle; ihr Text in `redaktion/agenten/` sagt es ihr als Erstes. Wie du die Rollen startest, steht in `ausgabe.md`, Abschnitt 0 («Rollen starten»).

Läuft am 5. Januar, April, Juli und Oktober, und einmal am Ende des Probebetriebs.

## 0. Vorbereitung
Wie in `ausgabe.md`, Abschnitt 0.

## 1. Start
```bash
TW_RK=<Wert> python3 -m werk.redaktion start --art quartal --neu
```

## 2. Bilanz schreiben (Rolle Ombudsmann, eigene Instanz, Modell opus)
Unteragent mit `subagent_type: "tw-ombudsmann"` (Modell opus), Arbeitsordner `/tmp/redaktion`. Er liest `lage.json` (Zeugnis unter `zeugnis`, alle Calls) und schreibt `entwurf.json` (Art `quartal`) und, falls nötig, `statut_vorschlag.md`.

## 3. Prüfen
Faktenprüfer (Unteragent, `subagent_type: "tw-faktenpruefer"`): Stimmen alle Zahlen mit `lage.json` überein? Vorher `python3 -m werk.redaktion faktencheck`, Ergebnis `faktenpruefung.json`, nach Korrekturen `python3 -m werk.redaktion nachpruefung` und die genannten Sätze nochmals an ihn. Dann `python3 -m werk.redaktion pruefen --endgueltig` bis fehlerfrei.

## 4. Veröffentlichen
```bash
TW_RK=<Wert> python3 -m werk.redaktion einreichen
```
Falls ein Statut-Vorschlag vorliegt:
```bash
TW_RK=<Wert> python3 -m werk.redaktion statut-vorschlag /tmp/redaktion/statut_vorschlag.md --version <x.y> --begruendung "<ein Satz>"
```
Er tritt erst mit dem Ja des Herausgebers in der App in Kraft. Letzte Antwort `ok` oder `fehler`.
