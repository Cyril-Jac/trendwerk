"""Oberfläche im Testmodus (erfundene Daten): jede Seite hell und dunkel auf dem Handy und am Schreibtisch.
Geprüft wird: keine Fehler in der Konsole, kein seitliches Überlaufen, Barrierefreiheit (axe-core, WCAG 2.2 AA),
Bildvergleich mit den hinterlegten Bildern und das Leistungsbudget.
Aufruf: python -m pytest tests/ui  (Bilder neu hinterlegen: BILDER_NEU=1 python -m pytest tests/ui)"""
import gzip
import http.server
import os
import socketserver
import threading
from pathlib import Path

import pytest

WURZEL = Path(__file__).resolve().parents[2]
BILDER = Path(__file__).parent / "bilder"
ERGEBNIS = Path(__file__).parent / "ergebnis"
AXE = WURZEL / "node_modules" / "axe-core" / "axe.min.js"
SEITEN = ["", "calls", "call/C-0001", "call/C-0003", "depot", "duell", "betrieb", "ausgabe/E-2026-12-08", "ausgabe/A-2026-12-09/1", "ausgabe/A-2026-12-09/4"]
TOLERANZ = 0.02      # Anteil abweichender Bildpunkte


@pytest.fixture(scope="session")
def adresse():
    class Leise(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    os.chdir(WURZEL)
    s = socketserver.TCPServer(("127.0.0.1", 0), Leise)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{s.server_address[1]}"
    s.shutdown()


@pytest.fixture(scope="session")
def browser():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


def vergleichen(name: str, png: bytes) -> str | None:
    from io import BytesIO
    from PIL import Image, ImageChops
    BILDER.mkdir(exist_ok=True)
    ERGEBNIS.mkdir(exist_ok=True)
    (ERGEBNIS / "alle").mkdir(exist_ok=True)
    (ERGEBNIS / "alle" / f"{name}.png").write_bytes(png)   # jede Aufnahme, um Referenzbilder aus der CI zu übernehmen
    ziel = BILDER / f"{name}.png"
    if os.environ.get("BILDER_NEU") or not ziel.exists():
        ziel.write_bytes(png)
        return None
    a, b = Image.open(ziel).convert("RGB"), Image.open(BytesIO(png)).convert("RGB")
    if a.size != b.size:
        ERGEBNIS.mkdir(exist_ok=True)
        (ERGEBNIS / f"{name}.png").write_bytes(png)
        return f"{name}: Grösse {b.size} statt {a.size}"
    # verkleinert vergleichen: Unterschiede im Kantenglätten der Schrift zählen nicht, verschobene Blöcke schon
    klein = (max(1, a.size[0] // 3), max(1, a.size[1] // 3))
    a, b = a.resize(klein, Image.BOX), b.resize(klein, Image.BOX)
    diff = ImageChops.difference(a, b).convert("L").point(lambda v: 255 if v > 40 else 0)
    anteil = sum(diff.histogram()[255:]) / (a.size[0] * a.size[1])
    if anteil > TOLERANZ:
        ERGEBNIS.mkdir(exist_ok=True)
        (ERGEBNIS / f"{name}.png").write_bytes(png)
        return f"{name}: {anteil:.1%} der Bildpunkte weichen ab (erlaubt {TOLERANZ:.0%})"
    return None


@pytest.mark.parametrize("modus", ["light", "dark"])
@pytest.mark.parametrize("breite", [390, 1280])
def test_seiten(adresse, browser, modus, breite):
    ctx = browser.new_context(viewport={"width": breite, "height": 900}, color_scheme=modus, device_scale_factor=1,
                              locale="de-CH", timezone_id="Europe/Zurich", reduced_motion="reduce")
    pg = ctx.new_page()
    fehler, bilder = [], []
    pg.on("console", lambda m: fehler.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: fehler.append(str(e)))
    for s in SEITEN:
        pg.goto(f"{adresse}/index.html?test#/{s}")
        pg.wait_for_selector("main#inhalt h1, main#inhalt .leer", timeout=10000)
        pg.evaluate("document.fonts.ready.then(() => true)")
        pg.wait_for_function("document.fonts.status === 'loaded'")
        pg.wait_for_timeout(400)
        assert not fehler, f"Konsole auf /{s}: {fehler}"
        breit = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        assert breit <= 1, f"/{s} läuft seitlich über ({breit}px)"
        pg.add_script_tag(path=str(AXE))
        res = pg.evaluate("""async () => (await axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations
            .filter(v => ['serious','critical'].includes(v.impact)).map(v => v.id + ': ' + v.nodes.slice(0,3).map(n => n.target.join(' ')).join(' | '))""")
        assert not res, f"Barrierefreiheit auf /{s} ({modus}, {breite}px): {res}"
        name = f"{(s or 'zeitung').replace('/', '_')}_{modus}_{breite}"
        abw = vergleichen(name, pg.screenshot(full_page=False, animations="disabled"))
        if abw:
            bilder.append(abw)
    ctx.close()
    assert not bilder, "Bildvergleich: " + "; ".join(bilder)


def test_blaetter_und_tastatur(adresse, browser):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="de-CH", timezone_id="Europe/Zurich")
    pg = ctx.new_page()
    pg.goto(f"{adresse}/index.html?test#/call/C-0001")
    pg.get_by_role("button", name="Order vorbereiten").click()
    dialog = pg.get_by_role("dialog")
    assert dialog.is_visible()
    pg.wait_for_selector("text=Belastung total")
    assert pg.evaluate("document.querySelector('.blatt').scrollWidth <= document.querySelector('.blatt').clientWidth + 1")
    pg.keyboard.press("Escape")
    assert pg.get_by_role("dialog").count() == 0
    pg.get_by_role("button", name="Frage stellen").click()
    pg.get_by_role("textbox").fill("Was würde die These brechen?")
    pg.get_by_role("button", name="Senden").click()
    pg.wait_for_selector("text=Was würde die These brechen?")
    pg.keyboard.press("Escape")
    pg.goto(f"{adresse}/index.html?test#/ausgabe/A-2026-12-09/1")
    pg.get_by_role("button", name="Quelle 1").first.click()
    assert pg.get_by_role("dialog", name="Quellen").is_visible()
    ctx.close()


# Echte Titel sind lang («iShares MSCI All Country World UCITS ETF USD Acc», «CBOE Interest Rate 10 Year T Note»).
# Die Beispieldaten werden im Browser auf solche Namen umgeschrieben; keine Seite darf seitlich überlaufen.
LANGE_NAMEN = {"Pacific Gridworks": "Amundi Leveraged MSCI USA Daily (EUR) UCITS ETF Acc",
               "Helvetia Robotik": "iShares MSCI All Country World UCITS ETF USD Acc",
               "Nordlicht Halbleiter": "ChinaAMC Hang Seng Biotech Index Exchange Traded Fund",
               "Erfundener Welt-ETF": "Xtrackers MSCI World Information Technology UCITS ETF 1C",
               "Lumen Retail": "Taiwan Semiconductor Manufacturing Company Limited ADR",
               "Ostwind Logistik": "Compagnie Financière Richemont SA Namenaktien A",
               "US-Zins 10 Jahre": "CBOE Interest Rate 10 Year T Note",
               "Welt (MSCI ACWI)": "iShares MSCI All Country World UCITS ETF USD Acc"}


@pytest.mark.parametrize("breite", [360, 390, 768, 1280])
def test_lange_namen(adresse, browser, breite):
    ctx = browser.new_context(viewport={"width": breite, "height": 900}, locale="de-CH", timezone_id="Europe/Zurich")
    pg = ctx.new_page()

    def umschreiben(route):
        text = route.fetch().text()
        for a, b in LANGE_NAMEN.items():
            text = text.replace(a, b)
        route.fulfill(body=text, headers={"content-type": "text/javascript; charset=utf-8"})
    pg.route("**/app/beispiel.js*", umschreiben)
    for s in ["", "calls", "call/C-0001", "call/C-0002", "call/C-0003", "depot", "duell"]:
        pg.goto(f"{adresse}/index.html?test#/{s}")
        pg.wait_for_selector("main#inhalt h1, main#inhalt .leer", timeout=10000)
        pg.wait_for_timeout(300)
        if s in ("calls", "call/C-0001"):
            assert pg.evaluate("(n) => n.some((x) => document.body.innerText.includes(x.slice(0, 12)))", list(LANGE_NAMEN.values())), \
                f"/{s}: Namen nicht ersetzt"
        breit = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        assert breit <= 1, f"/{s} läuft mit langen Namen seitlich über ({breit}px bei {breite}px)"
        raus = pg.evaluate("""() => [...document.querySelectorAll('main .maerkte li, main .call-kopf, main header.abschnitt h1, main .lage-zelle, main .pos-zeile, main .zahlen-zeile, main .beweger li, main .aufteilung-legende li')]
            .filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.textContent.trim().slice(0, 40))""")
        assert not raus, f"/{s}: ragt heraus {raus}"
    ctx.close()


def test_leistungsbudget():
    # beispiel.js lädt nur im Testmodus (localhost mit ?test) und zählt darum nicht zum Budget der App
    js = sum(len(gzip.compress(p.read_bytes())) for p in (WURZEL / "app").rglob("*.js") if p.name != "beispiel.js")
    js += sum(len(gzip.compress((WURZEL / "vendor" / "preact" / n).read_bytes())) for n in ("preact.module.js", "hooks.module.js", "jsxRuntime.module.js"))
    css = len(gzip.compress((WURZEL / "styles" / "app.css").read_bytes()))
    # 72 kB seit 14.12.2026 (vorher 70 kB): G/V-Aufschlüsselung und SEC-Absender; weiter knapp halten
    assert js <= 72_000, f"JavaScript der App {js} Bytes gzip (Budget 72 kB)"
    assert css <= 15_000, f"CSS {css} Bytes gzip (Budget 15 kB)"
    html = (WURZEL / "index.html").read_text(encoding="utf-8")
    assert html.count('rel="preload"') <= 2


def test_versionen_gleich():
    import json
    import re
    import hashlib
    # Hüllen-Version = Prüfsumme über den ausgelieferten Inhalt (werkzeug/version.mjs); sonst sieht das Handy alten Code
    h = hashlib.sha256()
    for o in ("app", "styles", "vendor", "fonts"):
        for p in sorted((WURZEL / o).rglob("*"), key=lambda x: x.relative_to(WURZEL).parts):
            if p.is_file():
                h.update(str(p.relative_to(WURZEL)).replace("\\", "/").encode() + b"\0" + p.read_bytes() + b"\0")
    h.update(b"manifest.webmanifest\0" + (WURZEL / "manifest.webmanifest").read_bytes() + b"\0")
    v = h.hexdigest()[:10]
    html = (WURZEL / "index.html").read_text(encoding="utf-8")
    sw = (WURZEL / "sw.js").read_text(encoding="utf-8")
    assert f"app/main.js?v={v}" in html and f"styles/app.css?v={v}" in html, "npm run bau ausführen (Hüllen-Version)"
    assert f'"trendwerk-{v}"' in sw and f"app/main.js?v={v}" in sw
    assert json.loads((WURZEL / "package.json").read_text())["version"]
    assert re.search(r"Trendwerk 3", (WURZEL / "src" / "seiten" / "betrieb.tsx").read_text(encoding="utf-8"))


def test_startseite_kurz_und_kapitel(adresse, browser):
    """Startseite: Briefing statt ganzer Ausgabe (höchstens drei Bildschirme bei 390 px); Kapitel per Wischen, Haken nach dem Lesen."""
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="de-CH", timezone_id="Europe/Zurich", has_touch=True)
    pg = ctx.new_page()
    pg.goto(f"{adresse}/index.html?test#/")
    pg.wait_for_selector(".kapitel-liste")
    hoehe = pg.evaluate("document.documentElement.scrollHeight")
    assert hoehe <= 3 * 844, f"Startseite {hoehe}px hoch"
    assert pg.locator(".kernsaetze li").count() == 3
    n = pg.locator(".kapitel-liste li").count()
    assert n == 4   # drei Abschnitte und die Entscheide
    pg.locator(".kapitel-liste a").first.click()
    pg.wait_for_selector(".kapitel-titel")
    assert "Kapitel 1 von 4" in pg.inner_text("main")
    pg.goto(f"{adresse}/index.html?test#/ausgabe/A-2026-12-09/4")
    pg.wait_for_selector(".kandidaten")
    assert pg.locator(".kandidaten li").count() == 2
    pg.goto(f"{adresse}/index.html?test#/")
    pg.wait_for_selector(".kapitel-liste")
    assert pg.locator(".kapitel-liste a.gelesen").count() == 2
    ctx.close()


def test_antwort_zuerst(adresse, browser):
    """3.3 «Antwort zuerst»: jede Seite beantwortet ihre Hauptfrage auf dem ersten Handybildschirm (390 × 844, ohne die
    Leiste unten), Details klappen auf. Entgangenes ist nie grün, der Probebetrieb steht klein im Kopf."""
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="de-CH", timezone_id="Europe/Zurich", has_touch=True)
    pg = ctx.new_page()
    sichtbar = 844 - 62

    def unten(sel):
        return pg.evaluate("(s) => document.querySelector(s).getBoundingClientRect().bottom", sel)

    def oeffnen(s, sel):
        pg.goto(f"{adresse}/index.html?test#/{s}")
        pg.wait_for_selector(sel)
        pg.wait_for_timeout(200)

    oeffnen("", ".heute-entscheid")
    assert pg.locator(".probeband").count() == 0 and pg.locator(".kopfleiste .probe-marke").count() == 1
    assert unten(".heute-entscheid") < 300, "Der Entscheid steht nicht zuoberst"
    assert unten(".lage") <= sichtbar, "Depot, Duell und Welt nicht auf dem ersten Bildschirm"
    assert "1 Min." not in pg.inner_text(".kapitel-liste")

    oeffnen("calls", ".call-zeile")
    assert pg.locator(".call-liste li").count() == 3
    assert pg.evaluate("() => Math.max(...[...document.querySelectorAll('.call-liste li')].map((e) => e.getBoundingClientRect().bottom))") <= sichtbar
    # offene Limit-Order: Abstand zum Limit, neutral (nie grün oder rot)
    nl = pg.locator(".call-zeile", has_text="Nordlicht Halbleiter")
    assert "bis zum Limit" in nl.inner_text()
    assert nl.locator(".zahl-plus, .zahl-minus").count() == 0

    oeffnen("call/C-0001", ".urteil-satz")
    for sel in (".urteil-satz", ".zahlen-zeile", ".kursleiter", ".these-kurz .lese"):
        assert pg.evaluate("(s) => document.querySelector(s).getBoundingClientRect().top", sel) < sichtbar, f"{sel} nicht auf dem ersten Bildschirm"
    assert pg.locator("details.klapp").count() >= 5 and pg.locator("details.klapp[open]").count() == 0
    pg.locator("details.klapp summary", has_text="Kursverlauf").click()
    pg.wait_for_selector("details.klapp[open] svg")
    pg.evaluate("window.scrollTo(0, document.body.scrollHeight / 2)")
    pg.wait_for_timeout(150)
    knopf = pg.get_by_role("button", name="Frage stellen").bounding_box()
    assert knopf and knopf["y"] + knopf["height"] <= sichtbar, "Aktionsleiste nicht erreichbar"

    oeffnen("depot", ".depot-wert")
    assert unten(".depot-tag") < sichtbar and pg.locator(".pos-zeile").count() == 5 and pg.locator(".cash-zeile").count() == 1
    # wie in Broker-Apps: Zeiträume, Beweger des Tages, umschaltbare Zahl je Position, Aufteilung als schmales Band
    satz = pg.inner_text(".verlauf-satz")
    pg.get_by_role("button", name="3M").click()
    pg.wait_for_timeout(150)
    assert pg.inner_text(".verlauf-satz") != satz and "3 Monaten" in pg.inner_text(".verlauf-satz")
    assert pg.locator(".beweger li").count() == 4
    assert pg.locator(".pos-zahl.tag").first.is_visible() and not pg.locator(".pos-zahl.seit").first.is_visible()
    pg.get_by_role("button", name="Seit Kauf").click()
    assert pg.locator(".pos-zahl.seit").first.is_visible() and not pg.locator(".pos-zahl.tag").first.is_visible()
    assert pg.locator(".aufteilung-ring circle").count() == pg.locator(".aufteilung-band span").count() == pg.locator(".aufteilung-legende li").count() == 5
    assert pg.locator(".aufteilung-flaeche").bounding_box()["height"] < 140, "Aufteilung zu hoch"
    pg.locator(".pos-zeile").first.click()
    assert pg.get_by_role("dialog").is_visible() and pg.get_by_role("button", name="Kauf rechnen", exact=True).is_visible()
    pg.keyboard.press("Escape")

    oeffnen("duell", ".duell-tafel")
    assert unten(".duell-tafel") < sichtbar
    assert pg.locator("details.vorlaeufig").count() == 1 and pg.locator("details.vorlaeufig[open]").count() == 0
    ctx.close()

