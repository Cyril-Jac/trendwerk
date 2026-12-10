import { jsx as _jsx } from "preact/jsx-runtime";
const MARKE = /\[(F-[A-Z]-\d{4}-\d{2}-\d{2}(?:-\d+)?-\d+|D:[A-Z]+:[^\]\s]{1,40}:\d{4}-\d{2}-\d{2}|C-\d{4})\]/g;
export function belegliste(texte) {
    const r = [];
    for (const t of texte)
        for (const m of t.matchAll(MARKE))
            if (!m[1].startsWith("C-") && !r.includes(m[1]))
                r.push(m[1]);
    return { reihenfolge: r, nummer: (id) => r.indexOf(id) + 1 };
}
function inline(s, b, oeffnen, schluessel) {
    const aus = [];
    let rest = s, i = 0;
    const muster = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[(?:F-[A-Z]-[\d-]+|D:[^\]]+|C-\d{4})\])/;
    while (rest) {
        const m = rest.match(muster);
        if (!m || m.index === undefined) {
            aus.push(rest);
            break;
        }
        if (m.index > 0)
            aus.push(rest.slice(0, m.index));
        const t = m[0];
        const k = `${schluessel}-${i++}`;
        if (t.startsWith("**"))
            aus.push(_jsx("strong", { children: t.slice(2, -2) }, k));
        else if (t.startsWith("*"))
            aus.push(_jsx("em", { children: t.slice(1, -1) }, k));
        else {
            const id = t.slice(1, -1);
            if (id.startsWith("C-"))
                aus.push(_jsx("a", { href: `#/call/${id}`, children: id }, k));
            else {
                const n = b ? b.nummer(id) : 0;
                const vor = aus[aus.length - 1];
                if (typeof vor === "string")
                    aus[aus.length - 1] = vor.replace(/\s+$/, "");
                aus.push(_jsx("button", { type: "button", class: "beleg", onClick: () => oeffnen(id), "aria-label": `Quelle ${n}`, children: n || "Q" }, k));
            }
        }
        rest = rest.slice(m.index + t.length);
    }
    return aus;
}
export function Text({ text, belege, oeffnen, klasse = "lese" }) {
    const bloecke = (text || "").replace(/\r/g, "").split(/\n{2,}/);
    return (_jsx("div", { class: klasse, children: bloecke.map((b, i) => {
            const zeilen = b.split("\n");
            if (zeilen.every((z) => /^\s*[-•]\s+/.test(z))) {
                return _jsx("ul", { children: zeilen.map((z, j) => _jsx("li", { children: inline(z.replace(/^\s*[-•]\s+/, ""), belege, oeffnen, `${i}-${j}`) }, j)) }, i);
            }
            return _jsx("p", { children: zeilen.flatMap((z, j) => j ? [_jsx("br", {}, `br${j}`), ...inline(z, belege, oeffnen, `${i}-${j}`)] : inline(z, belege, oeffnen, `${i}-${j}`)) }, i);
        }) }));
}
/** Text ohne Belegmarken (für Vorschauen und Vorleser). */
export function ohneMarken(t) {
    return (t || "").replace(MARKE, "").replace(/\*\*?/g, "").replace(/\s+([.,;:])/g, "$1").trim();
}
