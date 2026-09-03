/**
 * app/components/SetupPanel.js
 * ------------------------------------------------------------
 * "Help" tab — jo cheez aap bhool sakte ho wo yahan likhi hai.
 * Ye SETUP-GUIDE.md ka chhota version hai, app ke andar hi.
 */

'use client';

import { useEffect, useState } from 'react';

export default function SetupPanel() {
  const [health, setHealth] = useState(null);
  const [tel, setTel] = useState(null);
  const [gate, setGate] = useState(null);
  const [tts, setTts] = useState(null);
  
  // Phone call state
  const [phoneToCall, setPhoneToCall] = useState('');
  const [callingStatus, setCallingStatus] = useState('');

  useEffect(() => {
    fetch('/api/chat').then((r) => r.json()).then(setHealth).catch(() => setHealth({ error: true }));
    fetch('/api/telephony').then((r) => r.json()).then(setTel).catch(() => setTel(null));
    fetch('/api/gate').then((r) => r.json()).then(setGate).catch(() => setGate(null));
    fetch('/api/tts').then((r) => r.json()).then(setTts).catch(() => setTts(null));
  }, []);

  const GATE_TEXT = {
    locked: 'access code laga hua hai',
    open_no_code: 'khula hai — APP_ACCESS_CODE set nahi',
    open_public_demo: 'khula hai — ALLOW_PUBLIC_DEMO=true',
  };

  async function handleTestCall(e) {
    e.preventDefault();
    if (!phoneToCall) return;
    setCallingStatus('Calling...');
    try {
      const res = await fetch('/api/telephony', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: phoneToCall })
      });
      const data = await res.json();
      if (res.ok) {
        setCallingStatus(`Ring ja rahi hai! (Call ID: ${data.callId || 'unknown'})`);
      } else {
        setCallingStatus(`Error: ${data.error}`);
      }
    } catch (err) {
      setCallingStatus(`Error: ${err.message}`);
    }
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Setup aur zaroori baatein</h2>
        <p>Jo cheez aap bhool sakte ho, wo yahan likhi hai</p>
        {gate?.locked && (
          <div className="panel-actions">
            <button
              className="btn sm quiet"
              onClick={async () => {
                await fetch('/api/gate', { method: 'DELETE' });
                window.location.href = '/login';
              }}
            >
              Logout
            </button>
          </div>
        )}
      </div>

      <div className="sheet">
        <div className="sheet-row">
          <span>Groq key — agent ka dimaag</span>
          <span>{health === null ? 'check kar raha hoon…' : health.configured ? 'lagi hui hai' : 'nahi lagi'}</span>
        </div>
        <div className="sheet-row"><span>Model</span><span>{health?.model || '—'}</span></div>
        <div className="sheet-row">
          <span>Awaaz</span>
          <span>
            {tts === null ? '…' : tts.configured ? 'Sarvam (natural Indian)' : 'browser ki free awaaz'}
          </span>
        </div>
        <div className="sheet-row">
          <span>Asli phone calls</span>
          <span>
            {tel?.provider && tel.provider !== 'browser'
              ? `${tel.provider} — ${tel.ready ? 'ready' : 'adhoora'}`
              : 'band, browser demo mode'}
          </span>
        </div>
        
        {tel?.canPlaceCalls && (
          <div className="sheet-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
            <strong>Test Call Lagao (Plivo se)</strong>
            <form onSubmit={handleTestCall} style={{ display: 'flex', gap: '8px', width: '100%' }}>
              <input 
                type="text" 
                placeholder="Phone number (+91...)" 
                value={phoneToCall} 
                onChange={e => setPhoneToCall(e.target.value)} 
                style={{ flex: 1 }}
              />
              <button type="submit" className="btn sm" disabled={!phoneToCall || callingStatus === 'Calling...'}>
                Call
              </button>
            </form>
            {callingStatus && <span className={callingStatus.startsWith('Error') ? 'muted bad' : 'muted good'}>{callingStatus}</span>}
          </div>
        )}
        <div className="sheet-row">
          <span>Dashboard ka taala</span>
          <span>{gate === null ? '…' : GATE_TEXT[gate.mode] || '—'}</span>
        </div>
      </div>

      {gate && !gate.locked && (
        <div className="note bad">
          <span>
            <b>App khula pada hai.</b> Deploy karne se pehle <code>.env.local</code> me{' '}
            <code>APP_ACCESS_CODE</code> daalo aur <code>ALLOW_PUBLIC_DEMO=false</code> rakho —
            warna URL jaanne wala koi bhi aapka Groq free quota jala sakta hai.
          </span>
        </div>
      )}

      {health && !health.configured && (
        <div className="note bad">
          <span>
            <b>Groq key nahi lagi</b> — agent bol nahi payega. <code>.env.local</code> me{' '}
            <code>GROQ_API_KEY=...</code> daalo aur server restart karo.
          </span>
        </div>
      )}

      <div className="prose">
        <div className="sect">Pehli baar chalane ke 4 step</div>
        <ol>
          <li><a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">console.groq.com/keys</a> se free API key banao (card nahi maangta).</li>
          <li>Project me <code>.env.example</code> ko copy karke <code>.env.local</code> banao, key paste karo.</li>
          <li><code>npm install</code> phir <code>npm run dev</code> chalao.</li>
          <li><b>Headphones lagao</b> — phir Call tab me “Call shuru karo”.</li>
        </ol>

        <div className="sect">Awaaz robot jaisi lag rahi hai?</div>
        <ol>
          <li><b>Chrome ki jagah Edge me kholo.</b> Edge me Microsoft ki “Natural” Hindi awaaz milti hai — farq turant sunai deta hai.</li>
          <li>Windows me: Settings › Time &amp; language › Speech › <b>Add voices</b> › Hindi. Ek baar download, phir hamesha.</li>
          <li>Sabse natural chahiye to <code>SARVAM_API_KEY</code> daalo (~₹30 / 10,000 akshar). Key na ho to app browser ki free awaaz pe chalta rehta hai — kuch toota nahi.</li>
        </ol>
        <p className="muted">
          Call tab me awaaz ka chip dikhta hai — “Sarvam awaaz” ya browser ki quality. Wahi
          batata hai is waqt kaunsi awaaz bol rahi hai.
        </p>

        <div className="sect">Demo dete waqt — client ke saamne</div>
        <p>
          Left dropdown se client ka business type chuno (clinic, restaurant, salon…), language{' '}
          <b>Auto</b> rakho, mode <b>Inbound</b> — aur bolo “apne customer ki tarah baat kar ke
          dekhiye”. Call khatam karo, phir <b>Leads tab</b> kholo aur dikhao ki AI ne khud naam,
          zaroorat aur follow-up nikaal liya. Yahi wo moment hai jahan deal banti hai — feature
          list nahi, ye demo bikta hai.
        </p>

        <div className="sect">Kharcha — saaf saaf</div>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Cheez</th><th>Kya use karte hain</th><th>Mahine ka kharcha</th></tr></thead>
            <tbody>
              <tr><td>Agent ka dimaag (LLM)</td><td>Groq free tier</td><td className="num">₹0</td></tr>
              <tr><td>Sunna (STT)</td><td>Browser + Groq Whisper</td><td className="num">₹0</td></tr>
              <tr><td>Bolna (TTS)</td><td>Browser ki awaaz</td><td className="num">₹0</td></tr>
              <tr><td>Hosting</td><td>Vercel Hobby</td><td className="num">₹0</td></tr>
              <tr><td>Lead storage</td><td>Memory / Firebase free</td><td className="num">₹0</td></tr>
              <tr>
                <td className="cell-main">Browser demo total</td>
                <td>—</td>
                <td className="num"><b>₹0</b></td>
              </tr>
              <tr><td>Asli phone number (India)</td><td>Plivo landline</td><td className="num">~₹200 + GST ≈ ₹236</td></tr>
              <tr><td>Call charge</td><td>outbound</td><td className="num">~₹0.80–1.5/min</td></tr>
              <tr><td>Natural Indian awaaz</td><td>Sarvam TTS (optional)</td><td className="num">~₹30 / 10,000 akshar</td></tr>
            </tbody>
          </table>
        </div>

        <div className="sect">Asli phone calls se pehle — kanoon</div>
        <p>
          India me bina permission commercial/promotional call karna TRAI ke niyam ke under aata hai.
          Iske liye <b>DLT registration</b> (Jio/Airtel/Vi ke portal pe entity + header + template) chahiye,
          aur <b>DND</b> pe registered number pe promotional call karna violation hai — jurmana lag sakta hai.
          AI se call kar rahe ho to shuru me hi <b>batao ki ye AI assistant hai</b>.
        </p>
        <p>
          Isliye safe raasta: <b>browser demo se clients laao</b>, aur asli calling client ke apne
          (consent wale) customers pe, client ke DLT header se karo.
        </p>

        <div className="sect">Vercel pe daalna</div>
        <ol>
          <li>Code GitHub pe push karo, phir Vercel me “Import Project”.</li>
          <li>Vercel &gt; Settings &gt; Environment Variables me <code>GROQ_API_KEY</code> aur <code>APP_ACCESS_CODE</code> daalo.</li>
          <li><code>ALLOW_PUBLIC_DEMO</code> ko <code>false</code> rakho. Sirf demo ke waqt <code>true</code>, baad me wapas <code>false</code>.</li>
          <li>Leads permanent chahiye to <code>FIREBASE_*</code> teen var bhi daalo (private key ke <code>\n</code> ko todna nahi).</li>
        </ol>
      </div>
    </div>
  );
}
