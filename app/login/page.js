/**
 * app/login/page.js
 * ------------------------------------------------------------
 * Ek dabba, ek password. Bas.
 * Code sahi hua to cookie lag jaati hai aur dashboard khul jaata hai.
 */

'use client';

import { useState } from 'react';

export default function Login() {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await fetch('/api/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Login fail');

      // Cookie lag gayi — jahan jaana tha wahan bhejo
      const next = new URLSearchParams(window.location.search).get('next');
      window.location.href = next && next.startsWith('/') ? next : '/';
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  }

  return (
    <main className="gate">
      <div className="panel">
        <div className="brand" style={{ marginBottom: 18 }}>
          <div className="mark" aria-hidden="true">व</div>
          <div>
            <div className="brand-name" style={{ fontSize: 17 }}>Vaani</div>
            <div className="brand-sub" style={{ display: 'block' }}>Access code daalo</div>
          </div>
        </div>

        {err && <div className="note bad">{err}</div>}

        <form onSubmit={submit}>
          <label className="field">
            <span>Access code</span>
            <input
              type="password"
              value={code}
              autoFocus
              onChange={(e) => setCode(e.target.value)}
              placeholder="••••••••"
            />
          </label>
          <button className="btn navy wide" type="submit" disabled={busy || !code.trim()}>
            {busy ? 'check kar raha hoon…' : 'Kholo'}
          </button>
        </form>

        <p className="field-note" style={{ margin: '16px 0 0' }}>
          Ye code aapne khud <code>.env.local</code> ke <code>APP_ACCESS_CODE</code> me rakha hai.
          Bhool gaye? Wahi file kholo. Taala isliye hai ki koi aur aapka Groq free quota na jala de.
        </p>
      </div>
    </main>
  );
}
