/**
 * lib/languages.js
 * ------------------------------------------------------------
 * Vaani ka language layer.
 *
 * Har language ke liye 3 cheezein chahiye:
 *   1. sttLang  -> browser SpeechRecognition ko kaunsi language sunni hai (BCP-47)
 *   2. ttsLang  -> browser speechSynthesis ko kaunsi awaaz chahiye
 *   3. greeting -> pehla jumla, us language me (LLM ka pehla turn save hota hai)
 *
 * "auto" ek special entry hai — agent khud detect karta hai ki banda kaunsi
 * language bol raha hai aur usi me jawab deta hai. Cold calling me sabse useful,
 * kyunki aapko pehle se nahi pata banda Hindi bolega ya Tamil.
 */

export const LANGUAGES = {
  // ---------- India (primary market) ----------
  hinglish: {
    label: 'Hinglish (Hindi + English mix)',
    native: 'हिंदी + English',
    sttLang: 'hi-IN',
    ttsLang: 'hi-IN',
    region: 'India',
    // Hinglish ke liye alag instruction — yeh India me sabse natural lagta hai
    styleNote:
      'Speak natural Hinglish: Romanized Hindi mixed with English business words. ' +
      'Example: "Namaste sir, main Akshay ki taraf se baat kar raha hoon — aapki website ke baare mein ek chhoti baat karni thi."',
    greeting: 'Namaste! Main {agentName} bol raha hoon {businessName} se. Kaise madad kar sakta hoon?',
  },
  hindi: {
    label: 'Hindi',
    native: 'हिंदी',
    sttLang: 'hi-IN',
    ttsLang: 'hi-IN',
    region: 'India',
    styleNote: 'Speak pure, simple Hindi in Devanagari. Avoid heavy Sanskritised words.',
    greeting: 'नमस्ते! मैं {businessName} से {agentName} बोल रहा हूँ। मैं आपकी कैसे मदद कर सकता हूँ?',
  },
  'english-in': {
    label: 'English (Indian)',
    native: 'English',
    sttLang: 'en-IN',
    ttsLang: 'en-IN',
    region: 'India',
    styleNote: 'Speak clear Indian English. Polite, warm, not overly formal.',
    greeting: "Hello! This is {agentName} from {businessName}. How can I help you today?",
  },
  marathi: {
    label: 'Marathi',
    native: 'मराठी',
    sttLang: 'mr-IN',
    ttsLang: 'mr-IN',
    region: 'India',
    greeting: 'नमस्कार! मी {businessName} मधून {agentName} बोलत आहे. मी तुम्हाला कशी मदत करू शकतो?',
  },
  gujarati: {
    label: 'Gujarati',
    native: 'ગુજરાતી',
    sttLang: 'gu-IN',
    ttsLang: 'gu-IN',
    region: 'India',
    greeting: 'નમસ્તે! હું {businessName} માંથી {agentName} બોલું છું. હું તમને કેવી રીતે મદદ કરી શકું?',
  },
  tamil: {
    label: 'Tamil',
    native: 'தமிழ்',
    sttLang: 'ta-IN',
    ttsLang: 'ta-IN',
    region: 'India',
    greeting: 'வணக்கம்! நான் {businessName} இல் இருந்து {agentName} பேசுகிறேன். நான் எப்படி உதவ முடியும்?',
  },
  telugu: {
    label: 'Telugu',
    native: 'తెలుగు',
    sttLang: 'te-IN',
    ttsLang: 'te-IN',
    region: 'India',
    greeting: 'నమస్కారం! నేను {businessName} నుండి {agentName} మాట్లాడుతున్నాను. నేను ఎలా సహాయం చేయగలను?',
  },
  kannada: {
    label: 'Kannada',
    native: 'ಕನ್ನಡ',
    sttLang: 'kn-IN',
    ttsLang: 'kn-IN',
    region: 'India',
    greeting: 'ನಮಸ್ಕಾರ! ನಾನು {businessName} ನಿಂದ {agentName} ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ. ನಾನು ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?',
  },
  malayalam: {
    label: 'Malayalam',
    native: 'മലയാളം',
    sttLang: 'ml-IN',
    ttsLang: 'ml-IN',
    region: 'India',
    greeting: 'നമസ്കാരം! ഞാൻ {businessName} ൽ നിന്ന് {agentName} സംസാരിക്കുന്നു. എനിക്ക് എങ്ങനെ സഹായിക്കാം?',
  },
  bengali: {
    label: 'Bengali',
    native: 'বাংলা',
    sttLang: 'bn-IN',
    ttsLang: 'bn-IN',
    region: 'India',
    greeting: 'নমস্কার! আমি {businessName} থেকে {agentName} বলছি। আমি কীভাবে সাহায্য করতে পারি?',
  },
  punjabi: {
    label: 'Punjabi',
    native: 'ਪੰਜਾਬੀ',
    sttLang: 'pa-Guru-IN',
    ttsLang: 'pa-IN',
    region: 'India',
    greeting: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ {businessName} ਤੋਂ {agentName} ਬੋਲ ਰਿਹਾ ਹਾਂ। ਮੈਂ ਤੁਹਾਡੀ ਕਿਵੇਂ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?',
  },
  urdu: {
    label: 'Urdu',
    native: 'اردو',
    sttLang: 'ur-IN',
    ttsLang: 'ur-PK',
    region: 'India',
    greeting: 'السلام علیکم! میں {businessName} سے {agentName} بول رہا ہوں۔ میں آپ کی کیسے مدد کر سکتا ہوں؟',
  },
  odia: {
    label: 'Odia',
    native: 'ଓଡ଼ିଆ',
    sttLang: 'or-IN',
    ttsLang: 'or-IN',
    region: 'India',
    greeting: 'ନମସ୍କାର! ମୁଁ {businessName} ରୁ {agentName} କହୁଛି। ମୁଁ କିପରି ସାହାଯ୍ୟ କରିପାରିବି?',
  },

  // ---------- Global (export / freelance clients) ----------
  'english-us': {
    label: 'English (US)',
    native: 'English',
    sttLang: 'en-US',
    ttsLang: 'en-US',
    region: 'Global',
    greeting: "Hi! This is {agentName} calling from {businessName}. How can I help?",
  },
  spanish: {
    label: 'Spanish',
    native: 'Español',
    sttLang: 'es-ES',
    ttsLang: 'es-ES',
    region: 'Global',
    greeting: '¡Hola! Soy {agentName} de {businessName}. ¿Cómo puedo ayudarle?',
  },
  arabic: {
    label: 'Arabic',
    native: 'العربية',
    sttLang: 'ar-SA',
    ttsLang: 'ar-SA',
    region: 'Global',
    greeting: 'مرحبا! أنا {agentName} من {businessName}. كيف يمكنني مساعدتك؟',
  },
  french: {
    label: 'French',
    native: 'Français',
    sttLang: 'fr-FR',
    ttsLang: 'fr-FR',
    region: 'Global',
    greeting: "Bonjour ! Je suis {agentName} de {businessName}. Comment puis-je vous aider ?",
  },
  german: {
    label: 'German',
    native: 'Deutsch',
    sttLang: 'de-DE',
    ttsLang: 'de-DE',
    region: 'Global',
    greeting: 'Hallo! Hier ist {agentName} von {businessName}. Wie kann ich helfen?',
  },
  portuguese: {
    label: 'Portuguese (BR)',
    native: 'Português',
    sttLang: 'pt-BR',
    ttsLang: 'pt-BR',
    region: 'Global',
    greeting: 'Olá! Sou {agentName} da {businessName}. Como posso ajudar?',
  },
  indonesian: {
    label: 'Indonesian',
    native: 'Bahasa Indonesia',
    sttLang: 'id-ID',
    ttsLang: 'id-ID',
    region: 'Global',
    greeting: 'Halo! Saya {agentName} dari {businessName}. Ada yang bisa saya bantu?',
  },
};

/**
 * Special "auto" mode. Yeh LANGUAGES me nahi hai kyunki iska koi fixed
 * sttLang nahi hota — hum ek base language se sunna shuru karte hain aur
 * agent khud switch kar leta hai.
 */
export const AUTO_LANGUAGE = {
  key: 'auto',
  label: 'Auto-detect (agent khud pehchaan lega)',
  native: '🌐 Auto',
  // Multilingual recognition ka support browser me limited hai, isliye
  // hum hi-IN se shuru karte hain (Hindi + English dono theek pakadta hai)
  // aur Whisper STT on karne ki salaah dete hain.
  sttLang: 'hi-IN',
  ttsLang: 'hi-IN',
  region: 'Any',
  greeting: 'Namaste! Main {agentName} bol raha hoon {businessName} se. Aap jis language me comfortable ho, usi me baat kar sakte hain.',
};

/** Dropdown ke liye — region ke hisaab se grouped list */
export function languageOptions() {
  const groups = { Any: [], India: [], Global: [] };
  groups.Any.push({ key: AUTO_LANGUAGE.key, ...AUTO_LANGUAGE });
  for (const [key, cfg] of Object.entries(LANGUAGES)) {
    (groups[cfg.region] || groups.Global).push({ key, ...cfg });
  }
  return groups;
}

/** Safe getter — galat key aaye to Hinglish pe fallback */
export function getLanguage(key) {
  if (key === 'auto') return { key: 'auto', ...AUTO_LANGUAGE };
  if (LANGUAGES[key]) return { key, ...LANGUAGES[key] };
  return { key: 'hinglish', ...LANGUAGES.hinglish };
}

/**
 * Greeting ke placeholders bharo.
 * {agentName} aur {businessName} business config se aate hain.
 */
export function renderGreeting(langKey, vars = {}) {
  const lang = getLanguage(langKey);
  let out = lang.greeting || '';
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(v ?? '');
  }
  return out.trim();
}

/**
 * Browser voice ki QUALITY guess karo.
 *
 * "Awaaz pura AI jaisi lag rahi hai" — asli wajah yahi hai. Ek hi machine pe
 * do tarah ki voices hoti hain:
 *   - Neural / Online  (Edge ki "Natural" voices, Google ki voices) -> insaan jaisi
 *   - Purani offline    (Microsoft Hemant, Kalpana — 2010 ki SAPI)   -> robot jaisi
 * Naam dekh kar guess ho jaata hai kaun kaunsi hai.
 *
 * tier: 3 = neural (best), 2 = theek, 1 = purani robotic
 */
export function voiceQuality(voice) {
  if (!voice) return { tier: 0, label: 'koi voice nahi mili' };
  const n = (voice.name || '').toLowerCase();

  if (/natural|neural|online/.test(n)) return { tier: 3, label: 'Natural (neural)' };
  if (/google/.test(n)) return { tier: 3, label: 'Google voice' };
  if (voice.localService === false) return { tier: 2, label: 'Online voice' };
  if (/hemant|kalpana|heera|ravi|zira|david|hazel|sapi|desktop/.test(n)) {
    return { tier: 1, label: 'Purani offline voice (robotic)' };
  }
  return { tier: 2, label: 'Offline voice' };
}

/** Voice ke naam se gender ka andaza (agent ladki hai to ladki ki awaaz better lagti hai) */
const FEMALE_HINTS =
  /swara|kalpana|heera|neerja|aria|jenny|zira|hazel|female|woman|shruti|priya|sonia|kajal|ananya|elsa|isha|sarika|pallavi/;
const MALE_HINTS = /hemant|madhur|prabhat|ravi|david|mark|guy|male|\bman\b|arjun|rishi|kunal|pranav|hari|neel|dhruv/;

/** Agent ke naam se gender ka andaza — perfect nahi, par 90% Indian naamo pe sahi lagta hai */
export function guessGenderFromName(agentName = '') {
  const n = String(agentName).trim().toLowerCase();
  if (!n) return null;
  if (/^(vikram|rahul|akshay|amit|rohit|arjun|karan|nikhil|suresh|ramesh|manoj|sandeep|vijay|ajay|deepak|prakash|anil|sunil|raj|rohan|kunal|varun|aditya|harsh|john|david|michael|james)$/.test(n)) return 'male';
  if (/^(riya|anjali|neha|pooja|priya|sneha|kavya|meera|isha|aditi|shreya|nisha|divya|payal|ananya|swati|maya|tanya|simran|komal|preeti|sana|zoya|aisha|sara|emma|olivia|sophia|emily|maria|anna)$/.test(n)) return 'female';
  // Aam pattern: -a / -i pe khatam hone wale Indian naam aksar female hote hain
  if (/[ai]$/.test(n)) return 'female';
  return null;
}

/**
 * Is language ke liye SABSE ACHHI available voice chuno.
 *
 * Pehle yeh function "jo pehle mil jaaye" utha leta tha — isliye Windows pe
 * aksar "Microsoft Hemant" (purani robotic voice) chun leta tha, jabki usi
 * machine pe Edge me "Swara Online (Natural)" maujood hoti hai.
 * Ab hum score karte hain: language match sabse zaroori, phir voice ki
 * quality, phir gender. Isse awaaz turant insaan jaisi lagne lagti hai.
 */
export function pickVoice(voices, ttsLang, opts = {}) {
  if (!voices || voices.length === 0) return null;
  const want = (ttsLang || 'en-IN').toLowerCase();
  const base = want.split('-')[0];
  const wantGender = opts.gender || null;

  const scored = voices
    .map((v) => {
      const lang = (v.lang || '').toLowerCase().replace('_', '-');
      let score = 0;

      if (lang === want) score += 1000;                                   // hi-IN === hi-IN
      else if (lang === base || lang.startsWith(base + '-')) score += 700; // hi-* bhi chalega
      else if (base !== 'en' && lang.startsWith('en-in')) score += 200;    // last resort: Indian English
      else if (lang.startsWith('en')) score += 60;                         // uske baad koi bhi English
      else return { v, score: -1 };                                       // bilkul galat language

      score += voiceQuality(v).tier * 120; // neural voice ko bada boost

      const n = (v.name || '').toLowerCase();
      if (wantGender === 'female') {
        if (FEMALE_HINTS.test(n)) score += 90;
        else if (MALE_HINTS.test(n)) score -= 60;
      } else if (wantGender === 'male') {
        if (MALE_HINTS.test(n)) score += 90;
        else if (FEMALE_HINTS.test(n)) score -= 60;
      }

      if (v.default) score += 5; // tie-breaker
      return { v, score };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score);

  return scored.length ? scored[0].v : voices.find((x) => x.default) || voices[0];
}
