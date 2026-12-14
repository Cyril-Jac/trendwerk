import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { render } from "preact";
import { useCallback, useEffect, useState } from "preact/hooks";
import { client, gespeichert, laden, TEST } from "./daten.js";
import { AppKontext } from "./kontext.js";
import { jetzt, setzeJetzt, wann } from "./format.js";
import { Laden, Zeichen } from "./ui.js";
import { neueAntworten, neueAusgabe, neueCalls } from "./lage.js";
import { AusgabeSeite, KapitelSeite, Zeitung } from "./seiten/zeitung.js";
import { CallSeite } from "./seiten/calls.js";
import { Depot, OrderBlatt } from "./seiten/depot.js";
import { Redaktion } from "./seiten/redaktion.js";
import { Betrieb } from "./seiten/betrieb.js";
import { Chat } from "./seiten/chat.js";
import { Anmeldung } from "./seiten/anmeldung.js";
if (TEST)
    setzeJetzt(new Date("2026-12-09T06:40:00Z"));
function weg() {
    const t = location.hash.replace(/^#\/?/, "").split("/");
    const s = t[0] || "zeitung";
    if (s === "ausgabe" && t[1] && /^\d+$/.test(t[2] || ""))
        return { seite: "kapitel", id: decodeURIComponent(t[1]), n: Number(t[2]) };
    if (s === "ausgabe" && t[1])
        return { seite: "ausgabe", id: decodeURIComponent(t[1]), ganz: t[2] === "ganz" };
    if (s === "call" && t[1])
        return { seite: "call", id: decodeURIComponent(t[1]) };
    if (["calls", "duell", "zeugnis", "redaktion"].includes(s))
        return { seite: "redaktion" };
    if (s === "depot")
        return { seite: "depot", id: t[1] ? decodeURIComponent(t[1]) : undefined };
    if (s === "betrieb")
        return { seite: "betrieb" };
    return { seite: "zeitung" };
}
const TITEL = { zeitung: "Heute", ausgabe: "Ausgabe", kapitel: "Kapitel", redaktion: "Redaktion", call: "Call", depot: "Depot", betrieb: "Betrieb" };
function Wurzel() {
    const [angemeldet, setAngemeldet] = useState(TEST ? true : null);
    const [meldung, setMeldung] = useState("");
    useEffect(() => {
        if (TEST)
            return;
        const sb = client();
        sb.auth.getSession().then(({ data }) => {
            if (data.session)
                setAngemeldet(true);
            else if (!navigator.onLine && gespeichert())
                setAngemeldet(true);
            else
                setAngemeldet(false);
        }).catch(() => setAngemeldet(!!gespeichert()));
        const { data } = sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") {
            setMeldung("Abgemeldet. Bitte neu anmelden.");
            setAngemeldet(false);
        } });
        return () => data?.subscription?.unsubscribe?.();
    }, []);
    if (angemeldet === null)
        return _jsx("main", { id: "inhalt", children: _jsx(Laden, {}) });
    if (!angemeldet)
        return _jsx(Anmeldung, { fertig: () => setAngemeldet(true), meldung: meldung });
    return _jsx(Huelle, {});
}
function Huelle() {
    const [daten, setDaten] = useState(() => gespeichert());
    const [fehler, setFehler] = useState(null);
    const [laedt, setLaedt] = useState(false);
    const [offline, setOffline] = useState(!navigator.onLine);
    const [w, setW] = useState(weg());
    const [chat, setChat] = useState(null);
    const [order, setOrder] = useState(null);
    const neuLaden = useCallback(async () => {
        setLaedt(true);
        try {
            setDaten(await laden());
            setFehler(null);
        }
        catch (e) {
            setFehler(navigator.onLine ? `Laden fehlgeschlagen: ${e.message}` : "Offline: Du siehst den letzten gespeicherten Stand.");
        }
        finally {
            setLaedt(false);
        }
    }, []);
    useEffect(() => {
        neuLaden();
        const h = () => {
            const los = () => { setW(weg()); window.scrollTo(0, 0); };
            const d = document;
            if (d.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches)
                d.startViewTransition(() => { los(); return new Promise((r) => setTimeout(r, 0)); });
            else
                los();
        };
        const sichtbar = () => { if (document.visibilityState === "visible")
            neuLaden(); };
        const on = () => { setOffline(false); neuLaden(); }, off = () => setOffline(true);
        addEventListener("hashchange", h);
        document.addEventListener("visibilitychange", sichtbar);
        addEventListener("online", on);
        addEventListener("offline", off);
        return () => { removeEventListener("hashchange", h); document.removeEventListener("visibilitychange", sichtbar); removeEventListener("online", on); removeEventListener("offline", off); };
    }, []);
    useEffect(() => { document.title = `${TITEL[w.seite]} – Trendwerk`; }, [w.seite]);
    useEffect(() => {
        const s = () => document.body.classList.toggle("gescrollt", scrollY > 24);
        addEventListener("scroll", s, { passive: true });
        s();
        return () => removeEventListener("scroll", s);
    }, []);
    if (!daten) {
        return _jsxs(_Fragment, { children: [_jsx(Kopf, { laedt: laedt, offline: offline, geladen: null }), _jsx("main", { id: "inhalt", children: fehler ? _jsxs("div", { class: "fehlerband", role: "alert", children: [fehler, _jsx("button", { class: "knopf leise", onClick: neuLaden, children: "Nochmals" })] }) : _jsx(Laden, {}) }), _jsx(Navigation, { seite: w.seite })] });
    }
    const app = { daten, offline, fehler, laedt, neuLaden, setzeDaten: (f) => setDaten((d) => (d ? f(d) : d)), chat: setChat, order: setOrder };
    return (_jsxs(AppKontext.Provider, { value: app, children: [_jsx("a", { class: "sprung", href: "#inhalt", children: "Zum Inhalt" }), _jsx(Kopf, { laedt: laedt, offline: offline, geladen: daten.geladen }), _jsx(Navigation, { seite: w.seite, daten: daten }), _jsxs("main", { id: "inhalt", tabIndex: -1, children: [fehler && _jsxs("div", { class: "fehlerband", role: "alert", children: [_jsx("span", { children: fehler }), _jsx("button", { class: "knopf leise klein", onClick: neuLaden, children: "Nochmals" })] }), w.seite === "zeitung" && _jsx(Zeitung, {}), w.seite === "ausgabe" && _jsx(AusgabeSeite, { id: w.id, ganz: w.ganz }, `${w.id}${w.ganz}`), w.seite === "kapitel" && _jsx(KapitelSeite, { id: w.id, n: w.n }, w.id), w.seite === "redaktion" && _jsx(Redaktion, {}), w.seite === "call" && _jsx(CallSeite, { id: w.id }, w.id), w.seite === "depot" && _jsx(Depot, { offen: w.id }, w.id || "depot"), w.seite === "betrieb" && _jsx(Betrieb, {})] }), chat && _jsx(Chat, { b: chat, zu: () => setChat(null) }), order && _jsx(OrderBlatt, { v: order, zu: () => setOrder(null) })] }));
}
function Kopf({ laedt, offline, geladen }) {
    const alt = geladen ? jetzt().getTime() - Date.parse(geladen) > 6 * 3600000 : false;
    const text = offline ? `offline, Stand ${wann(geladen)}` : laedt && !geladen ? "lädt" : alt ? `Stand ${wann(geladen)}` : "";
    return (_jsxs("header", { class: "kopfleiste", children: [_jsx("a", { class: "wortmarke", href: "#/", children: "Trendwerk" }), _jsx("span", { class: "stand", role: "status", children: text && _jsxs(_Fragment, { children: [_jsx("span", { class: `stand-punkt${offline ? " aus" : " alt"}`, "aria-hidden": "true" }), text] }) }), _jsx("a", { class: "knopf-symbol", href: "#/betrieb", "aria-label": "Betrieb und Einstellungen", children: _jsx(Zeichen, { n: "zahnrad" }) })] }));
}
function Navigation({ seite, daten }) {
    const p = (s) => (s.includes(seite) ? "page" : undefined);
    const antworten = daten ? neueAntworten(daten.fragen) : new Set();
    const neuHeute = !!daten && ((neueAusgabe(daten.ausgaben[0]?.id) && !p(["zeitung", "ausgabe", "kapitel"]))
        || [...antworten].some((k) => k.startsWith("ausgabe:")));
    const neuCalls = !!daten && ([...antworten].some((k) => k.startsWith("call:")) || (neueCalls(daten.calls) > 0 && seite !== "redaktion"));
    const punkt = (n) => n ? _jsxs(_Fragment, { children: [_jsx("span", { class: "neu-punkt", "aria-hidden": "true" }), _jsx("span", { class: "unsichtbar", children: ", neu" })] }) : null;
    return (_jsxs("nav", { class: "leiste", "aria-label": "Hauptnavigation", children: [_jsxs("a", { href: "#/", "aria-current": p(["zeitung", "ausgabe", "kapitel"]), children: [_jsx(Zeichen, { n: "zeitung" }), "Heute", punkt(neuHeute)] }), _jsxs("a", { href: "#/depot", "aria-current": p(["depot"]), children: [_jsx(Zeichen, { n: "depot" }), "Depot"] }), _jsxs("a", { href: "#/redaktion", "aria-current": p(["redaktion", "call"]), children: [_jsx(Zeichen, { n: "calls" }), "Redaktion", punkt(neuCalls)] })] }));
}
if ("serviceWorker" in navigator && !TEST) {
    const alt = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => alt && location.reload());
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => { });
}
render(_jsx(Wurzel, {}), document.getElementById("app"));
