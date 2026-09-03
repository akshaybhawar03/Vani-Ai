/**
 * lib/voice.js  —  CLIENT SIDE ONLY (browser me chalta hai)
 * ============================================================
 * Vaani ka kaan aur muh. Yeh file hi Rs 0 ka jaadu hai.
 *
 * SUNNA (STT) — do tareeke:
 *   1. Web Speech API  -> browser me built-in, instant, bilkul FREE, koi key nahi.
 *                         Sirf Chrome/Edge. Hindi thodi kamzor.
 *   2. Groq Whisper    -> /api/stt pe jaata hai. Hindi me kaafi better.
 *                         Groq free tier pe hai, isliye yeh bhi Rs 0. 1-2 sec slow.
 *
 * BOLNA (TTS):
 *   Browser ka speechSynthesis — free, offline, har jagah chalta hai.
 *   Awaaz robotic lagti hai. Natural chahiye to Sarvam (~Rs 30 / 10,000 chars).
 *
 * ZAROORI: HEADPHONES lagao. Speaker pe agent apni hi awaaz sun leta hai
 * aur khud se baat karne lagta hai (echo loop). Yeh browser ki limitation hai.
 * ============================================================
 */

import { getLanguage, pickVoice, voiceQuality, guessGenderFromName } from './languages.js';
import { speechify, splitSentences } from './speechify.js';

export const STATES = {
  IDLE: 'idle',
  LISTENING: 'listening',
  THINKING: 'thinking',
  SPEAKING: 'speaking',
};

/** Browser support check — UI isse pata karta hai ki kya dikhana hai */
export function checkSupport() {
  if (typeof window === 'undefined') {
    return { webSpeech: false, tts: false, recorder: false, ready: false };
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const webSpeech = Boolean(SR);
  const tts = Boolean(window.speechSynthesis);
  const recorder =
    Boolean(window.MediaRecorder) && Boolean(navigator.mediaDevices?.getUserMedia);
  return { webSpeech, tts, recorder, ready: (webSpeech || recorder) && tts };
}

/**
 * VoiceEngine
 * -----------
 * Ek hi class jo poora call chalati hai.
 *
 * Callbacks (sab optional):
 *   onState(state)              - UI ka mic indicator badalne ke liye
 *   onPartial(text)             - jo banda abhi bol raha hai (grey text)
 *   onUtterance(text)           - banda bolna khatam kiya -> LLM ko bhejo
 *   onAgentSpeakStart(text)     - agent bolna shuru
 *   onAgentSpeakEnd()           - agent bolna khatam
 *   onError(message)            - kuch gadbad
 *   onInterrupted()             - bande ne agent ko beech me kaata
 */
export class VoiceEngine {
  constructor(opts = {}) {
    this.langKey = opts.langKey || 'hinglish';
    this.useWhisper = Boolean(opts.useWhisper);
    this.allowBargeIn = opts.allowBargeIn !== false;
    // Itni der chup rahe to maan lo baat poori ho gayi
    this.silenceMs = opts.silenceMs || 1200;
    // 1.02 thoda tez tha — 0.98 pe awaaz zyada natural aur samajhne layak lagti hai
    this.rate = opts.rate || 0.98;
    this.pitch = opts.pitch || 1.0;
    // Do sentence ke beech ka saans — yahi cheez "robot" wala feel hatati hai
    this.pauseMs = opts.pauseMs ?? 140;

    // Agent ka naam ladki ka hai to ladki ki awaaz chuno (Riya/Anjali vs Vikram/Rahul)
    this.agentName = opts.agentName || '';
    this.gender = opts.gender || guessGenderFromName(this.agentName) || 'female';

    // Sarvam natural TTS — key ho to apne aap on, na ho to chupchaap browser TTS.
    // 'unknown' -> ek baar poochhenge, 'off' -> dobara try nahi karenge (latency).
    this.useSarvam = opts.useSarvam !== false;
    this.sarvamState = 'unknown';
    this.audioEl = null;

    this._speakId = 0;        // barge-in: purani speech ko orphan karne ke liye
    this._interruptedAt = 0;  // banda beech me bola -> uske shabd na phenko

    this.cb = {
      onState: opts.onState || (() => {}),
      onPartial: opts.onPartial || (() => {}),
      onUtterance: opts.onUtterance || (() => {}),
      onAgentSpeakStart: opts.onAgentSpeakStart || (() => {}),
      onAgentSpeakEnd: opts.onAgentSpeakEnd || (() => {}),
      onError: opts.onError || (() => {}),
      onInterrupted: opts.onInterrupted || (() => {}),
    };

    this.state = STATES.IDLE;
    this.active = false;         // call chal rahi hai ya nahi
    this.recognition = null;
    this.finalBuffer = '';
    this.silenceTimer = null;
    this.currentUtterance = null;

    // Whisper mode ke liye
    this.mediaStream = null;
    this.recorder = null;
    this.chunks = [];
    this.audioCtx = null;
    this.analyser = null;
    this.vadTimer = null;
    this.sawSpeech = false;

    this._voices = [];
    this._loadVoices();
  }

  /* ---------------- internal helpers ---------------- */

  _setState(s) {
    if (this.state === s) return;
    this.state = s;
    this.cb.onState(s);
  }

  /**
   * Browser voices async load hoti hain. Pehli baar getVoices() aksar
   * khaali array deta hai — isliye event pe dobara load karte hain.
   */
  _loadVoices() {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const load = () => {
      const v = window.speechSynthesis.getVoices();
      if (v && v.length) this._voices = v;
    };
    load();
    window.speechSynthesis.onvoiceschanged = load;
    // Kuch browsers me event nahi aata, isliye ek retry bhi
    setTimeout(load, 500);
    setTimeout(load, 1500);
  }
  /* ---------------- BOLNA (TTS) ---------------- */

  /**
   * Agent kuch bole. Promise tab resolve hota hai jab bolna khatam ho
   * (ya banda beech me kaat de).
   *
   * Teen cheezein yahan hoti hain — teeno milkar awaaz "insaan jaisi" karti hain:
   *   1. speechify()  -> "Rs 8,000" ko "aath hazaar rupaye" banata hai
   *   2. Sarvam TTS   -> key ho to natural neural awaaz, warna chupchaap browser
   *   3. chunking     -> ek saans me poora paragraph nahi, sentence by sentence
   */
  async speak(text) {
    if (typeof window === 'undefined' || !text) return;

    const myId = ++this._speakId;
    const spoken = speechify(text, this.langKey);

    this._setState(STATES.SPEAKING);
    this.cb.onAgentSpeakStart(text);

    let done = false;
    if (this.useSarvam && this.sarvamState !== 'off') {
      done = await this._speakSarvam(spoken, myId);
    }
    if (!done && this._speakId === myId) {
      await this._speakBrowser(spoken, myId);
    }

    // Beech me kaat diya gaya ho to end event nahi bhejte (onInterrupted already gaya)
    if (this._speakId === myId) {
      this.currentUtterance = null;
      this.cb.onAgentSpeakEnd();
    }
  }

  /** Natural awaaz — sirf jab SARVAM_API_KEY laga ho. Warna false lautata hai. */
  async _speakSarvam(text, myId) {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, langKey: this.langKey, gender: this.gender, pace: this.rate }),
      });
      const json = await res.json().catch(() => ({}));

      if (!json?.configured || json.ok === false || !json.audios?.length) {
        this.sarvamState = 'off'; // ek baar pata chal gaya — har turn pe poochhna bekaar
        return false;
      }
      this.sarvamState = 'on';

      for (const b64 of json.audios) {
        if (this._speakId !== myId) return true; // kaat diya gaya
        await this._playBase64(b64, json.mime || 'audio/wav');
      }
      return true;
    } catch {
      this.sarvamState = 'off';
      return false;
    }
  }

  _playBase64(b64, mime) {
    return new Promise((resolve) => {
      try {
        const audio = new Audio(`data:${mime};base64,${b64}`);
        this.audioEl = audio;
        audio.onended = resolve;
        audio.onerror = resolve;
        const p = audio.play();
        if (p && p.catch) p.catch(() => resolve());
      } catch {
        resolve();
      }
    });
  }

  /** Free browser awaaz — par sentence by sentence, beech me chhota saans */
  async _speakBrowser(text, myId) {
    const synth = window.speechSynthesis;
    if (!synth) return;

    synth.cancel();
    // Chrome ka purana bug: cancel ke turant baad speak() kabhi fire hi nahi hota
    await this._wait(70);

    const lang = getLanguage(this.langKey);
    const voice = pickVoice(this._voices, lang.ttsLang, { gender: this.gender });
    const chunks = splitSentences(text);

    for (let i = 0; i < chunks.length; i++) {
      if (this._speakId !== myId) return;
      await this._speakChunk(chunks[i], voice, lang.ttsLang, myId);
      if (i < chunks.length - 1 && this._speakId === myId) await this._wait(this.pauseMs);
    }
  }

  _speakChunk(text, voice, ttsLang, myId) {
    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = ttsLang || 'en-IN';
      if (voice) u.voice = voice;

      // Sawaal ko halka upar ke sur me — bilkul flat awaaz hi robot jaisi lagti hai
      const isQuestion = /\?\s*$/.test(text);
      u.rate = this.rate;
      u.pitch = this.pitch + (isQuestion ? 0.07 : 0);
      u.volume = 1;

      let done = false;
      let keepAlive = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (keepAlive) clearInterval(keepAlive);
        resolve();
      };
      u.onend = finish;
      u.onerror = finish;

      this.currentUtterance = u;
      synth.speak(u);

      // Chrome lambe text pe beech me chup ho jaata hai — pause/resume se chalta rehta hai
      keepAlive = setInterval(() => {
        if (done || this._speakId !== myId) return finish();
        if (synth.speaking) { synth.pause(); synth.resume(); }
      }, 9000);

      // Safety: kabhi onend hi nahi aata. Text ki lambai se upper limit.
      setTimeout(finish, 1500 + text.length * 95);
    });
  }

  _wait(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  /** UI ke liye: kaunsi awaaz mili aur kitni achhi hai (Setup tab isko dikhata hai) */
  getVoiceInfo() {
    const lang = getLanguage(this.langKey);
    const v = pickVoice(this._voices, lang.ttsLang, { gender: this.gender });
    const q = voiceQuality(v);
    return {
      name: v?.name || null,
      lang: v?.lang || lang.ttsLang,
      tier: q.tier,
      quality: q.label,
      sarvam: this.sarvamState === 'on',
      gender: this.gender,
      tip:
        q.tier <= 1
          ? 'Is browser me sirf purani robotic awaaz hai. Microsoft Edge me kholo — wahan "Natural" awaaz milti hai, bahut insaan jaisi.'
          : '',
    };
  }

  /** Agent ko turant chup karao (barge-in ya call end pe) */
  stopSpeaking() {
    this._speakId++; // chal rahi speech ko orphan kar do
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (this.audioEl) {
      try { this.audioEl.pause(); } catch {}
      this.audioEl = null;
    }
    this.currentUtterance = null;
  }

  /* ---------------- SUNNA (STT) ---------------- */

  /**
   * Call shuru karo. Yeh mic on karta hai aur sunna shuru kar deta hai.
   * (getUserMedia ke liye HTTPS ya localhost chahiye — Vercel pe HTTPS
   * automatic hai, isliye theek hai.)
   */
  async start() {
    if (this.active) return;
    this.active = true;
    this.finalBuffer = '';

    if (this.useWhisper) {
      await this._startWhisper();
    } else {
      this._startWebSpeech();
    }
  }

  /** Call band karo — sab kuch saaf karo */
  stop() {
    this.active = false;
    this._clearSilenceTimer();
    this.stopSpeaking();

    if (this.recognition) {
      try { this.recognition.onend = null; this.recognition.stop(); } catch {}
      this.recognition = null;
    }
    if (this.recorder && this.recorder.state !== 'inactive') {
      try { this.recorder.stop(); } catch {}
    }
    this.recorder = null;
    if (this.vadTimer) { clearInterval(this.vadTimer); this.vadTimer = null; }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      try { this.audioCtx.close(); } catch {}
    }
    this.audioCtx = null;
    this._setState(STATES.IDLE);
  }

  /**
   * Agent ka bolna khatam hua -> wapas sunne ke mode me aa jao.
   *
   * Buffer aam taur pe khaali karte hain: agar speaker pe agent ki apni awaaz
   * mic me chali gayi thi, wo kachra yahan saaf ho jaata hai.
   * PAR agar bande ne abhi-abhi beech me toka tha, to uske shabd phenkna galat
   * hai — wahan buffer rakhte hain aur silence timer wapas laga dete hain.
   */
  resume() {
    if (!this.active) return;
    this._clearSilenceTimer();

    const justInterrupted = this._interruptedAt && Date.now() - this._interruptedAt < 2500;
    this._interruptedAt = 0;

    if (justInterrupted && this.finalBuffer.trim()) {
      this._armSilence();
    } else {
      this.finalBuffer = '';
      this.cb.onPartial('');
    }
    this._setState(STATES.LISTENING);
  }

  /**
   * "Push to talk" alternative: agar auto silence-detection theek na chale,
   * UI se manually utterance flush kar sakte hain.
   */
  flush() {
    const text = this.finalBuffer.trim();
    this.finalBuffer = '';
    this._clearSilenceTimer();
    if (text) {
      this._setState(STATES.THINKING);
      this.cb.onUtterance(text);
    }
  }

  _clearSilenceTimer() {
    if (this.silenceTimer) { clearTimeout(this.silenceTimer); this.silenceTimer = null; }
  }

  _armSilence() {
    this._clearSilenceTimer();
    this.silenceTimer = setTimeout(() => this.flush(), this.silenceMs);
  }
  /* ---------- Method 1: Web Speech API (Chrome/Edge, instant, free) ---------- */

  _startWebSpeech() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      this.cb.onError('Yeh browser Web Speech support nahi karta. Chrome/Edge use karo, ya "Better Hindi (Whisper)" on karo.');
      return;
    }
    const lang = getLanguage(this.langKey);
    const rec = new SR();
    rec.lang = lang.sttLang || 'hi-IN';
    rec.continuous = true;       // poora call sunta rahe
    rec.interimResults = true;   // live partial text milta rahe

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0].transcript;
        if (res.isFinal) {
          this.finalBuffer += (this.finalBuffer ? ' ' : '') + txt.trim();
        } else {
          interim += txt;
        }
      }

      // Agent bol raha tha aur banda bol pada = interrupt (barge-in)
      if (this.allowBargeIn && this.state === STATES.SPEAKING && (interim.trim() || this.finalBuffer)) {
        this._interruptedAt = Date.now();
        this.stopSpeaking();
        this.cb.onInterrupted();
      }

      this.cb.onPartial((this.finalBuffer + ' ' + interim).trim());

      if (this.state !== STATES.THINKING) this._setState(STATES.LISTENING);
      this._armSilence();
    };

    rec.onerror = (e) => {
      // "no-speech" aur "aborted" normal hain — ignore
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        this.cb.onError('Microphone permission chahiye. Browser me mic allow karo.');
        return;
      }
      if (e.error === 'network') {
        this.cb.onError('Web Speech ko network chahiye. Whisper mode try karo.');
        return;
      }
      this.cb.onError(`Speech error: ${e.error}`);
    };

    // continuous=true hone par bhi browser kabhi-kabhi apne aap band kar deta
    // hai. Call chal rahi ho to dobara chalu kar do.
    rec.onend = () => {
      if (this.active && this.recognition) {
        try { rec.start(); } catch {}
      }
    };

    this.recognition = rec;
    try {
      rec.start();
      this._setState(STATES.LISTENING);
    } catch (err) {
      this.cb.onError(`Recognition start nahi hua: ${err.message}`);
    }
  }

  /* ---------- Method 2: MediaRecorder + Groq Whisper (har browser, better Hindi) ---------- */

  async _startWhisper() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      this.cb.onError('Yeh browser recording support nahi karta.');
      return;
    }
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      this.cb.onError('Microphone permission chahiye. Browser me mic allow karo.');
      return;
    }

    // Simple energy-based VAD (voice activity detection) —
    // jab awaaz aaye to record karo, chup ho to clip Whisper ko bhejo.
    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const source = this.audioCtx.createMediaStreamSource(this.mediaStream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 512;
    source.connect(this.analyser);
    const data = new Uint8Array(this.analyser.frequencyBinCount);

    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');

    let silenceStart = null;
    this.sawSpeech = false;
    this._setState(STATES.LISTENING);

    const startClip = () => {
      this.chunks = [];
      this.recorder = new MediaRecorder(this.mediaStream, mime ? { mimeType: mime } : undefined);
      this.recorder.ondataavailable = (e) => { if (e.data.size > 0) this.chunks.push(e.data); };
      this.recorder.onstop = () => this._sendClipToWhisper();
      this.recorder.start();
    };
    startClip();

    // Har 100ms me volume check karo
    this.vadTimer = setInterval(() => {
      if (!this.active) return;
      this.analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const avg = sum / data.length;

      const SPEAKING_THRESHOLD = 18; // tune-able
      if (avg > SPEAKING_THRESHOLD) {
        // Awaaz aa rahi hai
        silenceStart = null;
        if (!this.sawSpeech) {
          this.sawSpeech = true;
          // barge-in: agent bol raha tha to chup karao
          if (this.allowBargeIn && this.state === STATES.SPEAKING) {
            this._interruptedAt = Date.now();
            this.stopSpeaking();
            this.cb.onInterrupted();
          }
          if (this.state !== STATES.THINKING) this._setState(STATES.LISTENING);
        }
      } else {
        // Chup hai
        if (this.sawSpeech) {
          if (silenceStart === null) silenceStart = Date.now();
          else if (Date.now() - silenceStart > this.silenceMs) {
            // Banda ruk gaya — clip band karke Whisper ko bhejo
            this.sawSpeech = false;
            silenceStart = null;
            if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
          }
        }
      }
    }, 100);
  }

  async _sendClipToWhisper() {
    if (!this.active) return;
    const blob = new Blob(this.chunks, { type: 'audio/webm' });
    this.chunks = [];

    // Agli clip turant shuru kar do taaki gap na aaye
    if (this.active && this.mediaStream) {
      try {
        this.recorder = new MediaRecorder(this.mediaStream);
        this.recorder.ondataavailable = (e) => { if (e.data.size > 0) this.chunks.push(e.data); };
        this.recorder.onstop = () => this._sendClipToWhisper();
        this.recorder.start();
      } catch {}
    }

    if (blob.size < 2000) return; // bahut chhoti = shor

    this._setState(STATES.THINKING);
    try {
      const lang = getLanguage(this.langKey);
      const fd = new FormData();
      fd.append('audio', blob, 'clip.webm');
      fd.append('sttLang', lang.sttLang || 'hi-IN');
      fd.append('autoDetect', this.langKey === 'auto' ? 'true' : 'false');

      const res = await fetch('/api/stt', { method: 'POST', body: fd });
      const json = await res.json();

      if (!res.ok) { this.cb.onError(json.error || 'Whisper fail'); return; }
      const text = (json.text || '').trim();
      if (text) {
        this.cb.onPartial(text);
        this.cb.onUtterance(text);
      } else {
        // kuch samajh nahi aaya — wapas sunne lago
        if (this.state === STATES.THINKING) this._setState(STATES.LISTENING);
      }
    } catch (err) {
      this.cb.onError(`STT bhejne me dikkat: ${err.message}`);
    }
  }
}


