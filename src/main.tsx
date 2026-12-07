// Trendwerk 3 – Einstieg: Anmeldung, Daten, Navigation, Chat und Ordermaske als Blätter.
import { render } from "preact";
import { useCallback, useEffect, useState } from "preact/hooks";
import { client, gespeichert, laden, TEST } from "./daten.js";
import { AppKontext, type App, type Bezug, type Ordervorschlag } from "./kontext.js";
import { jetzt, setzeJetzt, wann } from "./format.js";
import { Laden, Zeichen } from "./ui.js";
import type { Daten } from "./typen.js";
import { AusgabeSeite, Zeitung } from "./seiten/zeitung.js";
import { CallSeite, Calls } from "./seiten/calls.js";
import { Depot, OrderBlatt } from "./seiten/depot.js";
import { Zeugnis } from "./seiten/zeugnis.js";
import { Betrieb } from "./seiten/betrieb.js";
import { Chat } from "./seiten/chat.js";
import { Anmeldung } from "./seiten/anmeldung.js";

if (TEST) setzeJetzt(new Date("2026-12-09T06:40:00Z"));

type Weg = { seite: "zeitung" | "ausgabe" | "calls" | "call" | "depot" | "zeugnis" | "betrieb"; id?: string };
function weg(): Weg {
  const t = location.hash.replace(/^#\/?/, "").split("/");
  const s = t[0] || "zeitung";
  if (s === "ausgabe" && t[1]) return { seite: "ausgabe", id: decodeURIComponent(t[1]) };
  if (s === "call" && t[1]) return { seite: "call", id: decodeURIComponent(t[1]) };
  if (["calls", "depot", "zeugnis", "betrieb"].includes(s)) return { seite: s as Weg["seite"] };
  return { seite: "zeitung" };
}
const TITEL: Record<string, string> = { zeitung: "Zeitung", ausgabe: "Ausgabe", calls: "Calls", call: "Call", depot: "Depot", zeugnis: "Zeugnis", betrieb: "Betrieb" };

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
  if (angemeldet === null) return <main id="inhalt" style="padding:40px 20px"><Laden /></main>;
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
    const h = () => { setW(weg()); window.scrollTo(0, 0); };
    const sichtbar = () => { if (document.visibilityState === "visible") neuLaden(); };
    const on = () => { setOffline(false); neuLaden(); }, off = () => setOffline(true);
    addEventListener("hashchange", h); document.addEventListener("visibilitychange", sichtbar); addEventListener("online", on); addEventListener("offline", off);
    return () => { removeEventListener("hashchange", h); document.removeEventListener("visibilitychange", sichtbar); removeEventListener("online", on); removeEventListener("offline", off); };
  }, []);
  useEffect(() => { document.title = `${TITEL[w.seite]} – Trendwerk`; }, [w.seite]);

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
      <Navigation seite={w.seite} />
      <main id="inhalt" tabIndex={-1}>
        {fehler && <div class="fehlerband" role="alert"><span>{fehler}</span><button class="knopf leise" style="min-height:36px" onClick={neuLaden}>Nochmals</button></div>}
        {w.seite === "zeitung" && <Zeitung />}
        {w.seite === "ausgabe" && <AusgabeSeite id={w.id!} />}
        {w.seite === "calls" && <Calls />}
        {w.seite === "call" && <CallSeite id={w.id!} />}
        {w.seite === "depot" && <Depot />}
        {w.seite === "zeugnis" && <Zeugnis />}
        {w.seite === "betrieb" && <Betrieb />}
      </main>
      {chat && <Chat b={chat} zu={() => setChat(null)} />}
      {order && <OrderBlatt v={order} zu={() => setOrder(null)} />}
    </AppKontext.Provider>
  );
}

function Kopf({ laedt, offline, geladen }: { laedt: boolean; offline: boolean; geladen: string | null }) {
  const alt = geladen ? jetzt().getTime() - Date.parse(geladen) > 6 * 3600_000 : false;
  return (
    <header class="kopfleiste">
      <a class="wortmarke" href="#/">Trendwerk</a>
      <span class="stand" role="status">
        <span class={`stand-punkt${offline ? " aus" : alt ? " alt" : ""}`} aria-hidden="true" />
        {offline ? `offline, Stand ${wann(geladen)}` : laedt ? "lädt" : geladen ? `Stand ${wann(geladen)}` : ""}
      </span>
      <a class="knopf-symbol" href="#/betrieb" aria-label="Betrieb und Einstellungen"><Zeichen n="zahnrad" /></a>
    </header>
  );
}

function Navigation({ seite }: { seite: string }) {
  const p = (s: string[]) => (s.includes(seite) ? "page" : undefined);
  return (
    <nav class="leiste" aria-label="Hauptnavigation">
      <a href="#/" aria-current={p(["zeitung", "ausgabe"])}><Zeichen n="zeitung" />Zeitung</a>
      <a href="#/calls" aria-current={p(["calls", "call"])}><Zeichen n="calls" />Calls</a>
      <a href="#/depot" aria-current={p(["depot"])}><Zeichen n="depot" />Depot</a>
      <a href="#/zeugnis" aria-current={p(["zeugnis"])}><Zeichen n="zeugnis" />Zeugnis</a>
    </nav>
  );
}

if ("serviceWorker" in navigator && !TEST) navigator.serviceWorker.register("sw.js").catch(() => {});
render(<Wurzel />, document.getElementById("app")!);
