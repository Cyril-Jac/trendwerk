# -*- coding: utf-8 -*-
"""Sperrliste für das öffentliche Repo: bricht ab, wenn etwas Persönliches oder ein Schlüssel im Baum liegt.
Aufruf im Stamm des Repos:  python werkzeug/sperrliste.py [ordner]
Geprüft wird:
  1. Dateinamen: keine Laufdateien, keine Depot- oder Handelsdaten, keine Testdaten, keine .env.
  2. Schlüssel: kein Supabase-Schlüssel ausser dem öffentlichen anon-Schlüssel, kein fest eingetragener trendwerk_key, kein privater Schlüssel.
  3. In neuen Bereichen (module/, app/module/, .github/, werkzeug/, *.md): keine Mailadressen, keine Frankenbeträge.
  4. Eigene Begriffe: Umgebungsvariable SPERRLISTE (Actions-Secret, durch Komma getrennt). So stehen die gesperrten Wörter
     (Namen, Positionen, Konten) selbst nicht im öffentlichen Repo."""
import base64
import json
import os
import re
import subprocess
import sys
from pathlib import Path

NAMEN = [r'(^|/)data\.json$', r'(^|/)depot[^/]*\.(json|csv)$', r'(^|/)trades[^/]*\.csv$', r'(^|/)steckbriefe\.json$', r'(^|/)einstellungen\.json$',
         r'(^|/)kern_[a-z]+\.json$', r'(^|/)[a-z-]+_(alarme|stand)\.json$', r'(^|/)testdaten/', r'(^|/)\.env', r'\.(csv|xlsx|pem|key|p12)$',
         r'(^|/)(zustand|wertung|musterdepot|vorlage|coach|tagesbrief|bewegung|idee|warteschlange|status|scout|trichter)\.json$']
JWT = re.compile(r'eyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}')
GEHEIM = [(re.compile(r'sb_secret_[A-Za-z0-9_-]{8,}'), 'Supabase-Geheimschlüssel'),
          (re.compile(r'-----BEGIN [A-Z ]*PRIVATE KEY-----'), 'privater Schlüssel'),
          (re.compile(r'(?i)(trendwerk_key|tw_key|speicher_key|laptop_key|api_key|apikey|secret|token|passwort|password)["\']?\s*[:=]\s*["\'][A-Za-z0-9_\-+/=]{24,}["\']'), 'fest eingetragener Schlüssel'),
          (re.compile(r'gh[pousr]_[A-Za-z0-9]{30,}'), 'GitHub-Token')]
MAIL = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}')
MAIL_OK = {'noreply@anthropic.com'}
BETRAG = re.compile(r"(CHF|Fr\.|EUR|USD)\s?\d[\d'’.,]{2,}")
NEU = re.compile(r'^(module/|app/module/|\.github/|werkzeug/)|\.md$')
TEXT = re.compile(r'\.(js|mjs|css|html|json|md|py|yml|yaml|txt|webmanifest|toml|cfg)$')


def dateien(ordner):
    try:
        out = subprocess.run(['git', '-C', str(ordner), 'ls-files'], capture_output=True, text=True, check=True).stdout.split('\n')
        return [f for f in out if f]
    except Exception:
        return [str(p.relative_to(ordner)) for p in Path(ordner).rglob('*') if p.is_file() and '.git/' not in str(p)]


def jwt_rolle(teil):
    try:
        return json.loads(base64.urlsafe_b64decode(teil + '=' * (-len(teil) % 4))).get('role')
    except Exception:
        return None


def pruefe_text(pfad, text, begriffe=()):
    funde = []
    for m in JWT.finditer(text):
        if jwt_rolle(m.group(1)) != 'anon':
            funde.append('Schlüssel (JWT), der nicht der öffentliche anon-Schlüssel ist')
    for muster, was in GEHEIM:
        if muster.search(text):
            funde.append(was)
    if NEU.search(pfad) and '/tests/' not in pfad and not pfad.startswith('werkzeug/sperrliste'):
        for m in MAIL.finditer(text):
            if m.group(0).lower() not in MAIL_OK and not m.group(0).lower().endswith(('.invalid', '@localhost')):
                funde.append('Mailadresse')
                break
        if BETRAG.search(text):
            funde.append('Geldbetrag')
    klein = text.lower()
    for b in begriffe:
        if b and b in klein:
            funde.append('gesperrter Begriff (Nr. %d der Sperrliste)' % (begriffe.index(b) + 1))   # der Begriff selbst erscheint nicht im Protokoll
    return funde


def pruefe(ordner, begriffe=()):
    fehler = []
    for f in dateien(ordner):
        if any(re.search(n, f) for n in NAMEN) and not f.endswith('.registry.json') and f not in ('app/module/registry.json', 'module/kern/standard.json'):
            fehler.append((f, 'Dateiname steht auf der Sperrliste'))
            continue
        if not TEXT.search(f):
            continue
        try:
            text = (Path(ordner) / f).read_text(encoding='utf-8', errors='replace')
        except Exception:
            continue
        for was in pruefe_text(f, text, begriffe):
            fehler.append((f, was))
    return fehler


def main():
    ordner = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('.')
    begriffe = tuple(b.strip().lower() for b in os.environ.get('SPERRLISTE', '').split(',') if len(b.strip()) >= 3)
    fehler = pruefe(ordner, begriffe)
    for f, was in fehler:
        print(f'GESPERRT  {f}: {was}')
    print(f"Sperrliste: {len(fehler)} Funde in {len(dateien(ordner))} Dateien" + (f', {len(begriffe)} eigene Begriffe geprüft' if begriffe else ''))
    return 1 if fehler else 0


if __name__ == '__main__':
    sys.exit(main())
