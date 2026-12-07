// «Frag die Auskunft»: Fragen zu einer Ausgabe, einem Call oder allgemein. Die Auskunft ist eine eigene Instanz,
// liest Zeitung und Faktenbank und schreibt nie an die Redaktion. Antworten kommen mit der nächsten Auskunftsrunde.
import { useEffect, useRef, useState } from "preact/hooks";
import { useApp, type Bezug } from "../kontext.js";
import { frageStellen } from "../daten.js";
import { jetzt, wann } from "../format.js";
import { Blatt, Zeichen } from "../ui.js";

const RUNDEN = [[7, 41], [12, 41], [18, 41], [21, 41]];
export function naechsteRunde(zeitpunkt = jetzt()): string {
  const zh = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit", hour12: false }).format(zeitpunkt).split(":").map(Number);
  const min = zh[0] * 60 + zh[1];
  const r = RUNDEN.find(([h, m]) => h * 60 + m > min);
  return r ? `heute um ${r[0]}:${String(r[1]).padStart(2, "0")}` : "morgen um 7:41";
}

export function Chat({ b, zu }: { b: Bezug; zu: () => void }) {
  const { daten, setzeDaten } = useApp();
  const [text, setText] = useState("");
  const [fehler, setFehler] = useState("");
  const [sendet, setSendet] = useState(false);
  const ende = useRef<HTMLDivElement>(null);
  const verlauf = daten.fragen.filter((f) => f.bezug_art === b.art && (f.bezug_id || null) === (b.id || null));
  useEffect(() => { ende.current?.scrollIntoView({ block: "end" }); }, [verlauf.length]);
  const senden = async (e: Event) => {
    e.preventDefault();
    const t = text.trim();
    if (t.length < 2) return;
    setSendet(true); setFehler("");
    try {
      const f = await frageStellen(b.art, b.id, t);
      setzeDaten((d) => ({ ...d, fragen: [...d.fragen, f] }));
      setText("");
    } catch (x) { setFehler(`Nicht gesendet: ${(x as Error).message}`); } finally { setSendet(false); }
  };
  const offen = verlauf.some((f) => f.status === "offen");
  return (
    <Blatt titel={`Frage: ${b.titel}`} zu={zu}>
      <p class="meta" style="margin-top:0">Die Auskunft kennt die Zeitung und die Faktenbank, nicht dein Depot. Was du hier fragst, erfährt die Redaktion nicht.</p>
      <div class="verlauf" aria-live="polite">
        {verlauf.map((f) => (
          <div key={f.id} style="display:contents">
            <div class="blase frage">{f.frage}<div class="meta">{wann(f.gestellt_at)}</div></div>
            {f.status === "beantwortet" && f.antwort && (
              <div class="blase antwort">
                <div class="lese" style="font-size:1rem">{f.antwort.split(/\n{2,}/).map((p, i) => <p key={i} style="margin:0 0 0.6em">{p}</p>)}</div>
                {f.quellen.length > 0 && <div class="meta">Quellen: {f.quellen.map((q, i) => <span key={i}>{i ? ", " : ""}<a href={q.url} target="_blank" rel="noopener noreferrer">{q.titel || new URL(q.url).hostname}</a></span>)}</div>}
                <div class="meta">{wann(f.beantwortet_at)}</div>
              </div>
            )}
            {f.status === "fehler" && <div class="blase antwort"><span class="meta">Keine Antwort möglich: {f.antwort}</span></div>}
          </div>
        ))}
        {!verlauf.length && <p class="meta">Noch keine Fragen hierzu.</p>}
        <div ref={ende} />
      </div>
      {offen && <p class="meta" role="status">Die Antwort kommt mit der nächsten Auskunftsrunde, {naechsteRunde()}.</p>}
      <form onSubmit={senden} style="display:grid;gap:8px">
        <label class="feld"><span class="unsichtbar">Deine Frage</span>
          <textarea value={text} maxLength={4000} placeholder="Zum Beispiel: Was müsste passieren, damit der Call scheitert?" onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
        </label>
        <button class="knopf" type="submit" disabled={sendet || text.trim().length < 2} style="justify-self:end"><Zeichen n="senden" />Senden</button>
      </form>
      {fehler && <p class="fehler-text" role="alert">{fehler}</p>}
    </Blatt>
  );
}
