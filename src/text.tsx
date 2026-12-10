// Fliesstext der Redaktion: Absätze, Aufzählungen, **fett**, *kursiv* und Belegmarken.
// Belege werden je Artikel in der Reihenfolge ihres ersten Auftretens nummeriert und öffnen das Quellenblatt.
import type { ComponentChildren } from "preact";

const MARKE = /\[(F-[A-Z]-\d{4}-\d{2}-\d{2}(?:-\d+)?-\d+|D:[A-Z]+:[^\]\s]{1,40}:\d{4}-\d{2}-\d{2}|C-\d{4})\]/g;

export interface Belegliste { reihenfolge: string[]; nummer: (id: string) => number }
export function belegliste(texte: string[]): Belegliste {
  const r: string[] = [];
  for (const t of texte) for (const m of t.matchAll(MARKE)) if (!m[1].startsWith("C-") && !r.includes(m[1])) r.push(m[1]);
  return { reihenfolge: r, nummer: (id) => r.indexOf(id) + 1 };
}

function inline(s: string, b: Belegliste | null, oeffnen: (id: string) => void, schluessel: string): ComponentChildren[] {
  const aus: ComponentChildren[] = [];
  let rest = s, i = 0;
  const muster = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[(?:F-[A-Z]-[\d-]+|D:[^\]]+|C-\d{4})\])/;
  while (rest) {
    const m = rest.match(muster);
    if (!m || m.index === undefined) { aus.push(rest); break; }
    if (m.index > 0) aus.push(rest.slice(0, m.index));
    const t = m[0];
    const k = `${schluessel}-${i++}`;
    if (t.startsWith("**")) aus.push(<strong key={k}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("*")) aus.push(<em key={k}>{t.slice(1, -1)}</em>);
    else {
      const id = t.slice(1, -1);
      if (id.startsWith("C-")) aus.push(<a key={k} href={`#/call/${id}`}>{id}</a>);
      else {
        const n = b ? b.nummer(id) : 0;
        const vor = aus[aus.length - 1];
        if (typeof vor === "string") aus[aus.length - 1] = vor.replace(/\s+$/, "");
        aus.push(<button key={k} type="button" class="beleg" onClick={() => oeffnen(id)} aria-label={`Quelle ${n}`}>{n || "Q"}</button>);
      }
    }
    rest = rest.slice(m.index + t.length);
  }
  return aus;
}

export function Text({ text, belege, oeffnen, klasse = "lese" }: { text: string; belege: Belegliste | null; oeffnen: (id: string) => void; klasse?: string }) {
  const bloecke = (text || "").replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div class={klasse}>
      {bloecke.map((b, i) => {
        const zeilen = b.split("\n");
        if (zeilen.every((z) => /^\s*[-•]\s+/.test(z))) {
          return <ul key={i}>{zeilen.map((z, j) => <li key={j}>{inline(z.replace(/^\s*[-•]\s+/, ""), belege, oeffnen, `${i}-${j}`)}</li>)}</ul>;
        }
        return <p key={i}>{zeilen.flatMap((z, j) => j ? [<br key={`br${j}`} />, ...inline(z, belege, oeffnen, `${i}-${j}`)] : inline(z, belege, oeffnen, `${i}-${j}`))}</p>;
      })}
    </div>
  );
}

/** Text ohne Belegmarken (für Vorschauen und Vorleser). */
export function ohneMarken(t: string): string {
  return (t || "").replace(MARKE, "").replace(/\*\*?/g, "").replace(/\s+([.,;:])/g, "$1").trim();
}
