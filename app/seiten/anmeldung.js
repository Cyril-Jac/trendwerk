import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
// Anmeldung: gleiches Konto wie das Cockpit. Passwort (Schlüsselbund füllt aus) oder Code aufs Handy (ntfy «Cockpit-Code»).
import { useState } from "preact/hooks";
import { CFG, client } from "../daten.js";
export function Anmeldung({ fertig, meldung }) {
    const [modus, setModus] = useState("passwort");
    const [mail, setMail] = useState(() => { try {
        return localStorage.getItem("tw3-email") || "";
    }
    catch {
        return "";
    } });
    const [pw, setPw] = useState("");
    const [code, setCode] = useState("");
    const [schritt, setSchritt] = useState(1);
    const [fehler, setFehler] = useState(meldung || "");
    const [laeuft, setLaeuft] = useState(false);
    const merken = (m) => { try {
        localStorage.setItem("tw3-email", m);
    }
    catch { /* egal */ } };
    const mitPasswort = async (e) => {
        e.preventDefault();
        setFehler("");
        if (!mail || !pw) {
            setFehler("Bitte E-Mail und Passwort eintragen.");
            return;
        }
        setLaeuft(true);
        const { error } = await client().auth.signInWithPassword({ email: mail.trim(), password: pw });
        setLaeuft(false);
        if (error) {
            setFehler(/invalid/i.test(error.message) ? "E-Mail oder Passwort stimmt nicht." : error.message);
            return;
        }
        merken(mail.trim());
        fertig();
    };
    const codeSchicken = async () => {
        setLaeuft(true);
        setFehler("");
        try {
            const r = await fetch(`${CFG.url}/functions/v1/cockpit/login-code`, { method: "POST", headers: { "Content-Type": "application/json", apikey: CFG.key } });
            const j = await r.json();
            if (!j.ok)
                throw new Error(j.fehler || "Der Code konnte nicht geschickt werden.");
            setMail(j.email);
            merken(j.email);
            setSchritt(2);
        }
        catch (x) {
            setFehler(x.message);
        }
        finally {
            setLaeuft(false);
        }
    };
    const codePruefen = async (wert = code) => {
        const c = wert.replace(/\D/g, "");
        if (c.length !== 6) {
            setFehler("Bitte sechs Ziffern.");
            return;
        }
        setLaeuft(true);
        let { error } = await client().auth.verifyOtp({ email: mail, token: c, type: "email" });
        if (error)
            ({ error } = await client().auth.verifyOtp({ email: mail, token: c, type: "magiclink" }));
        setLaeuft(false);
        if (error) {
            setFehler("Der Code stimmt nicht oder ist abgelaufen.");
            return;
        }
        fertig();
    };
    return (_jsx("main", { class: "anmeldung", id: "inhalt", children: _jsxs("div", { class: "karte", children: [_jsx("h1", { children: "Trendwerk" }), modus === "passwort" ? (_jsxs("form", { onSubmit: mitPasswort, style: "display:grid;gap:12px", autoComplete: "on", children: [_jsx("p", { class: "meta", style: "margin:0", children: "Gleiches Konto wie im Cockpit. Auf dem iPhone f\u00FCllt der Schl\u00FCsselbund alles aus." }), _jsxs("label", { class: "feld", children: ["E-Mail", _jsx("input", { type: "email", name: "email", autoComplete: "username", value: mail, onInput: (e) => setMail(e.target.value) })] }), _jsxs("label", { class: "feld", children: ["Passwort", _jsx("input", { type: "password", name: "password", autoComplete: "current-password", value: pw, onInput: (e) => setPw(e.target.value) })] }), _jsx("button", { class: "knopf", type: "submit", disabled: laeuft, children: "Anmelden" }), _jsx("button", { type: "button", class: "knopf leise", onClick: () => { setModus("code"); setFehler(""); }, children: "Code aufs Handy" })] })) : (_jsxs("div", { style: "display:grid;gap:12px", children: [_jsx("p", { class: "meta", style: "margin:0", children: "Der Code kommt als Push aufs Handy und heisst dort \u00ABCockpit-Code\u00BB. Er gilt auch hier." }), schritt === 1 ? _jsx("button", { class: "knopf", onClick: codeSchicken, disabled: laeuft, children: "Code schicken" }) : (_jsxs(_Fragment, { children: [_jsxs("label", { class: "feld", children: ["Code", _jsx("input", { inputMode: "numeric", autoComplete: "one-time-code", maxLength: 6, value: code, onInput: (e) => { const v = e.target.value; setCode(v); if (v.replace(/\D/g, "").length === 6)
                                                codePruefen(v); } })] }), _jsx("button", { class: "knopf", onClick: () => codePruefen(), disabled: laeuft, children: "Anmelden" })] })), _jsx("button", { type: "button", class: "knopf leise", onClick: () => { setModus("passwort"); setFehler(""); }, children: "Mit Passwort anmelden" })] })), _jsx("p", { class: "fehler-text", role: "alert", children: fehler }), _jsx("p", { class: "meta", style: "margin:0", children: "Privat. Du bleibst danach angemeldet." })] }) }));
}
