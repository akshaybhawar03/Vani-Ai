/**
 * app/api/stt/route.js
 * ------------------------------------------------------------
 * Speech-to-text ka BACKUP raasta (Groq Whisper).
 *
 * Default me hum browser ka free SpeechRecognition use karte hain — wo instant
 * hai aur bilkul free. Par uski do dikkat hain:
 *   1. Sirf Chrome / Edge me chalta hai (Firefox, iOS Safari me nahi)
 *   2. Hindi aur regional languages me accuracy thodi kamzor hai
 *
 * Whisper in dono ko theek karta hai. Groq ke free tier pe Whisper bhi
 * available hai, isliye yeh bhi Rs 0 me chalta hai — bas thoda slow (1-2 sec).
 *
 * UI me "Better Hindi accuracy" toggle isko on karta hai.
 */

const GROQ_STT_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const DEFAULT_WHISPER = 'whisper-large-v3-turbo';

// Whisper ISO-639-1 (2 letter) code leta hai, "hi-IN" nahi.
function toWhisperLang(sttLang) {
  if (!sttLang) return undefined;
  const base = String(sttLang).split('-')[0].toLowerCase();
  // Whisper in sabko support karta hai
  const supported = new Set([
    'hi', 'en', 'mr', 'gu', 'ta', 'te', 'kn', 'ml', 'bn', 'pa', 'ur', 'or', 'as',
    'es', 'ar', 'fr', 'de', 'pt', 'id', 'ru', 'zh', 'ja', 'ko', 'it', 'nl', 'tr',
  ]);
  return supported.has(base) ? base : undefined;
}

export async function POST(req) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return Response.json({ error: 'GROQ_API_KEY set nahi hai.' }, { status: 500 });
  }

  let inForm;
  try {
    inForm = await req.formData();
  } catch {
    return Response.json({ error: 'multipart/form-data expected tha.' }, { status: 400 });
  }

  const audio = inForm.get('audio');
  if (!audio || typeof audio === 'string') {
    return Response.json({ error: 'Koi audio file nahi mili ("audio" field).' }, { status: 400 });
  }

  // Bahut chhoti clip = sirf shor ya khaali. API call barbaad na karo.
  if (audio.size < 2000) {
    return Response.json({ text: '', skipped: 'audio_too_short' });
  }
  // Groq ki free-tier file limit ~25 MB hai; hum 20 MB pe hi rok dete hain.
  if (audio.size > 20 * 1024 * 1024) {
    return Response.json({ error: 'Audio bahut bada hai (20 MB se zyada).' }, { status: 413 });
  }

  const langKeyHint = inForm.get('sttLang');
  const whisperLang = toWhisperLang(langKeyHint);
  // "auto" mode me hum language NAHI bhejte — Whisper khud detect kar leta hai.
  const autoDetect = String(inForm.get('autoDetect') || '') === 'true';

  const out = new FormData();
  out.append('file', audio, audio.name || 'chunk.webm');
  out.append('model', process.env.GROQ_WHISPER_MODEL || DEFAULT_WHISPER);
  out.append('response_format', 'json');
  // temperature 0 = kam hallucination. Whisper khaali audio pe
  // "Thank you for watching" jaisa kachra bol deta hai warna.
  out.append('temperature', '0');
  if (!autoDetect && whisperLang) out.append('language', whisperLang);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    const res = await fetch(GROQ_STT_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: out,
      signal: controller.signal,
    });

    const raw = await res.text();

    if (!res.ok) {
      if (res.status === 429) {
        return Response.json(
          { error: 'Whisper ka rate limit lag gaya. Thoda ruk kar try karo, ya browser STT pe switch karo.' },
          { status: 429 }
        );
      }
      if (res.status === 404 || /model_not_found|decommission/i.test(raw)) {
        return Response.json(
          {
            error:
              `Whisper model "${process.env.GROQ_WHISPER_MODEL || DEFAULT_WHISPER}" Groq pe nahi mila. ` +
              `.env.local me GROQ_WHISPER_MODEL=whisper-large-v3 try karo, ya "Better Hindi (Whisper)" ` +
              `toggle band kar do — browser ka STT free aur chaalu hai.`,
          },
          { status: 404 }
        );
      }
      return Response.json({ error: `Whisper error ${res.status}: ${raw.slice(0, 250)}` }, { status: res.status });
    }

    const data = JSON.parse(raw);
    let text = (data?.text || '').trim();

    // Whisper ke jaane-maane hallucinations — chup audio pe yeh bol deta hai.
    // Inhe filter karna zaroori hai warna agent inhi ka jawab dene lagega.
    const junk = [
      'thank you for watching', 'thanks for watching', 'subscribe',
      'please subscribe', 'thank you.', 'thank you', 'bye.', '...',
      'music', '[music]', '(music)', 'शुक्रिया', 'धन्यवाद।',
    ];
    if (junk.includes(text.toLowerCase().trim())) text = '';

    return Response.json({ text, detected: data?.language || null });
  } catch (err) {
    if (err.name === 'AbortError') {
      return Response.json({ error: 'Whisper timeout (25s).' }, { status: 504 });
    }
    return Response.json({ error: `Network error: ${err.message}` }, { status: 500 });
  } finally {
    clearTimeout(timer);
  }
}
