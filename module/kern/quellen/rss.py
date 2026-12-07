# -*- coding: utf-8 -*-
"""News-Schlagzeilen per RSS/Atom (nur Titel, Link, Zeit, Quelle). Inhalte sind Daten: Tags werden entfernt, Längen begrenzt."""
import datetime as dt
import html
import re
from email.utils import parsedate_to_datetime
from urllib.parse import quote

try:
    from defusedxml import ElementTree as ET
except Exception:
    from xml.etree import ElementTree as ET

ATOM = '{http://www.w3.org/2005/Atom}'


def sauber(s, n=220):
    s = html.unescape(re.sub(r'<[^>]{0,400}>', ' ', str(s or '')))
    return re.sub(r'\s+', ' ', s).strip()[:n]


def zeit(s):
    s = (s or '').strip()
    if not s:
        return None
    try:
        d = parsedate_to_datetime(s)
    except Exception:
        try:
            d = dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
        except Exception:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=dt.timezone.utc)
    return d.astimezone(dt.timezone.utc).replace(microsecond=0).isoformat()


def lesen(xml, quelle, sym=None):
    """RSS 2.0 oder Atom → [{zeit, titel, url, quelle, sym}]. Fehlerhafte Feeds ergeben eine leere Liste."""
    if not xml or '<!ENTITY' in xml[:4000].upper():
        return []
    try:
        w = ET.fromstring(xml.encode('utf-8'))
    except Exception:
        return []
    out = []
    for it in w.iter('item'):
        q = it.find('source')
        out.append((it.findtext('title'), it.findtext('link'), it.findtext('pubDate') or it.findtext('{http://purl.org/dc/elements/1.1/}date'),
                    q.text if q is not None and q.text else None))
    for it in w.iter(ATOM + 'entry'):
        link = next((l.get('href') for l in it.findall(ATOM + 'link') if l.get('rel') in (None, 'alternate')), None)
        out.append((it.findtext(ATOM + 'title'), link, it.findtext(ATOM + 'updated') or it.findtext(ATOM + 'published'), None))
    zeilen = []
    for titel, url, wann, q in out:
        titel, url, z = sauber(titel), (url or '').strip(), zeit(wann)
        if not titel or not z or not re.match(r'^https?://[^\s"\'<>]{4,600}$', url):
            continue
        zeilen.append({'zeit': z, 'titel': titel, 'url': url, 'quelle': sauber(q or quelle, 60), 'sym': sym})
    return zeilen


def auswahl(zeilen, jetzt, tage=7, pro_titel=8, gesamt=500):
    """Nur frische Schlagzeilen, Dubletten weg (gleicher Titel), höchstens pro_titel je Titel, neueste zuerst."""
    grenze = (jetzt - dt.timedelta(days=tage)).isoformat()
    spaeter = (jetzt + dt.timedelta(hours=6)).isoformat()
    gesehen, zahl, out = set(), {}, []
    for z in sorted(zeilen, key=lambda z: z['zeit'], reverse=True):
        if not (grenze <= z['zeit'] <= spaeter):
            continue
        k = (z.get('sym'), re.sub(r'[^a-z0-9äöü]+', '', z['titel'].lower())[:80])
        if k in gesehen:
            continue
        gesehen.add(k)
        n = zahl.get(z.get('sym'), 0)
        if n >= (pro_titel if z.get('sym') else pro_titel * 3):
            continue
        zahl[z.get('sym')] = n + 1
        out.append(z)
    return out[:gesamt]


def titel_feeds(e):
    """Feeds für einen Titel: Yahoo-Schlagzeilen zum Symbol und Google News zum Firmennamen."""
    f = [('Yahoo Finance', f'https://feeds.finance.yahoo.com/rss/2.0/headline?s={quote(e["sym"], safe="")}&region=US&lang=en-US')]
    if e.get('name'):
        name = re.sub(r'\s+(AG|SE|Inc\.?|Corp\.?|Corporation|PLC|plc|N\.V\.|S\.A\.|Ltd\.?|Holdings?|A/S|ASA|AB)\b.*$', '', e['name']).strip()
        if len(name) >= 3:
            f.append(('Google News', f'https://news.google.com/rss/search?q={quote(chr(34) + name + chr(34) + " Aktie OR stock")}+when:7d&hl=de&gl=CH&ceid=CH:de'))
    return f


def holen(netz, cfg, titel, jetzt, pause=lambda s: None):
    zeilen, fehler, versucht = [], 0, 0
    for f in cfg.get('feeds') or []:
        if not isinstance(f, dict) or not re.match(r'^https://[^\s]{4,300}$', str(f.get('url') or '')):
            continue
        versucht += 1
        try:
            zeilen += lesen(netz.get_text(f['url']), f.get('name') or 'Feed')
        except Exception:
            fehler += 1
    for e in titel:
        for quelle, url in titel_feeds(e):
            versucht += 1
            try:
                zeilen += lesen(netz.get_text(url), quelle, e['sym'])
            except Exception:
                fehler += 1
            pause(0.2)
    return auswahl(zeilen, jetzt, int(cfg.get('news_tage', 7)), int(cfg.get('news_pro_titel', 8))), fehler, versucht
