/**
 * app/api/tts/route.js
 * ------------------------------------------------------------
 * NATURAL AWAAZ (optional upgrade) — Sarvam AI TTS.
 *
 * Browser ki apni awaaz free hai par thodi robotic lagti hai. Sarvam Indian
 * languages ke liye kaafi natural awaaz deta hai (~Rs 30 / 10,000 characters).
 *
 * ZAROORI BAAT: yeh route poori tarah OPTIONAL hai.
 *   - .env.local me SARVAM_API_KEY nahi hai  -> yeh { configured: false } bhejta hai
 *     aur browser chupchaap apni free awaaz use karta rehta hai. Kuch nahi tootta.
 *   - Key daal do                            -> awaaz turant natural ho jaati hai,
 *     code me kuch badalna nahi padta.
 *
 * Aap Rs 0 pe hi demo de sakte ho. Client paise dene lage, tabhi key daalo.
 */

import { speechify, splitSentences } from '../../../lib/speechify.js';

const SARVAM_URL = 'https://api.sarvam.ai/text-to-speech';

/** Hamari language key -> Sarvam ka code (Sarvam sirf Indian languages karta hai) */
const SARVAM_LANG = {
  auto: 'hi-IN',
  hinglish: 'hi-IN',
  hindi: 'hi-IN',
  'english-in': 'en-IN',
  marathi: 'mr-IN',
  gujarati: 'gu-IN',
  tamil: 'ta-IN',
  telugu: 'te-IN',
  kannada: 'kn-IN',
  malayalam: 'ml-IN',
  bengali: 'bn-IN',
  punjabi: 'pa-IN',
  odia: 'od-IN',
};

/**
 * Sarvam ne API do baar badli hai (bulbul v1 -> v2): field ka naam aur
 * speaker ke naam dono badle. Isliye dono shape try karte hain — bilkul
 * waise hi jaise chat route Groq ke models ki list try karta hai.
 */
const SHAPES = [
  { model: 'bulbul:v2', field: 'text', female: 'anushka', male: 'abhilash' },
  { model: 'bulbul:v1', field: 'inputs', female: 'meera', male: 'amol' },
];

/** Sarvam ek request me ~500 character leta hai — lambi baat ko todna padta hai */
function chunkText(text, maxLen = 450, maxChunks = 4) {
  const out = [];
  let buf = '';
  for (const s of splitSentences(text, maxLen)) {
    const candidate = buf ? `${buf} ${s}` : s;
    if (candidate.length > maxLen && buf) {
      out.push(buf);
      buf = s;
    } else {
      buf = candidate;
    }
    if (out.length >= maxChunks) break;
  }
  if (buf && out.length < maxChunks) out.push(buf);
  return out.map((s) => s.slice(0, maxLen));
}

async function callSarvam({ apiKey, shape, chunks, langCode, gender, pace }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  const speaker = gender === 'male' ? shape.male : shape.female;
  const payload = {
    [shape.field]: shape.field === 'inputs' ? chunks : chunks.join(' '),
    target_language_code: langCode,
    speaker,
    model: shape.model,
    pitch: 0,
    pace,
    loudness: 1,
    speech_sample_rate: 22050,
    enable_preprocessing: true,
  };

  try {
    const res = await fetch(SARVAM_URL, {
      method: 'POST',
      headers: { 'api-subscription-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const raw = await res.text();
    if (!res.ok) return { ok: false, status: res.status, raw };

    const data = JSON.parse(raw);
    const audios = data?.audios || (data?.audio ? [data.audio] : []);
    if (!audios.length) return { ok: false, status: 502, raw: 'Sarvam ne audio nahi bheja.' };
    return { ok: true, audios, speaker, model: shape.model };
  } catch (err) {
    return {
      ok: false,
      status: err.name === 'AbortError' ? 504 : 500,
      raw: err.name === 'AbortError' ? 'Sarvam ne 15 second me jawab nahi diya.' : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req) {
  const apiKey = process.env.SARVAM_API_KEY;

  let body = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ configured: false, reason: 'Invalid JSON body.' }, { status: 400 });
  }

  const { text = '', langKey = 'hinglish', gender = 'female', pace = 1 } = body;
  // Env wali setting jeetti hai — client se aaya guess sirf default hai
  const voiceGender = /^(male|female)$/i.test(process.env.SARVAM_VOICE_GENDER || '')
    ? process.env.SARVAM_VOICE_GENDER.toLowerCase()
    : gender;

  // Key nahi hai — yeh ERROR nahi hai. Browser apni free awaaz use karega.
  if (!apiKey) {
    return Response.json({ configured: false, reason: 'SARVAM_API_KEY set nahi hai — browser ki free awaaz chalegi.' });
  }
  if (!text.trim()) {
    return Response.json({ configured: true, error: 'Text khaali hai.' }, { status: 400 });
  }

  const langCode = SARVAM_LANG[langKey];
  if (!langCode) {
    return Response.json({
      configured: false,
      reason: `Sarvam "${langKey}" support nahi karta — browser ki awaaz chalegi.`,
    });
  }

  // Number/time ko pehle bolne wale roop me badlo, phir hi TTS ko do
  const chunks = chunkText(speechify(text, langKey));
  if (!chunks.length) return Response.json({ configured: true, error: 'Bolne layak text nahi mila.' }, { status: 400 });

  let last = null;
  for (const shape of SHAPES) {
    const res = await callSarvam({ apiKey, shape, chunks, langCode, gender: voiceGender, pace: Number(pace) || 1 });
    if (res.ok) {
      return Response.json({
        configured: true,
        audios: res.audios,     // base64 WAV — client Audio() se bajata hai
        mime: 'audio/wav',
        speaker: res.speaker,
        model: res.model,
      });
    }
    last = res;
    // 401/403 = key ki dikkat, doosri shape try karne ka fayda nahi
    if (res.status === 401 || res.status === 403) break;
  }

  // Sarvam fail — phir bhi call rukni nahi chahiye. Client browser TTS pe gir jaayega.
  return Response.json({
    configured: true,
    ok: false,
    reason: `Sarvam TTS fail (${last?.status}): ${String(last?.raw || '').slice(0, 200)}`,
  });
}

/** Health check — Setup tab isse dikhata hai ki natural awaaz on hai ya nahi */
export async function GET() {
  return Response.json({
    ok: true,
    configured: Boolean(process.env.SARVAM_API_KEY),
    provider: 'sarvam',
    models: SHAPES.map((s) => s.model),
    languages: Object.keys(SARVAM_LANG),
    note: 'Key na ho to browser ki free awaaz use hoti hai — kuch toota nahi.',
  });
}
