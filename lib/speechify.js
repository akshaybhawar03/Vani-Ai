/**
 * lib/speechify.js
 * ============================================================
 * Likha hua text -> BOLA jaane wala text.
 *
 * Dikkat kya thi: LLM likhta hai "Rs 8,000 se shuru, timing 10:30 baje".
 * Browser TTS usko literally bolta hai — "आर एस आठ हज़ार", "दस कोलन तीस".
 * Yahi cheez awaaz ko "robot" bana deti hai, voice ki quality se pehle.
 *
 * Yeh file do kaam karti hai:
 *   1. speechify()      -> numbers, paise, time, symbols ko bole jaane wale
 *                          shabdon me badalti hai + saans lene ke liye comma
 *   2. splitSentences() -> lambe jawab ko chhote hisson me todti hai, taaki
 *                          agent ek hi saans me poora paragraph na bole
 *
 * Server (Sarvam TTS) aur browser TTS dono isi ko use karte hain.
 * ============================================================
 */

/** 0 se 99 tak Hinglish me — Hindi ke number irregular hain, isliye poori list */
const HI = [
  'shunya', 'ek', 'do', 'teen', 'chaar', 'paanch', 'chhe', 'saat', 'aath', 'nau',
  'das', 'gyarah', 'barah', 'terah', 'chaudah', 'pandrah', 'solah', 'satrah', 'atharah', 'unnees',
  'bees', 'ikkees', 'baees', 'teies', 'chaubees', 'pachchees', 'chhabbees', 'sattaees', 'atthaees', 'untees',
  'tees', 'ikattees', 'battees', 'taintees', 'chauntees', 'paintees', 'chhattees', 'saintees', 'adtees', 'untaalees',
  'chaalees', 'iktaalees', 'bayaalees', 'taintaalees', 'chavaalees', 'paintaalees', 'chhiyaalees', 'saintaalees', 'adtaalees', 'unchaas',
  'pachaas', 'ikyaavan', 'baavan', 'tirpan', 'chauvan', 'pachpan', 'chhappan', 'sattavan', 'atthaavan', 'unsath',
  'saath', 'iksath', 'baasath', 'tirsath', 'chausath', 'painsath', 'chhiyaasath', 'sadsath', 'adsath', 'unhattar',
  'sattar', 'ikhattar', 'bahattar', 'tihattar', 'chauhattar', 'pachhattar', 'chhihattar', 'satattar', 'athhattar', 'unaasi',
  'assi', 'ikyaasi', 'bayaasi', 'tiraasi', 'chauraasi', 'pachaasi', 'chhiyaasi', 'sataasi', 'atthaasi', 'navaasi',
  'nabbe', 'ikyaanve', 'bayaanve', 'tiraanve', 'chauraanve', 'pachaanve', 'chhiyaanve', 'sataanve', 'atthaanve', 'ninyaanve',
];

/** Number ko Hinglish shabdon me (Indian system: sau, hazaar, lakh, crore) */
export function hiNumber(input) {
  let n = Math.round(Number(input));
  if (!Number.isFinite(n)) return String(input);
  if (n < 0) return 'minus ' + hiNumber(-n);
  if (n < 100) return HI[n];

  // ---- Bolne wala roop (yahi asli insaan bolta hai) ----
  // 2500 = "do hazaar paanch sau" kitaabi hai; dukaandaar "dhai hazaar" bolta hai.
  // Aadha wala number: 1.5x -> dedh, 2.5x -> dhai, baaki -> saadhe N.
  for (const [value, word] of [[10000000, 'crore'], [100000, 'lakh'], [1000, 'hazaar'], [100, 'sau']]) {
    if (n <= value) continue;
    if (value === 100 && n >= 1000) continue;   // "saadhe das sau" koi nahi bolta
    const count = Math.floor(n / value);
    if (count >= 100) break;
    if (n - count * value !== value / 2) continue;
    if (count === 1) return `dedh ${word}`;
    if (count === 2) return `dhai ${word}`;
    return `saadhe ${hiNumber(count)} ${word}`;
  }

  // 1100-1999 -> "gyarah sau", "barah sau pachaas" (price/area me bahut common)
  if (n >= 1100 && n < 2000) {
    const h = Math.floor(n / 100);
    const r = n % 100;
    return r ? `${HI[h]} sau ${HI[r]}` : `${HI[h]} sau`;
  }

  const parts = [];
  const units = [
    [10000000, 'crore'],
    [100000, 'lakh'],
    [1000, 'hazaar'],
    [100, 'sau'],
  ];
  for (const [value, word] of units) {
    if (n >= value) {
      const count = Math.floor(n / value);
      parts.push(`${hiNumber(count)} ${word}`);
      n -= count * value;
    }
  }
  if (n > 0) parts.push(HI[n]);
  return parts.join(' ');
}

/**
 * Time ko desi tareeke se: 10:30 -> "saadhe das baje", 10:15 -> "sawa das baje",
 * 10:45 -> "paune gyarah baje", 10:00 -> "das baje".
 * Yahi cheez sabse zyada "insaan jaisa" feel deti hai.
 */
function hiTime(h, m) {
  let hour = Number(h) % 24;
  const min = Number(m);
  if (hour === 0) hour = 12;
  const h12 = hour > 12 ? hour - 12 : hour;
  const next = h12 === 12 ? 1 : h12 + 1;

  if (min === 0) return `${HI[h12]} baje`;
  if (min === 30) return `saadhe ${HI[h12]} baje`;
  if (min === 15) return `sawa ${HI[h12]} baje`;
  if (min === 45) return `paune ${HI[next]} baje`;
  return `${HI[h12]} bajkar ${hiNumber(min)} minute`;
}

/** Phone number ko ek-ek digit me — "9876543210" ko "nau hazaar..." bolna bekaar hai */
function digitByDigit(s) {
  return String(s)
    .replace(/\D/g, '')
    .split('')
    .map((d) => HI[Number(d)])
    .join(' ');
}

/**
 * MAIN — text ko bole jaane wale roop me badlo.
 *
 * langKey zaroori hai: Devanagari/Tamil wali native voice digits khud sahi
 * bolti hai, isliye wahan sirf symbols theek karte hain. Hinglish (Roman
 * script) me voice aksar en-IN par gir jaati hai aur "8,000" ko
 * "eight thousand" bol deti hai — wahan poora number-to-words chalta hai.
 */
export function speechify(text, langKey = 'hinglish') {
  if (!text) return '';
  let t = String(text);

  // ---- 1. Symbols aur saans ke pause (sab languages me) ----
  t = t
    .replace(/\r/g, '')
    .replace(/\s*[—–]\s*/g, ', ')   // em dash -> chhota pause
    .replace(/\.{3,}/g, ', ')       // "..." -> pause
    .replace(/["“”„]/g, '')         // quotes bolne ki cheez nahi
    .replace(/\s*\/\s*(month|mahina|mahine)\b/gi, ' mahine ka')  // "12,000/month"
    .replace(/\s*\/\s*(year|saal|yr)\b/gi, ' saal ka')
    .replace(/\s*\/\s*(day|din)\b/gi, ' din ka')
    .replace(/\s*\/\s*(min|minute|minutes)\b/gi, ' minute ka')
    .replace(/\s*\/\s*/g, ' ya ')   // baaki "din/time" -> "din ya time"
    .replace(/\s*&\s*/g, ' aur ')
    .replace(/\s*\+\s*/g, ' plus ')
    .replace(/\s*\n+\s*/g, '. ')    // line break -> full stop
    .replace(/[ \t]{2,}/g, ' ');

  const rupee = /^(hindi|marathi)$/.test(langKey) ? 'रुपये' : 'rupees';
  const hinglish = langKey === 'hinglish' || langKey === 'auto';

  if (!hinglish) {
    return t
      .replace(/(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d+)?)/gi, (_, num) => `${num} ${rupee}`)
      // "2,500" ka comma hata do — kai native voice isko "do, paanch sau" bolti hain
      .replace(/\d[\d,]*\d/g, (m) => m.replace(/,/g, ''))
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  // ---- 2. Hinglish: number/paisa/time ko shabdon me ----
  const plain = (s) => String(s).replace(/,/g, '');

  // (a) 10-digit phone number — ek ek digit bolna hi samajh me aata hai
  t = t.replace(/\b[6-9]\d{9}\b/g, (m) => digitByDigit(m));

  // (b) paise: "Rs 8,000", "₹8000", "Rs 45 lakh", "8k"
  //     Unit ke aage-peeche ka space regex ke andar hi rakha hai, warna
  //     "Rs 8,000 se" -> "aath hazaar rupayese" ban jaata tha (space kha jaata tha).
  //     Unit ke baad \b bhi ZAROORI hai: bina uske "Rs 300 ki hai" me "k" ko
  //     unit maan liya jaata tha aur 300 ka "teen lakh rupayei" ban jaata tha.
  t = t.replace(
    /(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d+)?)(?:\s*(lakhs?|crores?|k|hazaar|thousand)\b)?/gi,
    (_, num, unit) => {
      const u = (unit || '').toLowerCase();
      const mult = u.startsWith('lakh') ? 100000 : u.startsWith('crore') ? 10000000 : u ? 1000 : 1;
      return `${hiNumber(Number(plain(num)) * mult)} rupaye`;
    }
  );

  // units ko poora bolo — "5 km" ko voice "paanch kay em" bol deti hai
  t = t
    .replace(/\b(\d+(?:\.\d+)?)\s*km\b/gi, '$1 kilometre')
    .replace(/\b(\d+(?:\.\d+)?)\s*kgs?\b/gi, '$1 kilo')
    .replace(/\b(\d+)\s*(?:hrs?|hours?)\b/gi, '$1 ghanta')
    .replace(/\b(\d+)\s*mins?\b/gi, '$1 minute')
    .replace(/\b(\d+)\s*sq\.?\s*ft\b/gi, '$1 square feet')
    .replace(/\bsq\.?\s*ft\.?\b/gi, 'square feet');   // "per sq ft" jaisa akela case

  // (c) time: 10:30 -> saadhe das baje  ("baje" hiTime khud lagata hai)
  t = t.replace(/\b(\d{1,2}):(\d{2})(?:\s*(?:am|pm|baje))?/gi, (_, h, m) => hiTime(h, m));

  // (d) percent
  t = t.replace(/([\d,]+(?:\.\d+)?)\s*%/g, (_, num) => `${hiNumber(plain(num))} percent`);

  // (e) range: "5-8 page" -> "paanch se aath page"
  t = t.replace(/\b(\d+)\s*-\s*(\d+)\b/g, (_, a, b) => `${hiNumber(a)} se ${hiNumber(b)}`);

  // (f) "45 lakh" / "2 crore" — unit ko waisa hi rehne do, number badlo
  t = t.replace(/\b([\d,]+(?:\.\d+)?)\s*(lakhs?|crores?)\b/gi, (_, num, u) =>
    `${hiNumber(plain(num))} ${u.toLowerCase().startsWith('lakh') ? 'lakh' : 'crore'}`
  );

  // (g) jo number bach gaya
  t = t.replace(/\b\d[\d,]*(?:\.\d+)?\b/g, (m) => {
    const clean = plain(m);
    if (clean.includes('.')) {
      const [a, b] = clean.split('.');
      return `${hiNumber(a)} point ${digitByDigit(b)}`;
    }
    // bahut lamba number = ID/account, usko digit-by-digit bolo
    if (clean.length > 7) return digitByDigit(clean);
    return hiNumber(clean);
  });

  return t
    .replace(/\brupees\b/gi, 'rupaye')
    .replace(/\b(mahine|saal|din|minute) ka se\b/gi, '$1 ka')  // "12,000/month se" ka natural roop
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Lambe jawab ko chhote hisson me todo.
 *
 * Browser TTS ek hi utterance me poora paragraph ek saans me bolta hai —
 * yeh sabse badi "robot" wali nishaani hai. Hum sentence-by-sentence bolte
 * hain aur beech me chhota gap dete hain, to bilkul insaan jaisa lagta hai.
 */
export function splitSentences(text, maxLen = 130) {
  if (!text) return [];
  const rough = String(text).match(/[^.!?।]+[.!?।]*/g) || [String(text)];
  const out = [];

  for (const piece of rough) {
    const s = piece.trim();
    if (!s) continue;
    if (s.length <= maxLen) {
      out.push(s);
      continue;
    }
    // bahut lamba sentence — comma pe todo (par tukde bahut chhote na ho)
    let buf = '';
    for (const part of s.split(/,\s*/)) {
      const candidate = buf ? `${buf}, ${part}` : part;
      if (candidate.length > maxLen && buf) {
        out.push(buf.trim());
        buf = part;
      } else {
        buf = candidate;
      }
    }
    if (buf.trim()) out.push(buf.trim());
  }
  return out.filter(Boolean);
}

