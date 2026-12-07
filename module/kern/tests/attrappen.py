# -*- coding: utf-8 -*-
"""Attrappen für die Tests: erfundene Daten, kein Netz, kein Schlüssel. Alle Titel und Zahlen sind ausgedacht."""
import datetime as dt
import json

JETZT = dt.datetime(2026, 3, 11, 18, 0, tzinfo=dt.timezone.utc)   # ein Mittwoch


class AttrappenNetz:
    """Antwortet aus einer Tabelle {Teil der Adresse: Antwort}. Antwort: Text, dict/list (JSON), None (404) oder Exception."""

    def __init__(self, antworten):
        self.antworten, self.aufrufe = antworten, []

    def _finde(self, url, params):
        voll = url + ('?' + '&'.join(f'{k}={v}' for k, v in (params or {}).items()) if params else '')
        self.aufrufe.append(voll)
        for teil, antwort in self.antworten.items():
            if teil in voll:
                if isinstance(antwort, Exception):
                    raise antwort
                return antwort
        raise RuntimeError('Attrappe kennt die Adresse nicht: ' + voll[:120])

    def get_text(self, url, params=None, headers=None):
        a = self._finde(url, params)
        return a if a is None or isinstance(a, str) else json.dumps(a)

    def get_json(self, url, params=None, headers=None):
        a = self._finde(url, params)
        return json.loads(a) if isinstance(a, str) else a


class AttrappenGedaechtnis:
    """Gedächtnis im Speicher. Schreibt nie ins Netz."""

    def __init__(self, dateien=None, kriterien=None, doks=None):
        self.dateien, self._kriterien, self.doks = dict(dateien or {}), list(kriterien or []), dict(doks or {})
        self.geschrieben, self.bereit = {}, True

    def datei(self, name, standard=None):
        return self.dateien.get(name, standard)

    def kriterien(self):
        return self._kriterien

    def dok(self, sammlung, dok_id):
        return self.doks.get((sammlung, dok_id))

    def schreibe_dateien(self, dateien, lauf):
        from module.kern.gedaechtnis import datei_zeile
        for n, i in dateien.items():
            datei_zeile(n, i, lauf)   # prüft Namen und Grösse wie das echte Gedächtnis
        self.geschrieben.update(dateien)
        self.dateien.update(dateien)
        return list(dateien)


def tage(n, ende=dt.date(2026, 3, 11)):
    """n Handelstage (Mo–Fr) bis und mit `ende`."""
    out, d = [], ende
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d)
        d -= dt.timedelta(days=1)
    return list(reversed(out))


def yahoo_chart(kurse, cur='USD', name='Erfunden AG', ende=dt.date(2026, 3, 11)):
    t = [int(dt.datetime(d.year, d.month, d.day, 21, 0, tzinfo=dt.timezone.utc).timestamp()) for d in tage(len(kurse), ende)]
    return {'chart': {'result': [{'meta': {'currency': cur, 'shortName': name, 'regularMarketPrice': kurse[-1]},
                                  'timestamp': t, 'indicators': {'quote': [{'close': list(kurse)}]}}]}}


def reihe(start, schritte):
    """Kursreihe: Start und Liste von Tagesrenditen."""
    c = [start]
    for r in schritte:
        c.append(round(c[-1] * (1 + r), 4))
    return c


DATA = {   # Form wie data.json, Inhalt erfunden
    'stand': '2026-03-10T19:20:00',
    'depot': {'positionen': [{'sym': 'AAA', 'name': 'Alpha Erfunden', 'cur': 'USD'}, {'sym': 'BBB.DE', 'name': 'Beta Erfunden AG', 'cur': 'EUR'}]},
    'themen': [{'name': 'Thema X', 'titel': [{'sym': 'CCC', 'name': 'Gamma Erfunden', 'cur': 'USD'}, {'sym': 'AAA', 'name': 'Alpha Erfunden'}]}],
    'kurse': {'DDD.SW': {'kurs': 10}},
}
KRITERIEN = [
    {'sym': 'AAA', 'name': 'Alpha Erfunden', 'im_depot': True, 'waehrung': 'USD', 'bruch': [{'id': 'pm', 'slug': 'wird-alpha-erfunden-2026'}]},
    {'sym': 'EEE', 'name': 'Epsilon Erfunden', 'im_depot': False, 'waehrung': 'USD', 'bruch': []},
    {'sym': 'böse sym; rm -rf', 'name': 'ungültig', 'im_depot': False, 'bruch': []},
]

FORM4 = """<?xml version="1.0"?>
<ownershipDocument>
  <issuer><issuerTradingSymbol>AAA</issuerTradingSymbol></issuer>
  <reportingOwner>
    <reportingOwnerId><rptOwnerName>Muster Petra</rptOwnerName></reportingOwnerId>
    <reportingOwnerRelationship><isDirector>0</isDirector><isOfficer>1</isOfficer><officerTitle>Chief Financial Officer</officerTitle></reportingOwnerRelationship>
  </reportingOwner>
  <nonDerivativeTable>
    <nonDerivativeTransaction>
      <transactionDate><value>2026-03-02</value></transactionDate>
      <transactionCoding><transactionCode>P</transactionCode></transactionCoding>
      <transactionAmounts><transactionShares><value>1000</value></transactionShares><transactionPricePerShare><value>50.5</value></transactionPricePerShare>
        <transactionAcquiredDisposedCode><value>A</value></transactionAcquiredDisposedCode></transactionAmounts>
      <postTransactionAmounts><sharesOwnedFollowingTransaction><value>12000</value></sharesOwnedFollowingTransaction></postTransactionAmounts>
    </nonDerivativeTransaction>
    <nonDerivativeTransaction>
      <transactionDate><value>2026-03-03</value></transactionDate>
      <transactionCoding><transactionCode>S</transactionCode></transactionCoding>
      <transactionAmounts><transactionShares><value>200</value></transactionShares><transactionPricePerShare><value>52</value></transactionPricePerShare></transactionAmounts>
    </nonDerivativeTransaction>
    <nonDerivativeTransaction>
      <transactionDate><value>2026-03-03</value></transactionDate>
      <transactionCoding><transactionCode>F</transactionCode></transactionCoding>
      <transactionAmounts><transactionShares><value>50</value></transactionShares><transactionPricePerShare><value>52</value></transactionPricePerShare></transactionAmounts>
    </nonDerivativeTransaction>
  </nonDerivativeTable>
</ownershipDocument>"""

RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Erfundener Feed</title>
<item><title>Alpha Erfunden hebt die Prognose &amp; kauft zu</title><link>https://beispiel.invalid/a1</link><pubDate>Tue, 10 Mar 2026 08:30:00 GMT</pubDate><source url="https://beispiel.invalid">Erfundene Zeitung</source></item>
<item><title>Alpha Erfunden hebt die Prognose &amp; kauft zu</title><link>https://beispiel.invalid/a1-kopie</link><pubDate>Tue, 10 Mar 2026 09:00:00 GMT</pubDate></item>
<item><title><![CDATA[<b>Alt</b>: Meldung von früher]]></title><link>https://beispiel.invalid/alt</link><pubDate>Mon, 02 Feb 2026 08:30:00 GMT</pubDate></item>
<item><title>Ohne gültigen Link</title><link>javascript:alert(1)</link><pubDate>Tue, 10 Mar 2026 08:30:00 GMT</pubDate></item>
<item><title>Ohne Datum</title><link>https://beispiel.invalid/x</link></item>
</channel></rss>"""

ATOM = """<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>Erfundene Notenbank</title>
<entry><title>Zinsentscheid: unverändert</title><link href="https://beispiel.invalid/zins"/><updated>2026-03-11T13:00:00Z</updated></entry>
</feed>"""

PM_MARKT = {'question': 'Wird Alpha Erfunden 2026 etwas tun?', 'slug': 'wird-alpha-erfunden-2026', 'endDate': '2026-12-31T00:00:00Z',
            'outcomes': '["Yes", "No"]', 'outcomePrices': '["0.62", "0.38"]', 'volumeNum': 120000, 'liquidityNum': 9000, 'closed': False}
PM_SUCHE = {'events': [{'title': 'Erfundener Zinsentscheid', 'closed': False, 'endDate': '2026-03-18T00:00:00Z', 'markets': [
    {'question': 'Senkt die erfundene Notenbank?', 'slug': 'senkt-erfundene-notenbank', 'outcomes': '["Yes","No"]', 'outcomePrices': '["0.30","0.70"]',
     'volumeNum': 500000, 'liquidityNum': 40000, 'closed': False, 'active': True},
    {'question': 'Zu wenig Liquidität?', 'slug': 'zu-wenig', 'outcomes': '["Yes","No"]', 'outcomePrices': '["0.5","0.5"]', 'volumeNum': 9, 'liquidityNum': 10},
    {'question': 'Schon geschlossen?', 'slug': 'zu', 'outcomes': '["Yes","No"]', 'outcomePrices': '["1","0"]', 'volumeNum': 9e6, 'liquidityNum': 9e6, 'closed': True}]}]}

QUOTE = {'quoteSummary': {'result': [{
    'calendarEvents': {'earnings': {'earningsDate': [{'raw': 1773878400, 'fmt': '2026-03-13'}], 'isEarningsDateEstimate': False}},
    'earningsTrend': {'trend': [{'period': '0y', 'epsTrend': {'current': {'raw': 2.2}, '30daysAgo': {'raw': 2.0}, '90daysAgo': {'raw': 1.76}},
                                 'epsRevisions': {'upLast30days': {'raw': 5}, 'downLast30days': {'raw': 1}},
                                 'earningsEstimate': {'numberOfAnalysts': {'raw': 12}, 'growth': {'raw': 0.18}}}]},
    'earningsHistory': {'history': [{'quarter': {'raw': 2, 'fmt': '2025-12-31'}, 'surprisePercent': {'raw': 0.051}},
                                    {'quarter': {'raw': 1, 'fmt': '2025-09-30'}, 'surprisePercent': {'raw': -0.02}}]},
    'netSharePurchaseActivity': {'buyInfoCount': {'raw': 3}, 'sellInfoCount': {'raw': 1}, 'netPercentInsiderShares': {'raw': 0.004}},
    'financialData': {'revenueGrowth': {'raw': 0.21}, 'operatingMargins': {'raw': 0.31}, 'targetMeanPrice': {'raw': 70}, 'numberOfAnalystOpinions': {'raw': 14}},
    'defaultKeyStatistics': {'forwardPE': {'raw': 22.5}, 'pegRatio': {'raw': 1.4}, 'beta': {'raw': 1.2}},
    'summaryDetail': {'trailingPE': {'raw': 30.1}, 'dividendYield': {'raw': 0.011}},
    'price': {'shortName': 'Alpha Erfunden', 'currency': 'USD', 'marketCap': {'raw': 12000000000}},
    'assetProfile': {'sector': 'Technology', 'industry': 'Erfundene Branche', 'country': 'United States'}}]}}

FRED_CSV = 'observation_date,T10Y2Y\n2026-03-05,0.12\n2026-03-06,0.05\n2026-03-09,.\n2026-03-10,-0.03\n'
