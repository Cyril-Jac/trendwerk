"""Wie gut ist ein Beleg? Trennt anerkannte Medien und Fachdienste (Statut 3.2, Stufe C) von Seiten, deren Herkunft niemand kennt.

Eine unbekannte Seite ist nicht gesperrt: Sie kann recht haben, oft schreibt sie nur ab. Tragende Aussagen (die zwei tief geprüften
Titel, die Begründung zum besten Kandidaten, neue Calls) sollen aber nicht auf ihr allein stehen. Darum: einmal nachsuchen, eine
bessere oder zweite Quelle nennen, sonst offen als schwach belegt führen. Das hält keinen Lauf auf und verbietet kein Urteil."""
from __future__ import annotations

import re

# Agenturen, Wirtschaftspresse, etablierte Medien und Fachdienste mit eigener Erhebung; Nachdrucke von Agenturen am Schluss
ANERKANNT = {
    "reuters.com", "apnews.com", "bloomberg.com", "afp.com", "dpa.com", "awp.ch", "ft.com", "wsj.com", "barrons.com", "marketwatch.com", "cnbc.com",
    "economist.com", "nytimes.com", "washingtonpost.com", "theinformation.com", "fortune.com", "forbes.com", "businessinsider.com", "axios.com",
    "politico.com", "politico.eu", "semafor.com", "abcnews.com", "abcnews.go.com", "cbsnews.com", "nbcnews.com", "cnn.com", "npr.org", "bbc.com",
    "bbc.co.uk", "theguardian.com", "telegraph.co.uk", "thetimes.com", "independent.co.uk", "irishtimes.com", "euronews.com", "france24.com",
    "lemonde.fr", "lesechos.fr", "ilsole24ore.com", "elpais.com", "nzz.ch", "fuw.ch", "cash.ch", "finanzen.ch", "handelszeitung.ch", "srf.ch",
    "swissinfo.ch", "letemps.ch", "tagesanzeiger.ch", "handelsblatt.com", "faz.net", "sueddeutsche.de", "spiegel.de", "boersen-zeitung.de",
    "tagesschau.de", "wiwo.de", "manager-magazin.de", "nikkei.com", "japantimes.co.jp", "scmp.com", "straitstimes.com", "channelnewsasia.com",
    "koreaherald.com", "koreajoongangdaily.joins.com", "sbs.co.kr", "yna.co.kr", "aljazeera.com", "thenationalnews.com", "theglobeandmail.com", "cbc.ca",
    "morningstar.com", "spglobal.com", "moodys.com", "fitchratings.com", "ing.com", "allianz.com", "trendforce.com", "idc.com", "gartner.com",
    "canalys.com", "counterpointresearch.com", "semi.org", "semianalysis.com", "digitimes.com", "eetimes.com", "theregister.com", "arstechnica.com",
    "techcrunch.com", "theverge.com", "wired.com", "tomshardware.com", "datacenterdynamics.com", "datacenterfrontier.com", "thenextweb.com",
    "kitco.com", "oilprice.com", "argusmedia.com", "rigzone.com", "lloydslist.com", "tradewindsnews.com", "gcaptain.com", "freightwaves.com",
    "fiercepharma.com", "fiercebiotech.com", "biopharmadive.com", "endpts.com", "statnews.com", "utilitydive.com", "bankingdive.com",
    "americanbanker.com", "defensenews.com", "iea.org", "opec.org",
    # Nachdrucke von Reuters und AP im Wortlaut
    "thestar.com.my", "cp24.com", "wtaq.com", "y94.com", "ny1.com", "freemalaysiatoday.com",
}


def rechner(url) -> str:
    m = re.match(r"^https?://([^/:?#]+)", str(url or "").strip().lower())
    return m.group(1).removeprefix("www.") if m else ""


def anerkannt(url) -> bool:
    h = rechner(url)
    return any(h == d or h.endswith("." + d) for d in ANERKANNT)


def schwach(f: dict) -> bool:
    """Stufe C von einer unbekannten Seite, ohne zweite Quelle auf einer anderen, anerkannten oder amtlichen Seite."""
    if (f or {}).get("stufe") != "C" or anerkannt(f.get("quelle_url")):
        return False
    z = f.get("zweitquelle_url")
    return not (z and rechner(z) != rechner(f.get("quelle_url")) and (anerkannt(z) or f.get("zweitquelle_stufe") in ("A", "B")))


def prognosemarkt(url) -> bool:
    return rechner(url) in ("polymarket.com", "kalshi.com")
