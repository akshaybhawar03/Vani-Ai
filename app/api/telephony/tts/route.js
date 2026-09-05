import { getLanguage } from '../../../../lib/languages.js';

const SARVAM_URL = 'https://api.sarvam.ai/text-to-speech';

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

const SHAPES = [
  { model: 'bulbul:v2', field: 'text', female: 'anushka', male: 'abhilash' },
  { model: 'bulbul:v1', field: 'inputs', female: 'meera', male: 'amol' },
];

export async function GET(req) {
  const url = new URL(req.url);
  const text = url.searchParams.get('text');
  const langKey = url.searchParams.get('langKey') || 'hinglish';
  
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey || !text) {
    return new Response('Not Found', { status: 404 });
  }

  const langCode = SARVAM_LANG[langKey] || 'hi-IN';
  // Use env setting for voice gender
  const voiceGender = /^(male|female)$/i.test(process.env.SARVAM_VOICE_GENDER || '')
    ? process.env.SARVAM_VOICE_GENDER.toLowerCase()
    : 'female';

  for (const shape of SHAPES) {
    const speaker = voiceGender === 'male' ? shape.male : shape.female;
    const payload = {
      [shape.field]: shape.field === 'inputs' ? [text] : text,
      target_language_code: langCode,
      speaker,
      model: shape.model,
      pitch: 0,
      pace: 1.1,
      loudness: 1.2,
      speech_sample_rate: 8000, // Telephony uses 8kHz typically, Plivo handles up to 44.1kHz
      enable_preprocessing: true,
    };

    try {
      const res = await fetch(SARVAM_URL, {
        method: 'POST',
        headers: { 'api-subscription-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        const audios = data?.audios || (data?.audio ? [data.audio] : []);
        if (audios.length > 0) {
          // Decode the base64 audio and return as raw binary
          const audioBuffer = Buffer.from(audios[0], 'base64');
          return new Response(audioBuffer, {
            status: 200,
            headers: {
              'Content-Type': 'audio/wav',
              'Content-Length': audioBuffer.length.toString(),
              'Cache-Control': 'public, max-age=31536000'
            },
          });
        }
      }
      
      // If 401 or 403, no point in trying other shapes
      if (res.status === 401 || res.status === 403) break;
      
    } catch (err) {
      console.error('[telephony-tts] Fetch failed:', err);
    }
  }

  // Fallback to error
  return new Response('TTS Failed', { status: 502 });
}
