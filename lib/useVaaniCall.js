/**
 * lib/useVaaniCall.js  —  CLIENT ONLY
 * ============================================================
 * Poori call ka orchestrator. UI sirf button dabata hai, asli
 * kaam yahan hota hai:
 *
 *   mic on -> banda bola -> /api/chat (Groq) -> agent bola -> phir mic
 *
 * Aur call khatam hone pe:
 *   transcript -> /api/chat (extract) -> lead JSON -> /api/leads (save)
 *
 * UI ko sirf ye chahiye: state, messages, partial, error — bas.
 * ============================================================
 */

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { STATES, VoiceEngine } from './voice.js';
import { renderGreeting } from './languages.js';

// Itne turn ke baad purani baat bhool jao (free tier ka token bachta hai)
const HISTORY_LIMIT = 40;

export function useVaaniCall(opts = {}) {
  const [state, setState] = useState(STATES.IDLE);
  const [messages, setMessages] = useState([]);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [lead, setLead] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState('');
  // Kaunsi awaaz chuni gayi (naam + quality) — Setup/Call panel isko dikhata hai
  const [voiceInfo, setVoiceInfo] = useState(null);

  const engineRef = useRef(null);
  const msgsRef = useRef([]);        // stale closure se bachne ke liye
  const thinkingRef = useRef(false); // ek waqt me ek hi LLM call
  const startedAtRef = useRef(null);
  const optsRef = useRef(opts);

  // Har render pe latest settings ref me daal do (dropdown badle to turant lagu ho)
  useEffect(() => { optsRef.current = opts; });

  /* ---------- call ka timer (mm:ss) ---------- */
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      setElapsed(startedAtRef.current ? Math.round((Date.now() - startedAtRef.current) / 1000) : 0);
    }, 1000);
    return () => clearInterval(t);
  }, [live]);

  /* ---------- page band ho to mic zaroor chhodo ---------- */
  useEffect(() => {
    return () => {
      if (engineRef.current) {
        try { engineRef.current.stop(); } catch {}
        engineRef.current = null;
      }
    };
  }, []);

  const pushMsg = useCallback((role, content) => {
    const next = [...msgsRef.current, { role, content, at: Date.now() }].slice(-HISTORY_LIMIT);
    msgsRef.current = next;
    setMessages(next);
    return next;
  }, []);

  /** Groq se agla jawab lao (server route ke through — key browser me nahi aati) */
  const askLLM = useCallback(async (history) => {
    const o = optsRef.current;
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'reply',
        businessId: o.business?.id,
        langKey: o.langKey,
        mode: o.mode,
        fast: Boolean(o.fast),
        context: o.context || {},
        messages: history.map((m) => ({ role: m.role, content: m.content })),
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `Chat API error ${res.status}`);
    if (!json.reply) throw new Error('Agent ne khaali jawab diya.');
    return json.reply;
  }, []);

  /**
   * Banda bolna khatam kiya -> yahi function chalta hai.
   * (VoiceEngine isko onUtterance se bulata hai)
   */
  const handleUtterance = useCallback(async (text) => {
    const clean = (text || '').trim();
    if (!clean) return;

    // Agent ka jawab aa raha ho to naya utterance queue nahi karte —
    // warna free tier ka rate limit turant lag jaata hai.
    if (thinkingRef.current) return;
    thinkingRef.current = true;
    setPartial('');
    setError('');

    const history = pushMsg('user', clean);

    try {
      const reply = await askLLM(history);
      pushMsg('assistant', reply);
      const eng = engineRef.current;
      if (eng) {
        await eng.speak(reply);   // bolna khatam hone tak rukta hai
        eng.resume();             // wapas sunne lago
      }
    } catch (err) {
      setError(err.message);
      const eng = engineRef.current;
      if (eng) eng.resume();
    } finally {
      thinkingRef.current = false;
    }
  }, [askLLM, pushMsg]);

  /** Mic band ho / na chale to type karke bhi baat kar sakte ho */
  const sendText = useCallback((text) => {
    handleUtterance(text);
  }, [handleUtterance]);

  /** ---------------- CALL SHURU ---------------- */
  const start = useCallback(async () => {
    if (engineRef.current) return;
    const o = optsRef.current;

    setError(''); setLead(null); setSaveNote(''); setPartial('');
    msgsRef.current = []; setMessages([]);
    startedAtRef.current = Date.now();
    setElapsed(0);

    const engine = new VoiceEngine({
      langKey: o.langKey,
      useWhisper: Boolean(o.useWhisper),
      allowBargeIn: o.allowBargeIn !== false,
      silenceMs: o.silenceMs || 1200,
      // Awaaz natural karne wale settings
      agentName: o.business?.agentName || '',
      useSarvam: o.useSarvam !== false, // key na ho to apne aap browser TTS
      rate: o.rate,
      onState: setState,
      onPartial: setPartial,
      onUtterance: handleUtterance,
      onError: (msg) => setError(msg),
    });
    engineRef.current = engine;
    setLive(true);

    // Pehle mic on karo, phir bolo — tabhi banda greeting ke beech me tok sakta hai
    await engine.start();

    try {
      let opener;
      if (o.mode === 'inbound') {
        // Inbound me pehla jumla fixed hai -> ek LLM call bach gayi (fast + sasta)
        opener = renderGreeting(o.langKey, {
          agentName: o.business?.agentName || 'Riya',
          businessName: o.business?.name || 'hamari team',
        });
      } else {
        // Outbound/reminder me opener prompt se aata hai (permission maangna zaroori hai)
        opener = await askLLM([{ role: 'user', content: '[CALL CONNECTED]' }]);
      }
      pushMsg('assistant', opener);
      await engine.speak(opener);
      // Ab pata chal gaya kaunsi awaaz mili (aur Sarvam on hai ya nahi) — UI ko batao
      setVoiceInfo(engine.getVoiceInfo());
      engine.resume();
    } catch (err) {
      setError(err.message);
      engine.resume();
    }
  }, [askLLM, handleUtterance, pushMsg]);

  /** ---------------- CALL KHATAM (+ lead save) ---------------- */
  const stop = useCallback(async ({ save = true } = {}) => {
    const eng = engineRef.current;
    if (eng) { try { eng.stop(); } catch {} }
    engineRef.current = null;
    thinkingRef.current = false;

    setLive(false);
    setPartial('');
    setState(STATES.IDLE);

    const history = msgsRef.current;
    const durationSec = startedAtRef.current
      ? Math.round((Date.now() - startedAtRef.current) / 1000)
      : null;

    if (!save) return;

    // Bande ne kuch bola hi nahi -> save karne layak kuch nahi
    if (!history.some((m) => m.role === 'user')) {
      setSaveNote('Baat hui hi nahi, isliye koi lead save nahi ki.');
      return;
    }

    const o = optsRef.current;
    setSaving(true);
    try {
      // 1) transcript -> structured lead
      const r1 = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'extract',
          businessId: o.business?.id,
          messages: history.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const j1 = await r1.json().catch(() => ({}));
      if (!r1.ok) throw new Error(j1.error || `Extract fail (${r1.status})`);
      setLead(j1.lead);

      // 2) lead + transcript -> storage (memory ya Firestore)
      const r2 = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lead: j1.lead,
          transcript: history.map((m) => ({ role: m.role, content: m.content })),
          businessId: o.business?.id,
          langKey: o.langKey,
          mode: o.mode,
          durationSec,
        }),
      });
      const j2 = await r2.json().catch(() => ({}));
      if (!r2.ok) throw new Error(j2.error || `Save fail (${r2.status})`);

      setSaveNote(
        j2.persistent
          ? 'Lead Firestore me permanently save ho gaya.'
          : 'Lead save ho gaya — par ye memory mode hai. Zaroori lead CSV export kar lo.'
      );
      if (j2.reminder) {
        setSaveNote((s) => `${s} Follow-up reminder bhi ban gaya.`);
      }
      // Leads/Reminders tab ko refresh karne ke liye
      if (typeof o.onSaved === 'function') o.onSaved();
    } catch (err) {
      setError(`Lead save nahi hua: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }, []);

  /** Agent ko beech me chup karao (manual barge-in button) */
  const hush = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.stopSpeaking();
    eng.resume();
  }, []);

  /** Transcript aur lead card saaf karo (naya demo shuru karne se pehle) */
  const clear = useCallback(() => {
    msgsRef.current = [];
    setMessages([]);
    setPartial('');
    setLead(null);
    setError('');
    setSaveNote('');
    setElapsed(0);
  }, []);

  return {
    // state
    state, messages, partial, error, live, elapsed, lead, saving, saveNote, voiceInfo,
    speaking: state === STATES.SPEAKING,
    thinking: state === STATES.THINKING,
    // actions
    start, stop, sendText, hush, clear, setError,
  };
}
