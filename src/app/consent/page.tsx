"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { setConsent } from "@/lib/session";

export default function Consent() {
  const [ok, setOk] = useState(false);
  const router = useRouter();

  function begin() {
    if (!ok) return;
    setConsent();
    router.push("/assess");
  }

  return (
    <>
      <h1>Before you start</h1>
      <div className="card">
        <p>
          Your answers reveal your <strong>philosophical, moral, and religious leanings</strong>.
          Under data-protection law (GDPR Article 9) that counts as <em>special-category</em> data,
          so we ask for your explicit consent.
        </p>
        <ul className="muted">
          <li>In this scaffold, answers stay in your browser only (nothing is sent to a server).</li>
          <li>A real deployment records this consent, minimizes and expires stored answers, and keeps
            results private unless you choose to share them.</li>
          <li>This is a mirror for reflection, not a diagnosis.</li>
        </ul>
        <label style={{ display: "flex", gap: ".6rem", alignItems: "flex-start", marginTop: ".5rem" }}>
          <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
          <span>I understand and consent to my responses being processed to generate my worldview profile.</span>
        </label>
      </div>
      <button className="btn" disabled={!ok} onClick={begin}>Start the questions</button>
    </>
  );
}
