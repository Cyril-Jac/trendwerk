"""Quellen der Recherche (Statut 0.10, Abschnitt 3a) für die Chefredaktion: holt über die Edge Function und legt die Ergebnisse
als Markdown in den Arbeitsordner, damit Rechercheur und Autor sie lesen können, ohne selbst Adressen abzurufen.

    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen lagebild [--aenderungen]   Lagebild: Prognosemärkte, Notenbanken, Termine, Schlagzeilen, Makro-News
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen maerkte "fed january"      Prognosemärkte zu einem Begriff (Polymarket, Kalshi)
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen top                         was gerade Geld anzieht (Umsatz 24 h)
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen schlagzeilen [--tage 2]      was FT, CNBC, MarketWatch, NYT, BBC, Guardian, Economist, Nikkei, NZZ, Handelsblatt bringen
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen news '"memory chip"' --tage 7   dieselben Redaktionen nach Begriff, dazu GDELT
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen edgar '"residual value guarantee"' --formen 8-K,10-Q --tage 365
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen etf STZ [--sektor Banks]
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen aufmerksamkeit Micron_Technology SK_Hynix
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen cot "crude oil"
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen notenbanken [--tage 14]
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen termine [--tage 10]

Jede Abfrage landet in quellen/<art>_<begriff>.md (und .json); quellen.md ist das Verzeichnis. Fehlt eine Quelle, steht ein
Hinweis da und der Lauf geht weiter: Das ist eine Lücke, kein Grund zu warten."""
from __future__ import annotations

import json
import re
from pathlib import Path


# Seiten, die als Faktenquelle gesperrt sind (Statut 0.10, 3.2); gleiche Liste wie supabase/functions/zeitung/quellen.ts
GESPERRT = ("stockanalysis.com", "finviz.com", "tradingkey.com", "ifyouspent.com", "tldrdailynews.com", "cryptobriefing.com",
            "financialmarkets.com", "tikr.com", "panabee.com", "newsbeep.com", "stocktitan.net", "beinsure.com", "api.finexus.net",
            "vistapglobal.com", "thursdaytimes.com", "thecompanychronicle.com", "valueaddvc.com", "atlas-stocks.com", "fxnx.com", "mitrade.com",
            "litefinance.org", "kapitalmarktexperten.de", "aktiencheck.de", "trading-treff.de", "boerse-global.de", "securities.io",
            "theaiinsider.tech", "financecalendar.com", "forexfundamentals.com", "fourweekmba.com", "grafa.com", "briefs.co", "govspending.org",
            "upstox.com", "kotakneo.com", "hdfcsky.com", "admiralmarkets.com", "blockonomi.com", "financefeeds.com", "eurasiabusinessnews.com",
            "marketbeat.com", "gurufocus.com", "247wallst.com", "investorplace.com", "seekingalpha.com", "zacks.com", "benzinga.com", "fool.com",
            "kiplinger.com", "simplywall.st", "msn.com", "yahoo.com", "investing.com", "stocktwits.com", "webull.com", "tradingview.com")


def gesperrt(url: str) -> bool:
    m = re.match(r"^https?://([^/:?#]+)", (url or "").strip().lower())
    if not m:
        return False
    h = m.group(1).removeprefix("www.")
    return any(h == d or h.endswith("." + d) for d in GESPERRT)


def _usd(x) -> str:
    try:
        v = float(x)
    except (TypeError, ValueError):
        return "–"
    for grenze, n in ((1e9, "Mrd."), (1e6, "Mio."), (1e3, "Tsd.")):
        if abs(v) >= grenze:
            return f"{v / grenze:.1f} {n} USD"
    return f"{v:.0f} USD"


def _p(x) -> str:
    return "–" if x is None else f"{float(x) * 100:.1f} %".replace(".0 %", " %")


def _kopf(titel: str, d: dict) -> list[str]:
    m = [f"## {titel}", ""]
    if d.get("regel"):
        m += [f"*{d['regel']}*", ""]
    for h in [d.get("hinweis")] + list(d.get("hinweise") or []):
        if h:
            m += [f"**Hinweis:** {h}", ""]
    return m


def text_maerkte(d: dict) -> str:
    m = _kopf(f"Prognosemärkte zu «{d.get('begriff', '')}»", d)
    zeilen = [("Polymarket", x) for x in d.get("polymarket") or []] + [("Kalshi", x) for x in d.get("kalshi") or []]
    if not zeilen:
        return "\n".join(m + ["Kein Markt mit genug Geld drin. Dann gibt es zu dieser Frage keinen Konsens aus Prognosemärkten.", ""])
    m += ["| Markt | Frage | Ausprägung | Ja | Umsatz | Liquidität / offen | Ende | Adresse |", "|---|---|---|---|---|---|---|---|"]
    for q, x in zeilen:
        umsatz = _usd(x.get("volumen_usd")) if q == "Polymarket" else f"{x.get('volumen_kontrakte', 0):,} Kontrakte".replace(",", "'")
        tiefe = _usd(x.get("liquiditaet_usd")) if q == "Polymarket" else f"{x.get('offene_kontrakte', 0):,} offen".replace(",", "'")
        m.append(f"| {q} | {x.get('frage')} | {x.get('auspraegung') or '–'} | {_p(x.get('ja'))} | {umsatz} | {tiefe} | {x.get('ende') or '–'} | {x.get('url')} |")
    return "\n".join(m + [""])


def text_top(d: dict) -> str:
    m = _kopf("Was gerade Geld anzieht (Prognosemärkte, Umsatz 24 h)", d)
    for e in d.get("ereignisse") or []:
        m.append(f"- **{e.get('ereignis')}** · Umsatz 24 h {_usd(e.get('umsatz_24h_usd'))} · {', '.join(e.get('themen') or [])} · {e.get('url')}")
        for x in e.get("maerkte") or []:
            m.append(f"  - {x.get('auspraegung') or x.get('frage')}: Ja {_p(x.get('ja'))} (Umsatz gesamt {_usd(x.get('volumen_usd'))}, "
                     f"Liquidität {_usd(x.get('liquiditaet_usd'))}, Ende {x.get('ende') or '–'})")
    return "\n".join(m + [""])


def _artikel(a: dict) -> str:
    wo = a.get("quelle") or "–"
    if a.get("herkunft") == "gdelt":
        wo += f" ({a.get('land') or '–'}, {a.get('sprache') or '–'}, GDELT)"
    z = f"- {a.get('datum') or 'ohne Datum'} · {wo}: {a.get('titel')} · {a.get('url')}"
    return z + (f"\n  {a['text'][:220]}" if a.get("text") else "")


def text_news(d: dict) -> str:
    m = _kopf(f"Nachrichten zu «{d.get('begriff', '')}» (letzte {d.get('tage', '–')} Tage)", d)
    l = d.get("artikel") or []
    z = [a for a in l if a.get("herkunft") != "gdelt"]
    g = [a for a in l if a.get("herkunft") == "gdelt"]
    if z:
        m += ["**Grosse Redaktionen**", ""] + [_artikel(a) for a in z] + [""]
    if g:
        m += ["**GDELT (Ergänzung, englisch)**", ""] + [_artikel(a) for a in g] + [""]
    if not l:
        m.append("Keine Artikel.")
    return "\n".join(m + [""])


def text_schlagzeilen(d: dict) -> str:
    m = _kopf(f"Schlagzeilen der grossen Redaktionen seit {d.get('seit', '–')}", d)
    for name, l in (d.get("zeitungen") or {}).items():
        m += [f"**{name}**"] + [f"- {a.get('datum') or 'ohne Datum'}: {a.get('titel')} · {a.get('url')}" for a in l or []] + [""]
    if not d.get("zeitungen"):
        m.append("Keine Schlagzeilen geliefert.")
    return "\n".join(m + [""])


def text_edgar(d: dict) -> str:
    m = _kopf(f"SEC-Volltextsuche «{d.get('begriff', '')}» ({d.get('formen', '')}, {d.get('von', '')} bis {d.get('bis', '')})", d)
    if d.get("treffer_gesamt") is not None:
        m += [f"{int(d.get('treffer_gesamt') or 0)} Treffer insgesamt, die neuesten zehn:", ""]
    for t in d.get("treffer") or []:
        m.append(f"### {t.get('firma')} – {t.get('form')} vom {t.get('datum')} · {t.get('url')}")
        for s in t.get("stellen") or []:
            m += ["", f"> {s}"]
        m.append("")
    return "\n".join(m + [""])


def text_etf(d: dict) -> str:
    m = _kopf(f"Bestand {d.get('symbol', '')} – {d.get('name', '')} (Stand {d.get('stand') or '–'})", d)
    br = d.get("branchen") or d.get("sektoren") or {}
    if br:
        m += ["Branchen: " + ", ".join(f"{k} {v:.1f} %" for k, v in sorted(br.items(), key=lambda kv: -kv[1])[:12]), ""]
    if d.get("posten"):
        m += [f"{d.get('anzahl')} Titel, die grössten:", "", "| Name | Ticker / ISIN | Gewicht | Branche | Land | Währung |", "|---|---|---|---|---|---|"]
        for x in d["posten"]:
            m.append(f"| {x.get('name')} | {x.get('ticker') or x.get('isin') or '–'} | {x.get('gewicht_prozent')} % | "
                     f"{x.get('branche') or x.get('sektor') or '–'} | {x.get('land') or '–'} | {x.get('waehrung') or '–'} |")
    return "\n".join(m + [""])


def text_aufmerksamkeit(d: dict) -> str:
    m = _kopf(f"Aufmerksamkeit (Wikipedia {d.get('sprache', 'en')}, Seitenaufrufe je Tag)", d)
    m += ["| Artikel | letzte 7 Tage | 30 Tage davor | Faktor | Adresse |", "|---|---|---|---|---|"]
    for a in d.get("artikel") or []:
        if a.get("hinweis"):
            m.append(f"| {a.get('artikel')} | – | – | – | {a['hinweis']} |")
        else:
            m.append(f"| {a.get('artikel')} | {a.get('mittel_7_tage')} | {a.get('mittel_30_tage_davor')} | {a.get('faktor') if a.get('faktor') is not None else '–'} | {a.get('url')} |")
    return "\n".join(m + [""])


def text_cot(d: dict) -> str:
    m = _kopf(f"Positionierung der Spekulanten zu «{d.get('begriff', '')}» (CFTC) · {d.get('url', '')}", d)
    m += ["| Markt | Stichtag | Netto | Anteil an offenen Positionen | Änderung 1 Woche | Änderung 4 Wochen |", "|---|---|---|---|---|---|"]
    f = lambda x: "–" if x is None else f"{int(x):+,}".replace(",", "'")
    for x in d.get("maerkte") or []:
        anteil = "–" if x.get("anteil_offene_positionen") is None else f"{x['anteil_offene_positionen']:+.1f} %"
        m.append(f"| {x.get('markt')} | {x.get('stichtag')} | {f(x.get('netto_spekulanten'))} | {anteil} | {f(x.get('aenderung_woche'))} | {f(x.get('aenderung_4_wochen'))} |")
    return "\n".join(m + [""])


def text_notenbanken(d: dict) -> str:
    m = _kopf(f"Mitteilungen der Notenbanken seit {d.get('seit', '–')}", d)
    for bank, l in (d.get("mitteilungen") or {}).items():
        m += [f"**{bank}**"] + [f"- {e.get('datum')}: {e.get('titel')} · {e.get('url')}" for e in l or []] + ([] if l else ["- keine"]) + [""]
    return "\n".join(m + [""])


def text_termine(d: dict) -> str:
    m = _kopf(f"Termine {d.get('von', '')} bis {d.get('bis', '')} (Quartalszahlen: Finnhub, Konjunktur: ForexFactory)", d)
    k = d.get("konjunktur") or []
    if k:
        m += ["**Konjunkturdaten dieser Woche** (mittlere und hohe Wichtigkeit)", ""]
        m += [f"- {x.get('datum')} {x.get('zeit') or ''} · {x.get('land')}: {x.get('ereignis')}"
              f"{' (wichtig)' if x.get('wichtigkeit') == 'hoch' else ''}"
                                            f" (Prognose {x.get('prognose') or '–'}, vorher {x.get('vorher') or '–'})" for x in k] + [""]
    q = d.get("quartalszahlen") or []
    if q:
        m += ["**Quartalszahlen grosser US-Firmen** (geschätzter Quartalsumsatz ab 1 Mrd. USD)", ""]
        m += [f"- {x.get('datum')} {x.get('symbol')} · Umsatz geschätzt {x.get('umsatz_schaetzung_mrd_usd')} Mrd. USD"
              f"{', ' + x['zeit'] if x.get('zeit') else ''}" for x in q] + [""]
    if not (k or q):
        m.append("Keine Termine geliefert.")
    return "\n".join(m + [""])


TEXT = {"maerkte": text_maerkte, "maerkte_top": text_top, "news": text_news, "schlagzeilen": text_schlagzeilen, "edgar": text_edgar, "etf": text_etf,
        "aufmerksamkeit": text_aufmerksamkeit, "cot": text_cot, "notenbanken": text_notenbanken, "termine": text_termine}

# Makro-Lagebild: die Schlagzeilen der grossen Redaktionen und wenige, breite Suchen (Wortgruppen in Anführungszeichen, OR);
# was sie finden, sind Hinweise, zitiert wird der Artikel
MAKRO_NEWS = ['("central bank" OR "interest rate" OR inflation) sourcelang:english',
              '(tariff OR sanctions OR "trade war" OR "export controls") sourcelang:english']


def dateiname(art: str, begriff: str) -> str:
    b = re.sub(r"[^a-z0-9]+", "-", begriff.lower()).strip("-")[:40]
    return f"{art}_{b}" if b else art


def ablegen(ordner: Path, art: str, begriff: str, d: dict) -> tuple[Path, str]:
    """Ergebnis als .json und .md in ordner/quellen/, Verzeichnis quellen.md nachführen. Rückgabe: (Pfad, Markdown)."""
    q = ordner / "quellen"
    q.mkdir(parents=True, exist_ok=True)
    name = dateiname(art, begriff)
    md = TEXT[art](d)
    (q / f"{name}.json").write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    (q / f"{name}.md").write_text(md, encoding="utf-8")
    eintraege = sorted(p.stem for p in q.glob("*.md"))
    (ordner / "quellen.md").write_text("# Quellen dieses Laufs\n\nJede Datei in `quellen/` ist eine Abfrage der Chefredaktion "
                                       "(Statut 0.10, 3a).\n\n" + "\n".join(f"- quellen/{e}.md" for e in eintraege) + "\n", encoding="utf-8")
    return q / f"{name}.md", md


def holen(netz, ordner: Path, art: str, begriff: str = "", **params) -> str:
    try:
        d = netz.get("redaktion", "quellen", art=art, **params)
    except netz.Fehler as e:   # eine Quelle ist nie ein Grund, den Lauf anzuhalten
        d = {"hinweis": f"nicht erreichbar ({e})"}
    d.setdefault("begriff", begriff)
    _, md = ablegen(ordner, art, begriff, d)
    return md


def lagebild(netz, ordner: Path, aenderungen: bool = False) -> str:
    """Montag das volle Lagebild, Mittwoch und Freitag nur, was sich seit der letzten Ausgabe geändert hat (Statut 0.10, 3a.1)."""
    tage_nb, tage_news, tage_termine = (3, 3, 7) if aenderungen else (10, 7, 12)
    teile = ["# Lagebild" + (" – Änderungen seit der letzten Ausgabe" if aenderungen else " – Montag, ganze Lage"), "",
             "Aus Code geholt (Statut 0.10, 3a). Prognosemärkte zeigen den Konsens der Masse, nicht die Wahrheit: Der Autor nennt "
             "seine eigene Wahrscheinlichkeit daneben. Schlagzeilen sind Hinweise; als Fakt zitiert wird der Artikel selbst.", ""]
    teile.append(holen(netz, ordner, "maerkte_top", "top"))
    teile.append(holen(netz, ordner, "notenbanken", "", tage=tage_nb))
    teile.append(holen(netz, ordner, "termine", "", tage=tage_termine))
    teile.append(holen(netz, ordner, "schlagzeilen", "", tage=2 if aenderungen else 3))
    for q in MAKRO_NEWS:
        teile.append(holen(netz, ordner, "news", q, q=q, tage=tage_news))
    text = "\n".join(teile)
    (ordner / "lagebild.md").write_text(text, encoding="utf-8")
    return text


def befehl(netz, ordner: Path, a) -> int:
    art = a.art
    if art == "lagebild":
        t = lagebild(netz, ordner, a.aenderungen)
        print(f"lagebild.md geschrieben ({len(t)} Zeichen)")
        return 0
    begriff = " ".join(a.begriff or []).strip()
    if art == "top":
        md = holen(netz, ordner, "maerkte_top", "top")
    elif art in ("maerkte", "news", "cot"):
        md = holen(netz, ordner, art, begriff, q=begriff, **({"tage": a.tage} if a.tage else {}))
    elif art == "edgar":
        md = holen(netz, ordner, "edgar", begriff, q=begriff, formen=a.formen or "", **({"tage": a.tage} if a.tage else {}))
    elif art == "etf":
        md = holen(netz, ordner, "etf", begriff + (f" {a.sektor}" if a.sektor else ""), symbol=begriff, sektor=a.sektor or "")
    elif art == "aufmerksamkeit":
        md = holen(netz, ordner, "aufmerksamkeit", begriff, artikel="|".join(a.begriff or []), sprache=a.sprache or "en")
    elif art in ("notenbanken", "termine", "schlagzeilen"):
        md = holen(netz, ordner, art, "", **({"tage": a.tage} if a.tage else {}))
    else:
        print("art: lagebild, top, maerkte, schlagzeilen, news, edgar, etf, aufmerksamkeit, cot, notenbanken, termine")
        return 2
    print(md)
    return 0
