/**
 * app/components/CallPanel.js
 * ------------------------------------------------------------
 * Call ka screen: live patti, call register (transcript), buttons,
 * aur call ke baad AI ne jo lead nikala wo sheet.
 *
 * Isme koi logic nahi hai — call ka poora kaam useVaaniCall hook karta hai
 * (wo page.js me rehta hai, taaki tab badalne pe call na kate).
 */

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { checkSupport, STATES } from '../../lib/voice.js';

/** Har state ka seedha matlab — client ko padh ke turant samajh aana chahiye */
const LINE = {
  [STATES.IDLE]: { title: 'Call band hai', sub: 'Left me business aur language chuno, phir call shuru karo' },
  [STATES.LISTENING]: { title: 'Sun raha hoon', sub: 'Boliye — ruk jaao to jawab aayega' },
  [STATES.THINKING]: { title: 'Jawab bana raha hoon', sub: 'Groq se aa raha hai' },
  [STATES.SPEAKING]: { title: 'Bol raha hoon', sub: 'Beech me bol do to ruk jaayega' },
};

function mmss(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function CallPanel({ call, settings, business }) {
  const [typed, setTyped] = useState('');
  const [support, setSupport] = useState(null);
  const scrollRef = useRef(null);

  // Browser support sirf client pe pata chalta hai
  useEffect(() => { setSupport(checkSupport()); }, []);

  // Naya message aaye to neeche scroll
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [call.messages, call.partial]);

  const line = LINE[call.state] || LINE[STATES.IDLE];

  const micWarning = useMemo(() => {
    if (!support) return '';
    if (settings.useWhisper && !support.recorder) return 'Yeh browser recording support nahi karta — Whisper mode band karo.';
    if (!settings.useWhisper && !support.webSpeech) return 'Is browser me Web Speech nahi hai. Chrome/Edge kholo, ya settings me "Better Hindi (Whisper)" on karo.';
    if (!support.tts) return 'Is browser me text-to-speech nahi hai — agent ki awaaz nahi aayegi (text phir bhi dikhega).';
    return '';
  }, [support, settings.useWhisper]);

  function submitTyped(e) {
    e.preventDefault();
    const t = typed.trim();
    if (!t) return;
    setTyped('');
    call.sendText(t);
  }

  const v = call.voiceInfo;

  return (
    <div className="panel">
      <div className={`callbar ${call.live ? 'live' : ''}`}>
        <span className={`dot ${call.state}`} />
        <div className="callbar-text">
          <b>{line.title}</b>
          <small>{line.sub}</small>
        </div>
        <div className="callbar-meta">
          {v && <span className="chip">{v.sarvam ? 'Sarvam awaaz' : v.quality}</span>}
          {call.live && <span className="timer">{mmss(call.elapsed)}</span>}
        </div>
      </div>

      {micWarning && <div className="note bad">{micWarning}</div>}
      {call.error && <div className="note bad">{call.error}</div>}
      {call.saveNote && <div className="note good">{call.saveNote}</div>}
      {v?.tip && <div className="note warn">{v.tip}</div>}

      <div className="ledger">
        <div className="ledger-scroll" ref={scrollRef} role="log" aria-live="polite">
          {call.messages.length === 0 && !call.partial && (
            <div className="blank">
              <b>Headphones lagao — ye optional nahi hai.</b> Speaker pe agent apni hi awaaz
              sun leta hai aur khud se baat karne lagta hai.
              <ol>
                <li>Left me business, language aur call ka type chuno.</li>
                <li>“Call shuru karo” dabao — agent pehle bolega.</li>
                <li>Normal baat karo. Aap rukoge, tab jawab aayega.</li>
              </ol>
            </div>
          )}

          {call.messages.map((m, i) => (
            <div key={i} className={`turn ${m.role === 'user' ? 'customer' : 'agent'}`}>
              <div className="turn-who">{m.role === 'user' ? 'Customer' : business.agentName}</div>
              <div className="turn-words">{m.content}</div>
            </div>
          ))}

          {call.partial && (
            <div className="turn partial">
              <div className="turn-who">Customer</div>
              <div className="turn-words">{call.partial}</div>
            </div>
          )}
        </div>
      </div>

      {/* Mic na chale, ya shor ho — to type karke bhi baat kar sakte ho */}
      <form onSubmit={submitTyped} className="compose">
        <input
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Mic ke bina test: yahan likh ke bhejo"
          aria-label="Type karke bhejo"
        />
        <button className="btn" type="submit" disabled={!typed.trim()}>Bhejo</button>
      </form>

      <div className="btn-row">
        {!call.live ? (
          <button className="btn dial" onClick={call.start}>Call shuru karo</button>
        ) : (
          <button className="btn stop" onClick={() => call.stop({ save: true })}>
            Call khatam karo — lead save
          </button>
        )}

        {call.live && call.speaking && (
          <button className="btn quiet" onClick={call.hush}>Chup karao</button>
        )}
        {call.live && (
          <button className="btn quiet" onClick={() => call.stop({ save: false })}>
            Cut karo, save nahi
          </button>
        )}
        {!call.live && call.messages.length > 0 && (
          <button className="btn quiet" onClick={call.clear}>Transcript saaf karo</button>
        )}
        {call.saving && <span className="muted push">lead nikaal raha hoon…</span>}
      </div>

      {call.lead && <LeadSheet lead={call.lead} />}
    </div>
  );
}

/** Call ke baad AI ne transcript se jo nikala — wahi yahan */
function LeadSheet({ lead }) {
  const rows = [
    ['Naam', lead.name],
    ['Phone', lead.phone],
    ['Email', lead.email],
    ['Business', lead.business_name],
    ['Zaroorat', lead.need],
    ['Budget', lead.budget],
    ['Agla step', lead.next_step],
    ['Follow-up', lead.follow_up_at],
    ['Insaan chahiye?', lead.handoff_to_human ? 'Haan — aap khud call karo' : 'Nahi'],
    ['Summary', lead.summary],
    ['Objections', Array.isArray(lead.objections) && lead.objections.length ? lead.objections.join(', ') : ''],
  ].filter(([, val]) => val !== null && val !== undefined && val !== '');

  return (
    <div className="sheet" style={{ marginTop: 16 }}>
      <div className="sheet-head">
        Call ka nateeja
        <span className="spacer" />
        <span className={`badge ${lead.interest || 'cold'}`}>{lead.interest || 'cold'}</span>
      </div>
      {rows.map(([k, val]) => (
        <div className="sheet-row" key={k}><span>{k}</span><span>{String(val)}</span></div>
      ))}
    </div>
  );
}
