# -*- coding: utf-8 -*-
"""Yahoo Finance (nur lesen): Tagesschlusskurse und Kennzahlen. Rückfall für Kurse: Stooq (US-Titel und Währungen)."""
import csv
import datetime as dt
import io
import re
from urllib.parse import quote


def tag(epoch):
    return dt.datetime.fromtimestamp(int(epoch), dt.timezone.utc).date().isoformat()


def chart_lesen(j):
    """Antwort von /v8/finance/chart → {'cur','name','t','c'} oder None."""
    try:
        res = j['chart']['result'][0]
        q = list(res['indicators']['quote'][0]['close'])
        meta = res.get('meta') or {}
        if q and q[-1] is None and meta.get('regularMarketPrice'):
            q[-1] = meta['regularMarketPrice']
        paare = {}
        for t, c in zip(res['timestamp'], q):
            if isinstance(c, (int, float)) and c > 0:
                paare[tag(t)] = round(float(c), 6)   # ein Wert pro Tag, der letzte gilt
        if not paare:
            return None
        tage = sorted(paare)
        return {'cur': meta.get('currency'), 'name': meta.get('shortName') or meta.get('longName'),
                't': tage, 'c': [paare[x] for x in tage]}
    except Exception:
        return None


def chart(netz, sym, jahre=2):
    for host in ('query1', 'query2'):
        try:
            j = netz.get_json(f'https://{host}.finance.yahoo.com/v8/finance/chart/{quote(sym, safe="")}',
                              params={'range': f'{int(jahre)}y', 'interval': '1d'})
        except Exception:
            continue
        if j is None:
            return None
        r = chart_lesen(j)
        if r:
            return r
    return None


def stooq_symbol(sym):
    if re.match(r'^[A-Z]{1,5}$', sym):
        return sym.lower() + '.us'
    m = re.match(r'^([A-Z]{6})=X$', sym)
    return m.group(1).lower() if m else None


def stooq_lesen(text):
    """CSV von Stooq (Date,Open,High,Low,Close,Volume) → {'cur','name','t','c'} oder None."""
    t, c = [], []
    try:
        for z in csv.DictReader(io.StringIO(text or '')):
            d, k = z.get('Date'), z.get('Close')
            if d and re.match(r'^\d{4}-\d{2}-\d{2}$', d) and k not in (None, '', 'N/D'):
                t.append(d)
                c.append(round(float(k), 6))
    except Exception:
        return None
    return {'cur': None, 'name': None, 't': t, 'c': c} if c else None


def stooq(netz, sym, jahre=2):
    s = stooq_symbol(sym)
    if not s:
        return None
    ab = (dt.date.today() - dt.timedelta(days=366 * int(jahre))).strftime('%Y%m%d')
    try:
        text = netz.get_text('https://stooq.com/q/d/l/', params={'s': s, 'i': 'd', 'd1': ab, 'd2': dt.date.today().strftime('%Y%m%d')})
    except Exception:
        return None
    return stooq_lesen(text)


def reihe(netz, sym, jahre=2):
    """Kursreihe mit Quelle: zuerst Yahoo, dann Stooq."""
    r = chart(netz, sym, jahre)
    if r:
        r['quelle'] = 'yahoo'
        return r
    r = stooq(netz, sym, jahre)
    if r:
        r['quelle'] = 'stooq'
    return r


# ---------------------------------------------------------------- Kennzahlen (quoteSummary, braucht Cookie und Crumb)
MODULE = 'calendarEvents,earningsTrend,earningsHistory,netSharePurchaseActivity,defaultKeyStatistics,financialData,price,summaryDetail,assetProfile'


def _raw(d, *pfad):
    for p in pfad:
        if not isinstance(d, dict):
            return None
        d = d.get(p)
    if isinstance(d, dict):
        return d.get('raw')
    return d


def kennzahlen_lesen(j):
    """Antwort von /v10/finance/quoteSummary → flache Kennzahlen oder None. Alle Felder können None sein."""
    try:
        res = j['quoteSummary']['result'][0]
    except Exception:
        return None
    ce = (res.get('calendarEvents') or {}).get('earnings') or {}
    tage = [x.get('fmt') for x in (ce.get('earningsDate') or []) if isinstance(x, dict) and x.get('fmt')]
    trend = {t.get('period'): t for t in ((res.get('earningsTrend') or {}).get('trend') or []) if isinstance(t, dict)}

    def rev(periode):
        t = trend.get(periode) or {}
        jetzt, d30, d90 = _raw(t, 'epsTrend', 'current'), _raw(t, 'epsTrend', '30daysAgo'), _raw(t, 'epsTrend', '90daysAgo')
        f = lambda alt: round(jetzt / alt - 1, 4) if jetzt is not None and alt and alt > 0 and jetzt > 0 else None
        return {'r30': f(d30), 'r90': f(d90), 'rauf30': _raw(t, 'epsRevisions', 'upLast30days'),
                'runter30': _raw(t, 'epsRevisions', 'downLast30days'),
                'analysten': _raw(t, 'earningsEstimate', 'numberOfAnalysts'), 'wachstum': _raw(t, 'earningsEstimate', 'growth')}

    hist = [h for h in ((res.get('earningsHistory') or {}).get('history') or []) if _raw(h, 'surprisePercent') is not None]
    hist.sort(key=lambda h: _raw(h, 'quarter') or 0)
    ins = res.get('netSharePurchaseActivity') or {}
    fd, ks = res.get('financialData') or {}, res.get('defaultKeyStatistics') or {}
    sd, pr, ap = res.get('summaryDetail') or {}, res.get('price') or {}, res.get('assetProfile') or {}
    return {
        'name': pr.get('shortName') or pr.get('longName'), 'waehrung': pr.get('currency'),
        'sektor': ap.get('sector'), 'branche': ap.get('industry'), 'land': ap.get('country'),
        'zahlen_naechste': tage[0] if tage else None, 'zahlen_geschaetzt': bool(ce.get('isEarningsDateEstimate')),
        'rev_lfd': rev('0y'), 'rev_naechstes': rev('+1y'),
        'ueberraschung': [round(_raw(h, 'surprisePercent'), 4) for h in hist[-4:]],
        'letztes_quartal': (hist[-1].get('quarter') or {}).get('fmt') if hist else None,
        'insider_kaeufe': _raw(ins, 'buyInfoCount'), 'insider_verkaeufe': _raw(ins, 'sellInfoCount'),
        'insider_netto_pct': _raw(ins, 'netPercentInsiderShares'),
        'umsatz_wachstum': _raw(fd, 'revenueGrowth'), 'gewinn_wachstum': _raw(fd, 'earningsGrowth'),
        'marge_operativ': _raw(fd, 'operatingMargins'), 'marge_brutto': _raw(fd, 'grossMargins'),
        'eigenkapitalrendite': _raw(fd, 'returnOnEquity'), 'freier_cashflow': _raw(fd, 'freeCashflow'),
        'schulden_zu_eigenkapital': _raw(fd, 'debtToEquity'), 'kursziel': _raw(fd, 'targetMeanPrice'),
        'empfehlung': _raw(fd, 'recommendationMean'), 'analysten': _raw(fd, 'numberOfAnalystOpinions'),
        'kgv': _raw(sd, 'trailingPE'), 'kgv_erwartet': _raw(ks, 'forwardPE') or _raw(sd, 'forwardPE'),
        'peg': _raw(ks, 'pegRatio'), 'kbv': _raw(ks, 'priceToBook'), 'ev_ebitda': _raw(ks, 'enterpriseToEbitda'),
        'beta': _raw(ks, 'beta') or _raw(sd, 'beta'), 'dividendenrendite': _raw(sd, 'dividendYield'),
        'marktwert': _raw(pr, 'marketCap'), 'leerverkauf_pct': _raw(ks, 'shortPercentOfFloat'),
    }


class Kennzahlen:
    """Hält Cookie und Crumb für quoteSummary. Klappt der Crumb nicht, liefert holen() None (die Quelle gilt dann als gestört)."""

    def __init__(self, netz):
        self.netz, self.crumb = netz, None

    def _crumb(self, neu=False):
        if self.crumb and not neu:
            return self.crumb
        try:
            self.netz.get_text('https://fc.yahoo.com/')
        except Exception:
            pass   # die Seite antwortet mit 404, setzt aber das Cookie
        try:
            c = (self.netz.get_text('https://query2.finance.yahoo.com/v1/test/getcrumb') or '').strip()
        except Exception:
            c = ''
        self.crumb = c if c and len(c) < 40 and '<' not in c and '{' not in c else None
        return self.crumb

    def holen(self, sym):
        for versuch in range(2):
            crumb = self._crumb(neu=versuch > 0)
            if not crumb:
                continue
            try:
                j = self.netz.get_json(f'https://query2.finance.yahoo.com/v10/finance/quoteSummary/{quote(sym, safe="")}',
                                       params={'modules': MODULE, 'crumb': crumb})
            except Exception:
                continue
            if j is None:
                return None
            k = kennzahlen_lesen(j)
            if k:
                return k
        return None
