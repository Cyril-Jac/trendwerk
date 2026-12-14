// Trendwerk 4 – Einstieg: Anmeldung, Daten, Navigation (Heute, Depot, Redaktion), Chat und Ordermaske als Blätter.
import { render } from "preact";
import { useCallback, useEffect, useState } from "preact/hooks";
import { client, gespeichert, laden, TEST } from "./daten.js";
import { AppKontext, type App, type Bezug, type Ordervorschlag } from "./kontext.js";
import { jetzt, setzeJetzt, wann } from "./format.js";
import { Laden, Zeichen } from "./ui.js";
import { neueAntworten, neueAusgabe, neueCalls } from "./lage.js";
import type { Daten } from "./typen.js";
import { AusgabeSeite, KapitelSeite, Zeitung } from "./seiten/zeitung.js";
import { CallSeite } from "./seiten/calls.js";
import { Depot, OrderBlatt } from "./seiten/depot.js";
import { Redaktion } from "./seiten/redaktion.js";
import { Betrieb } from "./seiten/betrieb.js";
import { Chat } from "./seiten/chat.js";
import { Anmeldung } from "./seiten/anmeldung.js";

if (TEST) setzeJetzt(new Date("2026-12-09T06:40:00Z"));

type Weg = { seite: "zeitung" | "ausgabe" | "kapitel" | "redaktion" | "call" | "depot" | "betrieb"; id?: string; n?: number; ganz?: boolean };
function weg(): Weg {
  const t = location.hash.replace(/^#\/?/, "").split("/");
  const s = t[0] || "zeitung";
  if (s === "ausgabe" && t[1] && /^\d+$/.test(t[2] || "")) return { seite: "kapitel", id: decodeURIComponent(t[1]), n: Number(t[2]) };
  if (s === "ausgabe" && t[1]) return { seite: "ausgabe", id: decodeURIComponent(t[1]), ganz: t[2] === "ganz" };
  if (s === "call" && t[1]) return { seite: "call", id: decodeURIComponent(t[1]) };
  if (["calls", "duell", "zeugnis", "redaktion"].includes(s)) return { seite: "redaktion" };   // alte Links führen zur Redaktion
  if (s === "depot") return { seite: "depot", id: t[1] ? decodeURIComponent(t[1]) : undefined };
  if (s === "betrieb") return { seite: "betrieb" };
  return { seite: "zeitung" };
}
const TITEL: Record<string, string> = { zeitung: "Heute", ausgabe: "Ausgabe", kapitel: "Kapitel", redaktion: "Redaktion", call: "Call", depot: "Depot", betrieb: "Betrieb" };

function Wurzel() {
  const [angemeldet, setAngemeldet] = useState<boolean | null>(TEST ? true : null);
  const [meldung, setMeldung] = useState("");
  useEffect(() => {
    if (TEST) return;
    const sb = client();
    sb.auth.getSession().then(({ data }: { data: { session: unknown } }) => {
      if (data.session) setAngemeldet(true);
      else if (!navigator.onLine && gespeichert()) setAngemeldet(true);
      else setAngemeldet(false);
    }).catch(() => setAngemeldet(!!gespeichert()));
    const { data } = sb.auth.onAuthStateChange((ev: string) => { if (ev === "SIGNED_OUT") { setMeldung("Abgemeldet. Bitte neu anmelden."); setAngemeldet(false); } });
    return () => data?.subscription?.unsubscribe?.();
  }, []);
  if (angemeldet === null) return <main id="inhalt"><Laden /></main>;
  if (!angemeldet) return <Anmeldung fertig={() => setAngemeldet(true)} meldung={meldung} />;
  return <Huelle />;
}

function Huelle() {
  const [daten, setDaten] = useState<Daten | null>(() => gespeichert());
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [w, setW] = useState<Weg>(weg());
  const [chat, setChat] = useState<Bezug | null>(null);
  const [order, setOrder] = useState<Ordervorschlag | null>(null);

  const neuLaden = useCallback(async () => {
    setLaedt(true);
    try { setDaten(await laden()); setFehler(null); }
    catch (e) { setFehler(navigator.onLine ? `Laden fehlgeschlagen: ${(e as Error).message}` : "Offline: Du siehst den letzten gespeicherten Stand."); }
    finally { setLaedt(false); }
  }, []);
  useEffect(() => {
    neuLaden();
    // Seitenwechsel mit kurzer Überblendung, wo der Browser es kann und Bewegung erwünscht ist.
    const h = () => {
      const los = () => { setW(weg()); window.scrollTo(0, 0); };
      const d = document as Document & { startViewTransition?: (f: () => Promise<void>) => unknown };
      if (d.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) d.startViewTransition(() => { los(); return new Promise((r) => setTimeout(r, 0)); });
      else los();
    };
    const sichtbar = () => { if (document.visibilityState === "visible") neuLaden(); };
    const on = () => { setOffline(false); neuLaden(); }, off = () => setOffline(true);
    addEventListener("hashchange", h); document.addEventListener("visibilitychange", sichtbar); addEventListener("online", on); addEventListener("offline", off);
    return () => { removeEventListener("hashchange", h); document.removeEventListener("visibilitychange", sichtbar); removeEventListener("online", on); removeEventListener("offline", off); };
  }, []);
  useEffect(() => { document.title = `${TITEL[w.seite]} – Trendwerk`; }, [w.seite]);
  useEffect(() => {
    // Kopf wird beim Scrollen schmaler: mehr Platz für Inhalt, die Wortmarke bleibt
    const s = () => document.body.classList.toggle("gescrollt", scrollY > 24);
    addEventListener("scroll", s, { passive: true }); s();
    return () => removeEventListener("scroll", s);
  }, []);

  if (!daten) {
    return <><Kopf laedt={laedt} offline={offline} geladen={null} />
      <main id="inhalt">{fehler ? <div class="fehlerband" role="alert">{fehler}<button class="knopf leise" onClick={neuLaden}>Nochmals</button></div> : <Laden />}</main>
      <Navigation seite={w.seite} /></>;
  }
  const app: App = { daten, offline, fehler, laedt, neuLaden, setzeDaten: (f) => setDaten((d) => (d ? f(d) : d)), chat: setChat, order: setOrder };
  return (
    <AppKontext.Provider value={app}>
      <a class="sprung" href="#inhalt">Zum Inhalt</a>
      <Kopf laedt={laedt} offline={offline} geladen={daten.geladen} />
      <Navigation seite={w.seite} daten={daten} />
      <main id="inhalt" tabIndex={-1}>
        {fehler && <div class="fehlerband" role="alert"><span>{fehler}</span><button class="knopf leise klein" onClick={neuLaden}>Nochmals</button></div>}
        {w.seite === "zeitung" && <Zeitung />}
        {w.seite === "ausgabe" && <AusgabeSeite key={`${w.id}${w.ganz}`} id={w.id!} ganz={w.ganz} />}
        {w.seite === "kapitel" && <KapitelSeite key={w.id} id={w.id!} n={w.n!} />}
        {w.seite === "redaktion" && <Redaktion />}
        {w.seite === "call" && <CallSeite key={w.id} id={w.id!} />}
        {w.seite === "depot" && <Depot key={w.id || "depot"} offen={w.id} />}
        {w.seite === "betrieb" && <Betrieb />}
      </main>
      {chat && <Chat b={chat} zu={() => setChat(null)} />}
      {order && <OrderBlatt v={order} zu={() => setOrder(null)} />}
    </AppKontext.Provider>
  );
}

/** Kopf: Wortmarke und Einstellungen. Der Stand erscheint nur, wenn er etwas sagt (offline, alt oder am Laden). */
function Kopf({ laedt, offline, geladen }: { laedt: boolean; offline: boolean; geladen: string | null }) {
  const alt = geladen ? jetzt().getTime() - Date.parse(geladen) > 6 * 3600_000 : false;
  const text = offline ? `offline, Stand ${wann(geladen)}` : laedt && !geladen ? "lädt" : alt ? `Stand ${wann(geladen)}` : "";
  return (
    <header class="kopfleiste">
      <a class="wortmarke" href="#/">Trendwerk</a>
      <span class="stand" role="status">
        {text && <><span class={`stand-punkt${offline ? " aus" : " alt"}`} aria-hidden="true" />{text}</>}
      </span>
      <a class="knopf-symbol" href="#/betrieb" aria-label="Betrieb und Einstellungen"><Zeichen n="zahnrad" /></a>
    </header>
  );
}

function Navigation({ seite, daten }: { seite: string; daten?: Daten }) {
  const p = (s: string[]) => (s.includes(seite) ? "page" : undefined);
  // Punkt am Reiter: ungelesene neue Ausgabe, neue Antworten der Auskunft, neue Calls seit dem letzten Besuch
  const antworten = daten ? neueAntworten(daten.fragen) : new Set<string>();
  const neuHeute = !!daten && ((neueAusgabe(daten.ausgaben[0]?.id) && !p(["zeitung", "ausgabe", "kapitel"]))
    || [...antworten].some((k) => k.startsWith("ausgabe:")));
  const neuCalls = !!daten && ([...antworten].some((k) => k.startsWith("call:")) || (neueCalls(daten.calls) > 0 && seite !== "redaktion"));
  const punkt = (n: boolean) => n ? <><span class="neu-punkt" aria-hidden="true" /><span class="unsichtbar">, neu</span></> : null;
  return (
    <nav class="leiste" aria-label="Hauptnavigation">
      <a href="#/" aria-current={p(["zeitung", "ausgabe", "kapitel"])}><Zeichen n="zeitung" />Heute{punkt(neuHeute)}</a>
      <a href="#/depot" aria-current={p(["depot"])}><Zeichen n="depot" />Depot</a>
      <a href="#/redaktion" aria-current={p(["redaktion", "call"])}><Zeichen n="calls" />Redaktion{punkt(neuCalls)}</a>
    </nav>
  );
}


if ("serviceWorker" in navigator && !TEST) {
  // Neue Hülle übernommen: einmal neu laden, damit sofort der neue Code läuft (nicht beim allerersten Besuch)
  const alt = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => alt && location.reload());
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
render(<Wurzel />, document.getElementById("app")!);
