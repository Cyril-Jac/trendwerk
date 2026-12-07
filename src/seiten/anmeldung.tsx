// Anmeldung: gleiches Konto wie das Cockpit. Passwort (Schlüsselbund füllt aus) oder Code aufs Handy (ntfy «Cockpit-Code»).
import { useState } from "preact/hooks";
import { CFG, client } from "../daten.js";

export function Anmeldung({ fertig, meldung }: { fertig: () => void; meldung?: string }) {
  const [modus, setModus] = useState<"passwort" | "code">("passwort");
  const [mail, setMail] = useState(() => { try { return localStorage.getItem("tw3-email") || ""; } catch { return ""; } });
  const [pw, setPw] = useState("");
  const [code, setCode] = useState("");
  const [schritt, setSchritt] = useState(1);
  const [fehler, setFehler] = useState(meldung || "");
  const [laeuft, setLaeuft] = useState(false);
  const merken = (m: string) => { try { localStorage.setItem("tw3-email", m); } catch { /* egal */ } };

  const mitPasswort = async (e: Event) => {
    e.preventDefault(); setFehler("");
    if (!mail || !pw) { setFehler("Bitte E-Mail und Passwort eintragen."); return; }
    setLaeuft(true);
    const { error } = await client().auth.signInWithPassword({ email: mail.trim(), password: pw });
    setLaeuft(false);
    if (error) { setFehler(/invalid/i.test(error.message) ? "E-Mail oder Passwort stimmt nicht." : error.message); return; }
    merken(mail.trim()); fertig();
  };
  const codeSchicken = async () => {
    setLaeuft(true); setFehler("");
    try {
      const r = await fetch(`${CFG.url}/functions/v1/cockpit/login-code`, { method: "POST", headers: { "Content-Type": "application/json", apikey: CFG.key } });
      const j = await r.json();
      if (!j.ok) throw new Error(j.fehler || "Der Code konnte nicht geschickt werden.");
      setMail(j.email); merken(j.email); setSchritt(2);
    } catch (x) { setFehler((x as Error).message); } finally { setLaeuft(false); }
  };
  const codePruefen = async (wert = code) => {
    const c = wert.replace(/\D/g, "");
    if (c.length !== 6) { setFehler("Bitte sechs Ziffern."); return; }
    setLaeuft(true);
    let { error } = await client().auth.verifyOtp({ email: mail, token: c, type: "email" });
    if (error) ({ error } = await client().auth.verifyOtp({ email: mail, token: c, type: "magiclink" }));
    setLaeuft(false);
    if (error) { setFehler("Der Code stimmt nicht oder ist abgelaufen."); return; }
    fertig();
  };
  return (
    <main class="anmeldung" id="inhalt">
      <div class="karte">
        <h1>Trendwerk</h1>
        {modus === "passwort" ? (
          <form onSubmit={mitPasswort} style="display:grid;gap:12px" autoComplete="on">
            <p class="meta" style="margin:0">Gleiches Konto wie im Cockpit. Auf dem iPhone füllt der Schlüsselbund alles aus.</p>
            <label class="feld">E-Mail<input type="email" name="email" autoComplete="username" value={mail} onInput={(e) => setMail((e.target as HTMLInputElement).value)} /></label>
            <label class="feld">Passwort<input type="password" name="password" autoComplete="current-password" value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} /></label>
            <button class="knopf" type="submit" disabled={laeuft}>Anmelden</button>
            <button type="button" class="knopf leise" onClick={() => { setModus("code"); setFehler(""); }}>Code aufs Handy</button>
          </form>
        ) : (
          <div style="display:grid;gap:12px">
            <p class="meta" style="margin:0">Der Code kommt als Push aufs Handy und heisst dort «Cockpit-Code». Er gilt auch hier.</p>
            {schritt === 1 ? <button class="knopf" onClick={codeSchicken} disabled={laeuft}>Code schicken</button> : (
              <>
                <label class="feld">Code<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
                  onInput={(e) => { const v = (e.target as HTMLInputElement).value; setCode(v); if (v.replace(/\D/g, "").length === 6) codePruefen(v); }} /></label>
                <button class="knopf" onClick={() => codePruefen()} disabled={laeuft}>Anmelden</button>
              </>
            )}
            <button type="button" class="knopf leise" onClick={() => { setModus("passwort"); setFehler(""); }}>Mit Passwort anmelden</button>
          </div>
        )}
        <p class="fehler-text" role="alert">{fehler}</p>
        <p class="meta" style="margin:0">Privat. Du bleibst danach angemeldet.</p>
      </div>
    </main>
  );
}
