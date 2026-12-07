# -*- coding: utf-8 -*-
"""SEC EDGAR (nur lesen): Insider-Geschäfte aus Form 4 für US-Titel.
Die SEC verlangt einen aussagekräftigen User-Agent; er kommt aus der Umgebungsvariable SEC_USER_AGENT (Actions-Variable), nicht aus dem Code."""
import datetime as dt
import os
import re

try:
    from defusedxml import ElementTree as ET
except Exception:   # ohne defusedxml: Standardbibliothek (Form 4 enthält keine Entitäten; DOCTYPE wird unten abgelehnt)
    from xml.etree import ElementTree as ET

AGENT = {'User-Agent': os.environ.get('SEC_USER_AGENT') or 'trendwerk-pipeline github-actions'}
CODES = {'P': 'Kauf', 'S': 'Verkauf', 'A': 'Zuteilung', 'M': 'Ausübung', 'F': 'Steuerabzug', 'G': 'Schenkung'}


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


def holen(netz, titel, heute=None, tage=90, pause=lambda s: None):
    heute = heute or dt.date.today()
    ab = (heute - dt.timedelta(days=tage)).isoformat()
    karte = cik_karte(netz.get_json('https://www.sec.gov/files/company_tickers.json', headers=AGENT))
    if not karte:
        raise RuntimeError('EDGAR: Tickerliste leer')
    out, fehler = {}, 0
    for e in titel:
        cik = karte.get(e['sym'].upper().replace('.', '-'))
        if not cik:
            continue
        try:
            sub = netz.get_json(f'https://data.sec.gov/submissions/CIK{cik}.json', headers=AGENT)
        except Exception:
            fehler += 1
            continue
        pause(0.15)
        geschaefte = []
        for f in form4_liste(sub, ab):
            try:
                xml = netz.get_text(f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{f['acc'].replace('-', '')}/{f['doc']}", headers=AGENT)
            except Exception:
                fehler += 1
                continue
            pause(0.15)
            for g in form4_lesen(xml):
                g['gemeldet'] = f['datum']
                geschaefte.append(g)
        markt = sorted([g for g in geschaefte if g['code'] in ('P', 'S')], key=lambda g: str(g['datum']), reverse=True)
        out[e['sym']] = dict(zusammenfassung(geschaefte), meldungen=len({g['gemeldet'] + g['person'] for g in geschaefte}),
                             geschaefte=markt[:20], seit=ab)
    return out, fehler
