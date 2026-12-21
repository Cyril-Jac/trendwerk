"""Datenfakten aus öffentlichen Quellen (nur lesen): FRED (Makroreihen), SEC EDGAR (Insider-Geschäfte, Form 4)
und Polymarket (Prognosemärkte, keine Wetten). Reine Lesefunktionen, aus Trendwerk 2 übernommen und getestet;
das Holen übernimmt werk.lauf (GitHub Actions), weil die KI-Sitzungen diese Seiten nicht direkt erreichen."""
from __future__ import annotations

import csv
import io
import json
import os
import re

try:
    from defusedxml import ElementTree as ET
except Exception:   # Form 4 enthält keine Entitäten; DOCTYPE wird abgelehnt
    from xml.etree import ElementTree as ET

# EDGAR weist Abrufe ohne erklärten Absender mit E-Mail ab («Undeclared Automated Tool»). Die Adresse kommt aus der
# Umgebung (SEC_USER_AGENT) oder aus der App (Betrieb, «sec_kontakt»), nie aus dem Code.
def sec_kopf(kontakt: str | None = None) -> dict | None:
    ua = (os.environ.get("SEC_USER_AGENT") or "").strip() or (f"Trendwerk-Zeitung {kontakt.strip()}" if kontakt and kontakt.strip() else "")
    return {"User-Agent": ua} if "@" in ua else None
CODES = {"P": "Kauf", "S": "Verkauf", "A": "Zuteilung", "M": "Ausübung", "F": "Steuerabzug", "G": "Schenkung"}
GAMMA = "https://gamma-api.polymarket.com"
KALSHI = "https://api.elections.kalshi.com/trade-api/v2"

# Makroreihen für die Lage der Redaktion (fredgraph.csv, ohne Schlüssel)
FRED_REIHEN = {
    "DGS10": "Rendite 10-jährige US-Staatsanleihen (%)",
    "DGS2": "Rendite 2-jährige US-Staatsanleihen (%)",
    "T10Y2Y": "Zinskurve 10 Jahre minus 2 Jahre (Prozentpunkte)",
    "DFF": "Effektiver Fed-Funds-Satz (%)",
    "BAMLH0A0HYM2": "Risikoaufschlag US-Hochzinsanleihen (Prozentpunkte)",
    "DTWEXBGS": "Handelsgewichteter Dollar (Index)",
    "VIXCLS": "VIX Schlusskurs",
    "UNRATE": "US-Arbeitslosenquote (%)",
    "CPIAUCSL": "US-Konsumentenpreise (Index)",
}
# Suchwörter für Prognosemärkte mit Bezug zu den Märkten: Makro, dazu künftige Ereignisse, aus denen die Redaktion
# Kandidaten ableitet (Zulassungen, Exportregeln, Übernahmen, Konflikte, Rohstoffe, Wahlen)
POLY_SUCHE = ["Fed rate", "recession", "tariff", "inflation", "ECB", "SNB", "oil price", "S&P 500",
              "FDA approval", "export controls", "acquisition", "ceasefire", "OPEC", "election", "AI model", "Taiwan"]


def csv_lesen(text):
    """fredgraph.csv → [(datum, wert)], fehlende Werte («.») übersprungen."""
    out = []
    try:
        zeilen = list(csv.reader(io.StringIO(text or '')))
    except Exception:
        return out
    for z in zeilen[1:]:
        if len(z) >= 2 and re.match(r'^\d{4}-\d{2}-\d{2}$', z[0]):
            try:
                out.append((z[0], float(z[1])))
            except ValueError:
                continue
    return out


def cik_karte(j):
    """company_tickers.json → {TICKER: cik (10-stellig)}."""
    out = {}
    for v in (j or {}).values() if isinstance(j, dict) else []:
        if isinstance(v, dict) and v.get('ticker') and v.get('cik_str') is not None:
            out[str(v['ticker']).upper()] = str(int(v['cik_str'])).zfill(10)
    return out


def form4_liste(sub, ab, grenze=25):
    """submissions/CIK….json → Liste der Form-4-Meldungen seit `ab` (neueste zuerst)."""
    r = ((sub or {}).get('filings') or {}).get('recent') or {}
    out = []
    for form, datum, acc, doc in zip(r.get('form') or [], r.get('filingDate') or [], r.get('accessionNumber') or [], r.get('primaryDocument') or []):
        if form in ('4', '4/A') and str(datum) >= ab and re.match(r'^[0-9-]{10,25}$', str(acc)) and re.match(r'^[\w./-]{1,120}$', str(doc)) and '..' not in str(doc):
            out.append({'datum': datum, 'acc': acc, 'doc': str(doc).split('/')[-1]})
    return out[:grenze]


def _text(el, pfad):
    x = el.find(pfad)
    return (x.text or '').strip() if x is not None and x.text else None


def _zahl(el, pfad):
    try:
        return float(_text(el, pfad))
    except Exception:
        return None


def form4_lesen(xml):
    """Form-4-XML → Liste von Geschäften (nur nicht-derivative): datum, code, art, stueck, preis, wert_usd, person, rolle."""
    if not xml or '<!DOCTYPE' in xml[:2000].upper():
        return []
    try:
        w = ET.fromstring(xml.encode('utf-8'))
    except Exception:
        return []
    person = _text(w, 'reportingOwner/reportingOwnerId/rptOwnerName')
    rel = w.find('reportingOwner/reportingOwnerRelationship')
    rolle = None
    if rel is not None:
        rolle = _text(rel, 'officerTitle') or ('Verwaltungsrat' if _text(rel, 'isDirector') in ('1', 'true') else
                                               'Grossaktionär' if _text(rel, 'isTenPercentOwner') in ('1', 'true') else None)
    out = []
    for t in w.findall('nonDerivativeTable/nonDerivativeTransaction'):
        code = _text(t, 'transactionCoding/transactionCode')
        stueck = _zahl(t, 'transactionAmounts/transactionShares/value')
        preis = _zahl(t, 'transactionAmounts/transactionPricePerShare/value')
        if not code or stueck is None:
            continue
        out.append({'datum': _text(t, 'transactionDate/value'), 'code': code, 'art': CODES.get(code, code), 'stueck': stueck, 'preis': preis,
                    'wert_usd': round(stueck * preis) if preis else None, 'person': (person or '')[:80], 'rolle': (rolle or '')[:60] or None,
                    'bestand_danach': _zahl(t, 'postTransactionAmounts/sharesOwnedFollowingTransaction/value')})
    return out


def zusammenfassung(geschaefte):
    """Käufe und Verkäufe am offenen Markt (Codes P und S) zusammenzählen."""
    k = [g for g in geschaefte if g['code'] == 'P']
    v = [g for g in geschaefte if g['code'] == 'S']
    s = lambda l: sum(g['wert_usd'] or 0 for g in l)
    return {'kaeufe': len(k), 'verkaeufe': len(v), 'kaeufer': len({g['person'] for g in k}), 'verkaeufer': len({g['person'] for g in v}),
            'kauf_usd': s(k), 'verkauf_usd': s(v), 'netto_usd': s(k) - s(v)}


def zahl(x):
    try:
        return float(x)
    except Exception:
        return 0.0


def ja_preis(m):
    try:
        preise = m.get('outcomePrices') or '[]'
        namen = m.get('outcomes') or '["Yes","No"]'
        preise = json.loads(preise) if isinstance(preise, str) else preise
        namen = [str(n).lower() for n in (json.loads(namen) if isinstance(namen, str) else namen)]
        p = float(preise[namen.index('yes') if 'yes' in namen else 0])
        return round(p, 4) if 0 <= p <= 1 else None
    except Exception:
        return None


def markt_zeile(m, thema, ereignis=None, verknuepft=False, suche=None):
    p = ja_preis(m)
    if p is None or not m.get('slug'):
        return None
    return {'thema': str(thema or '')[:60], 'suche': suche, 'ereignis': str(ereignis or m.get('groupItemTitle') or m.get('question') or '')[:200],
            'frage': str(m.get('question') or '')[:300], 'slug': str(m['slug'])[:160], 'ende': str(m.get('endDate') or '')[:10], 'ja': p,
            'volumen_usd': round(zahl(m.get('volumeNum') or m.get('volume'))), 'liquiditaet_usd': round(zahl(m.get('liquidityNum') or m.get('liquidity'))),
            'geschlossen': bool(m.get('closed')), 'verknuepft': bool(verknuepft)}


def suche_lesen(d, thema, suche, min_liq=0, pro_suche=3):
    """Antwort von /public-search → die liquidesten offenen Märkte."""
    kand = []
    for e in (d or {}).get('events') or []:
        if not isinstance(e, dict) or e.get('closed'):
            continue
        for m in e.get('markets') or []:
            if not isinstance(m, dict) or m.get('closed') or m.get('active') is False:
                continue
            if zahl(m.get('liquidityNum') or m.get('liquidity')) < min_liq:
                continue
            if not m.get('endDate') and e.get('endDate'):
                m = dict(m, endDate=e.get('endDate'))
            z = markt_zeile(m, thema, e.get('title'), suche=suche)
            if z:
                kand.append(z)
    kand.sort(key=lambda k: -k['volumen_usd'])
    return kand[:pro_suche]


def _passend(maerkte, name, frage, markt):
    """Der Markt zur genannten Ausprägung (z. B. «Marine Le Pen») und, wenn das nicht reicht, zur genannten Frage (Kalshi führt
    dieselbe Ausprägung für mehrere Termine). Bleibt es mehrdeutig: None. Lieber kein Wert als der Wert einer anderen Frage."""
    a, f = (str(markt.get(k) or '').strip().lower() for k in ('auspraegung', 'frage'))
    if a:
        maerkte = [m for m in maerkte if name(m).strip().lower() == a] or [m for m in maerkte if a in name(m).lower()]
    if len(maerkte) > 1 and f:
        maerkte = [m for m in maerkte if frage(m).strip().lower() == f]
    return maerkte[0] if len(maerkte) == 1 else None


def kalshi_zeile(m, serie):
    try:
        p = float(m['last_price_dollars']) if m.get('last_price_dollars') is not None else float(m['last_price']) / 100
    except Exception:
        return None
    if not 0 <= p <= 1 or not m.get('ticker'):
        return None
    return {'frage': str(m.get('title') or '')[:300], 'slug': str(m['ticker'])[:160], 'ende': str(m.get('close_time') or '')[:10], 'ja': round(p, 4),
            'geschlossen': bool(m.get('entschieden')), 'volumen_kontrakte': round(zahl(m.get('volume_fp') or m.get('volume'))), 'url': f"https://kalshi.com/markets/{serie.lower()}"}


def treiber_markt(hole, markt):
    """Prognosemarkt eines Treibers → (quelle, Zeile) oder None. markt: {url, auspraegung, frage} (Polymarket-Ereignis oder
    Kalshi-Serie, so wie «quellen maerkte» sie nennt) oder das alte {slug}. hole(url, params) liefert das JSON."""
    markt = markt if isinstance(markt, dict) else {}
    slug, url = str(markt.get('slug') or '').strip(), str(markt.get('url') or '').strip()
    pm = re.match(r'^https?://(?:www\.)?polymarket\.com/(event|market)/([\w-]+)', url)
    ka = re.match(r'^https?://(?:www\.)?kalshi\.com/markets/([\w-]+)', url)
    if slug or (pm and pm.group(1) == 'market'):
        p = {'slug': slug or pm.group(2)}
        j = hole(f'{GAMMA}/markets', p) or hole(f'{GAMMA}/markets', {**p, 'closed': 'true'})   # Entschiedene liefert Gamma nur auf Nachfrage
        z = markt_zeile(j[0], None) if isinstance(j, list) and j else None
        return ('polymarket', {**z, 'url': f"https://polymarket.com/market/{z['slug']}"}) if z else None
    if pm:
        j = hole(f'{GAMMA}/events', {'slug': pm.group(2)}) or hole(f'{GAMMA}/events', {'slug': pm.group(2), 'closed': 'true'})
        e = j[0] if isinstance(j, list) and j else {}
        offen = [m for m in e.get('markets') or [] if ja_preis(m) is not None]
        m = _passend(offen, lambda x: str(x.get('groupItemTitle') or x.get('question') or ''),
                     lambda x: str(x.get('question') or ''), markt)
        z = markt_zeile({**m, 'endDate': m.get('endDate') or e.get('endDate')}, None, e.get('title')) if m else None
        return ('polymarket', {**z, 'url': f'https://polymarket.com/event/{pm.group(2)}'}) if z else None
    if ka:
        serie = ka.group(1).upper()
        j = hole(f'{KALSHI}/markets', {'series_ticker': serie, 'status': 'open', 'limit': 200})
        name, frage = lambda x: str(x.get('yes_sub_title') or ''), lambda x: str(x.get('title') or '')
        m = _passend((j or {}).get('markets') or [], name, frage, markt)
        if not m:   # vielleicht schon entschieden
            j = hole(f'{KALSHI}/markets', {'series_ticker': serie, 'status': 'settled', 'limit': 200})
            m = _passend((j or {}).get('markets') or [], name, frage, markt)
            m = {**m, 'entschieden': True} if m else None
        z = kalshi_zeile(m, serie) if m else None
        return ('kalshi', z) if z else None
    return None
