import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
// «Frag die Auskunft»: Fragen zu einer Ausgabe, einem Call oder allgemein. Die Auskunft ist eine eigene Instanz,
// liest Zeitung und Faktenbank und schreibt nie an die Redaktion. Antworten kommen mit der nächsten Auskunftsrunde.
import { useEffect, useRef, useState } from "preact/hooks";
import { useApp } from "../kontext.js";
import { frageStellen } from "../daten.js";
import { jetzt, wann } from "../format.js";
import { Blatt, Zeichen } from "../ui.js";
const RUNDEN = [[7, 41], [12, 41], [18, 41], [21, 41]];
export function naechsteRunde(zeitpunkt = jetzt()) {
    const zh = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit", hour12: false }).format(zeitpunkt).split(":").map(Number);
    const min = zh[0] * 60 + zh[1];
    const r = RUNDEN.find(([h, m]) => h * 60 + m > min);
    return r ? `heute um ${r[0]}:${String(r[1]).padStart(2, "0")}` : "morgen um 7:41";
}
export function Chat({ b, zu }) {
    const { daten, setzeDaten } = useApp();
    const [text, setText] = useState("");
    const [fehler, setFehler] = useState("");
    const [sendet, setSendet] = useState(false);
    const ende = useRef(null);
    const verlauf = daten.fragen.filter((f) => f.bezug_art === b.art && (f.bezug_id || null) === (b.id || null));
    useEffect(() => { ende.current?.scrollIntoView({ block: "end" }); }, [verlauf.length]);
    const senden = async (e) => {
        e.preventDefault();
        const t = text.trim();
        if (t.length < 2)
            return;
        setSendet(true);
        setFehler("");
        try {
            const f = await frageStellen(b.art, b.id, t);
            setzeDaten((d) => ({ ...d, fragen: [...d.fragen, f] }));
            setText("");
        }
        catch (x) {
            setFehler(`Nicht gesendet: ${x.message}`);
        }
        finally {
            setSendet(false);
        }
    };
    const offen = verlauf.some((f) => f.status === "offen");
    return (_jsxs(Blatt, { titel: `Frage: ${b.titel}`, zu: zu, children: [_jsx("p", { class: "meta", style: "margin-top:0", children: "Die Auskunft kennt die Zeitung und die Faktenbank, nicht dein Depot. Was du hier fragst, erf\u00E4hrt die Redaktion nicht." }), _jsxs("div", { class: "verlauf", "aria-live": "polite", children: [verlauf.map((f) => (_jsxs("div", { style: "display:contents", children: [_jsxs("div", { class: "blase frage", children: [f.frage, _jsx("div", { class: "meta", children: wann(f.gestellt_at) })] }), f.status === "beantwortet" && f.antwort && (_jsxs("div", { class: "blase antwort", children: [_jsx("div", { class: "lese", style: "font-size:1rem", children: f.antwort.split(/\n{2,}/).map((p, i) => _jsx("p", { style: "margin:0 0 0.6em", children: p }, i)) }), f.quellen.length > 0 && _jsxs("div", { class: "meta", children: ["Quellen: ", f.quellen.map((q, i) => _jsxs("span", { children: [i ? ", " : "", _jsx("a", { href: q.url, target: "_blank", rel: "noopener noreferrer", children: q.titel || new URL(q.url).hostname })] }, i))] }), _jsx("div", { class: "meta", children: wann(f.beantwortet_at) })] })), f.status === "fehler" && _jsx("div", { class: "blase antwort", children: _jsxs("span", { class: "meta", children: ["Keine Antwort m\u00F6glich: ", f.antwort] }) })] }, f.id))), !verlauf.length && _jsx("p", { class: "meta", children: "Noch keine Fragen hierzu." }), _jsx("div", { ref: ende })] }), offen && _jsxs("p", { class: "meta", role: "status", children: ["Die Antwort kommt mit der n\u00E4chsten Auskunftsrunde, ", naechsteRunde(), "."] }), _jsxs("form", { onSubmit: senden, style: "display:grid;gap:8px", children: [_jsxs("label", { class: "feld", children: [_jsx("span", { class: "unsichtbar", children: "Deine Frage" }), _jsx("textarea", { value: text, maxLength: 4000, placeholder: "Zum Beispiel: Was m\u00FCsste passieren, damit der Call scheitert?", onInput: (e) => setText(e.target.value) })] }), _jsxs("button", { class: "knopf", type: "submit", disabled: sendet || text.trim().length < 2, style: "justify-self:end", children: [_jsx(Zeichen, { n: "senden" }), "Senden"] })] }), fehler && _jsx("p", { class: "fehler-text", role: "alert", children: fehler })] }));
}
