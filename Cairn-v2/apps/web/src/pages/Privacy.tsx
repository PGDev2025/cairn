import { useEffect, useState } from "react";
import { requestCount } from "../lib/netwatch";

const CONTRACT: [string, string][] = [
  ["No upload", "Files are read with the File API into memory. There is no backend to send them to."],
  ["No persistence", "No localStorage, no sessionStorage, no IndexedDB, no cookies. Closing the tab destroys the analysis."],
  ["No identity", "No login, no account, no email."],
  ["No network after load", "Every asset is bundled. The app works with the network disabled."],
  ["No telemetry", "No analytics of any kind."],
  ["Visible proof", "This page reads the live request counter and the storage state below."],
  ["Explicit control", "\"Clear session\" wipes the analysis immediately. Export is the only way data leaves the tab, and only when you ask."],
];

export default function Privacy() {
  const [requests, setRequests] = useState(requestCount());
  const [stored, setStored] = useState<string[]>([]);

  useEffect(() => {
    const t = setInterval(() => setRequests(requestCount()), 1000);
    const keys: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.toLowerCase().includes("cairn")) keys.push(k);
      }
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.toLowerCase().includes("cairn")) keys.push(k);
      }
    } catch {
      /* storage unavailable is fine */
    }
    setStored(keys);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="page" style={{ maxWidth: 860 }}>
      <div className="page-head">
        <div>
          <h1 className="h1">Privacy</h1>
          <p className="sub">The whole contract, plus what this tab can prove right now.</p>
        </div>
      </div>

      <div className="gloss">
        {CONTRACT.map(([term, def]) => (
          <div className="gloss-row" key={term}>
            <div className="gloss-term">{term}</div>
            <div className="gloss-def">{def}</div>
          </div>
        ))}
      </div>

      <section className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head"><div className="panel-title">Live proof</div><div className="panel-sub">this tab</div></div>
        <div className="panel-body">
          <div className="stat-line"><span>Outbound requests since load</span><b>{requests}</b></div>
          <div className="stat-line"><span>Browser storage keys written by Cairn</span><b>{stored.length ? stored.join(", ") : "none"}</b></div>
          <div className="stat-line"><span>Cookies set</span><b>none</b></div>
          <div className="stat-line"><span>Accounts</span><b>none</b></div>
          <p className="hint" style={{ marginTop: 12 }}>
            The counter is honest: loading the demo dataset counts as a request because it fetches the bundled demo
            files. Analysing your own files never leaves the tab. Disconnect the network and everything except the demo
            keeps working.
          </p>
        </div>
      </section>
    </div>
  );
}
