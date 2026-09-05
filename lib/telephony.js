/**
 * lib/telephony.js
 * ------------------------------------------------------------
 * Asli phone calls ka adapter. Teen "provider" support karta hai:
 *
 *   browser  -> DEFAULT. Koi phone line nahi. Mic + speaker se demo.
 *               Kharcha Rs 0. Client ko dikhane ke liye yahi use karo.
 *   plivo    -> India ka landline/mobile number (~Rs 236/month + per minute)
 *   exotel   -> India ka doosra option (mostly enterprise)
 *
 * IMPORTANT — ye file jaan-boojh ke "guard" laga ke likhi hai:
 * asli call karne ke liye env me TELEPHONY_COMPLIANCE_CONFIRMED=true
 * daalna padega. Kyun? Kyunki India me bina DLT registration aur
 * bina consent commercial call karna TRAI violation hai. Galti se
 * ek button dabane se jurmana na lag jaaye — isliye do taale.
 *
 * Server-only file hai. Kabhi client component me import na karna
 * (warna auth token browser me chala jaayega).
 */

export const PROVIDERS = {
  browser: {
    key: 'browser',
    label: 'Browser demo (Rs 0)',
    needs: [],
    note: 'Mic + speaker se chalta hai. Koi phone number nahi lagta.',
  },
  plivo: {
    key: 'plivo',
    label: 'Plivo (India number)',
    needs: ['PLIVO_AUTH_ID', 'PLIVO_AUTH_TOKEN', 'PLIVO_PHONE_NUMBER', 'PUBLIC_BASE_URL'],
    note: 'Mumbai landline ~Rs 200 + GST /month, call ~Rs 0.80-1.5/min.',
  },
  exotel: {
    key: 'exotel',
    label: 'Exotel (India number)',
    needs: ['EXOTEL_SID', 'EXOTEL_API_KEY', 'EXOTEL_API_TOKEN', 'EXOTEL_CALLER_ID'],
    note: 'Zyada enterprise-type. Setup Plivo se thoda lamba hai.',
  },
};

/** env me jo likha hai wahi, warna browser. Galat naam ho to bhi browser. */
export function currentProvider() {
  const p = (process.env.TELEPHONY_PROVIDER || '').trim().toLowerCase();
  return PROVIDERS[p] ? p : 'browser';
}

/** Compliance ka doosra taala — bina iske placeCall() mana kar dega. */
export function complianceConfirmed() {
  return String(process.env.TELEPHONY_COMPLIANCE_CONFIRMED || '').toLowerCase() === 'true';
}

/**
 * Kaun kaun si env var missing hai — SetupPanel isi se "adhoora" dikhata hai.
 */
export function missingVars(provider = currentProvider()) {
  const spec = PROVIDERS[provider] || PROVIDERS.browser;
  return spec.needs.filter((k) => !String(process.env[k] || '').trim());
}

/**
 * Status object. GET /api/telephony yahi bhejta hai.
 * Yahan koi secret nahi jaata — sirf naam aur ready/not-ready.
 */
export function telephonyStatus() {
  const provider = currentProvider();
  const spec = PROVIDERS[provider];
  const missing = missingVars(provider);

  return {
    provider,
    label: spec.label,
    note: spec.note,
    ready: provider === 'browser' ? true : missing.length === 0,
    missing,
    complianceConfirmed: complianceConfirmed(),
    canPlaceCalls: provider !== 'browser' && missing.length === 0 && complianceConfirmed(),
  };
}

/**
 * Indian number ko E.164 (+91xxxxxxxxxx) me badalna.
 * Log "9876543210", "09876543210", "+91 98765 43210" — sab likhte hain.
 */
export function normalizeIndianNumber(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return null;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return `+${digits}`;
  return null;
}

/** XML me & < > ko escape karna zaroori hai warna Plivo parse fail karega */
function xmlEscape(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/**
 * Plivo ka answer XML — call uthne pe Plivo ye maangta hai.
 *
 * Pehli line JAAN-BOOJH ke AI disclosure hai. India me AI se call karte
 * waqt saaf batana chahiye ki ye insaan nahi hai. Ise hatana mat.
 *
 * Ye stub hai: <Speak> se disclosure bolta hai, phir <GetDigits> /
 * <Record> ki jagah abhi seedha "hum aapko WhatsApp karte hain" bol ke
 * call khatam kar deta hai. Full duplex streaming (Plivo Audio Streams
 * -> Groq -> TTS wapas) Phase 2 ka kaam hai, aur wo tabhi banega jab
 * client ka DLT header aur consent list ready ho.
 */
export function buildAnswerXml({ agentName = 'Vaani', businessName = '', businessId = '', language = 'hi-IN', mode = 'inbound' } = {}) {
  const who = businessName ? `${businessName} ki taraf se` : '';
  const disclosure =
    `Namaste. Main ${agentName} bol rahi hoon, ${who} ek AI assistant. ` +
    `Ye ek automated call hai. Agar aap baat nahi karna chahte to call kaat sakte hain.`;

  const baseUrl = String(process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
  const turnUrl = `${baseUrl}/api/telephony/turn?businessId=${encodeURIComponent(businessId || '')}&amp;language=${encodeURIComponent(language)}&amp;mode=${encodeURIComponent(mode)}`;

  // Agar premium TTS API key hai, to Play tag use karo (Sarvam AI), warna default robotic Speak.
  const ttsTag = process.env.SARVAM_API_KEY
    ? `<Play>${baseUrl}/api/telephony/tts?text=${encodeURIComponent(disclosure)}&amp;langKey=${encodeURIComponent(language)}</Play>`
    : `<Speak language="en-IN" voice="WOMAN">${xmlEscape(disclosure)}</Speak>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  ${ttsTag}
  <Record action="${turnUrl}" method="POST" maxLength="30" timeout="3" playBeep="true" />
</Response>`;
}

/** Chhota helper — fetch ko timeout ke saath */
async function post(url, { headers, body, timeoutMs = 15000 }) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'POST', headers, body, signal: ctrl.signal });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* provider ne HTML bheja hoga */ }
    return { ok: res.ok, status: res.status, json, text };
  } finally {
    clearTimeout(t);
  }
}

async function placeViaPlivo(to, mode, businessId, langKey) {
  const authId = process.env.PLIVO_AUTH_ID;
  const auth = Buffer.from(`${authId}:${process.env.PLIVO_AUTH_TOKEN}`).toString('base64');
  
  let answerUrl = `${String(process.env.PUBLIC_BASE_URL).replace(/\/$/, '')}/api/telephony?mode=${mode}`;
  if (businessId) answerUrl += `&business=${encodeURIComponent(businessId)}`;
  if (langKey) answerUrl += `&lang=${encodeURIComponent(langKey)}`;

  const r = await post(`https://api.plivo.com/v1/Account/${authId}/Call/`, {
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.PLIVO_PHONE_NUMBER,
      to,
      answer_url: answerUrl,
      answer_method: 'POST',
    }),
  });

  if (!r.ok) {
    return { ok: false, error: r.json?.error || r.json?.message || `Plivo ne mana kiya (${r.status})` };
  }
  return { ok: true, provider: 'plivo', callId: r.json?.request_uuid || null, to };
}

async function placeViaExotel(to, mode, businessId, langKey) {
  const sid = process.env.EXOTEL_SID;
  const auth = Buffer.from(`${process.env.EXOTEL_API_KEY}:${process.env.EXOTEL_API_TOKEN}`).toString('base64');

  let answerUrl = `${String(process.env.PUBLIC_BASE_URL).replace(/\/$/, '')}/api/telephony?mode=${mode}`;
  if (businessId) answerUrl += `&business=${encodeURIComponent(businessId)}`;
  if (langKey) answerUrl += `&lang=${encodeURIComponent(langKey)}`;

  const form = new URLSearchParams({
    From: to,
    CallerId: process.env.EXOTEL_CALLER_ID,
    Url: answerUrl,
  });

  const r = await post(`https://api.exotel.com/v1/Accounts/${sid}/Calls/connect.json`, {
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  if (!r.ok) {
    return { ok: false, error: r.json?.RestException?.Message || `Exotel ne mana kiya (${r.status})` };
  }
  return { ok: true, provider: 'exotel', callId: r.json?.Call?.Sid || null, to };
}

/**
 * Asli call lagana. Teen taale paar karne padte hain:
 *   1. provider browser na ho
 *   2. saari env var bhari ho
 *   3. TELEPHONY_COMPLIANCE_CONFIRMED=true ho (DLT + consent aapki zimmedari)
 */
export async function placeCall({ to, mode = 'outbound', businessId, langKey }) {
  const status = telephonyStatus();

  if (status.provider === 'browser') {
    return { ok: false, code: 'browser_mode', error: 'Abhi browser demo mode hai — asli call band hai. .env me TELEPHONY_PROVIDER set karo.' };
  }
  if (!status.ready) {
    return { ok: false, code: 'not_configured', error: `Ye env var missing hain: ${status.missing.join(', ')}` };
  }
  if (!status.complianceConfirmed) {
    return {
      ok: false,
      code: 'compliance_required',
      error:
        'Asli call band hai. India me AI/promotional call ke liye DLT registration, DND check aur consent zaroori hai. ' +
        'Sab ho jaaye to .env me TELEPHONY_COMPLIANCE_CONFIRMED=true daalo.',
    };
  }

  const num = normalizeIndianNumber(to);
  if (!num) return { ok: false, code: 'bad_number', error: 'Phone number theek nahi lag raha.' };

  try {
    return status.provider === 'plivo' 
      ? await placeViaPlivo(num, mode, businessId, langKey) 
      : await placeViaExotel(num, mode, businessId, langKey);
  } catch (err) {
    return { ok: false, code: 'network', error: `Call fail: ${err.message}` };
  }
}
