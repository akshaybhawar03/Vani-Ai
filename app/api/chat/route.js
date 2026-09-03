/**
 * app/api/chat/route.js
 * ------------------------------------------------------------
 * Agent ka dimaag — server side.
 *
 * Yeh route ZAROORI hai. Groq ko browser se seedha call karna galat hoga
 * kyunki tab aapki API key har visitor ko dikh jaayegi (page source me).
 * Isliye browser -> yeh route -> Groq. Key sirf server pe rehti hai.
 *
 * Do kaam karta hai:
 *   action: "reply"   -> agla jawab banao (call ke dauraan, har turn pe)
 *   action: "extract" -> call khatam hone pe transcript se structured lead nikalo
 */

import { buildSystemPrompt, buildExtractionPrompt } from '../../../lib/agent.js';
import { getBusiness } from '../../../config/business.js';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';

/**
 * Groq purane model band kar deta hai (llama-3.3-70b-versatile 16 Aug 2026 ko
 * free tier se hat gaya — 404 "model_not_found"). Ek hardcoded naam rakhna
 * matlab ek din demo beech me mar jaayega. Isliye list rakhi hai: pehla
 * try karo, 404 aaye to agla. Jo chala wo yaad rakh liya jaata hai.
 *
 * Apna model chalana ho to .env.local me GROQ_MODEL / GROQ_FAST_MODEL daal do.
 */
const CANDIDATES = {
  smart: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile'],
  fast: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'llama-3.1-8b-instant'],
};

// Jo model chal gaya — process zinda rehne tak yaad (har call pe dobara khoj na kare)
const working = { smart: null, fast: null };
// Jo model 404 de chuka — usko dobara try karna bekaar latency hai
const dead = new Set();

function modelList(kind) {
  const forced = String(process.env[kind === 'fast' ? 'GROQ_FAST_MODEL' : 'GROQ_MODEL'] || '').trim();
  const order = [];
  for (const m of [working[kind], forced, ...CANDIDATES[kind]]) {
    if (m && !order.includes(m) && !dead.has(m)) order.push(m);
  }
  // sab dead nikle to bhi kuch to try karna hai
  return order.length ? order : [CANDIDATES[kind][0]];
}

/** Model hat gaya hai ya galat naam hai — dono me agla try karna chahiye */
function isModelGone(status, raw = '') {
  return status === 404 || (status === 400 && /model_not_found|decommission|does not exist/i.test(raw));
}

/** Groq kisi param ko na maane to hum wahi request bina us param ke dobara bhejte hain */
function isParamUnsupported(status, raw = '') {
  return status === 400 && /reasoning_format|reasoning_effort|unsupported|unrecognized|not supported/i.test(raw);
}

/**
 * Reasoning model ka "sochna" content se hataao.
 *
 * YEH SABSE BADI WAJAH THI ki jawab ulta-pulta aa raha tha:
 * openai/gpt-oss ek reasoning model hai, aur Groq ka default `reasoning_format`
 * "raw" hai — matlab model ka andar ka sochna SEEDHA content me aa jaata hai
 * (<think>...</think> ya harmony channel markers). Phir TTS wahi sochna bol deta
 * tha, aur asli jawab max_tokens khatam hone pe kat jaata tha.
 *
 * Ab hum request me reasoning_format: "hidden" bhejte hain. Yeh function
 * doosri line ka bachaav hai — kisi doosre model pe bhi kachra na nikle.
 */
function stripReasoning(text) {
  if (!text) return '';
  let t = String(text);

  // harmony format: <|channel|>analysis<|message|>soch<|start|>assistant<|channel|>final<|message|>JAWAB
  if (t.includes('<|channel|>')) {
    const i = t.lastIndexOf('<|message|>');
    if (i !== -1) t = t.slice(i + '<|message|>'.length);
  }
  // kabhi bina markers ke aata hai: "analysis... assistantfinal JAWAB"
  const af = t.lastIndexOf('assistantfinal');
  if (af !== -1) t = t.slice(af + 'assistantfinal'.length);

  return t
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    // tag band hua hi nahi (tokens khatam) — jo bacha wo soch hi hai, kaat do
    .replace(/<think>[\s\S]*$/i, '')
    .replace(/<\|[a-z_]+\|>/gi, '')
    .trim();
}

/**
 * TTS ke liye text saaf karo.
 * LLM kabhi-kabhi markdown ya emoji ghusa deta hai. Browser TTS usko
 * literally bol deta hai ("asterisk asterisk namaste") — bahut bura lagta hai.
 */
function cleanForSpeech(text) {
  if (!text) return '';
  return (
    text
      // markdown bold/italic/code
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/`{1,3}([^`]*)`{1,3}/g, '$1')
      // headings aur list markers
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/^\s*\d+\.\s+/gm, '')
      // emoji aur pictographs
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
      // "Riya:" jaisa speaker label agar model laga de
      .replace(/^\s*[A-Z][a-zA-Z]{1,14}\s*:\s*/, '')
      // stage directions *smiles*
      .replace(/\([^)]{0,40}\)/g, (m) => (/\d/.test(m) ? m : ''))
      .replace(/\s{2,}/g, ' ')
      .trim()
  );
}

/**
 * Safety net: model bahut lamba likh de to kaat dete hain.
 *
 * Pehle yeh 3 sentence / 60 shabd pe kaat raha tha — bahut aggressive tha.
 * Jab koi poochhta "fees kitni hai aur timing kya hai", jawab beech me
 * kat jaata tha aur agent "static" lagta tha. Ab 4 sentence / 90 shabd.
 */
function enforceBrevity(text, maxSentences = 4, maxWords = 90) {
  if (!text) return '';
  const words = text.split(/\s+/);
  let out = text;

  const sentences = text.match(/[^.!?।]+[.!?।]*/g);
  if (sentences && sentences.length > maxSentences) {
    out = sentences.slice(0, maxSentences).join(' ').trim();
  }
  const w = out.split(/\s+/);
  if (w.length > maxWords) {
    out = w.slice(0, maxWords).join(' ').replace(/[,;:]$/, '') + '.';
  }
  return out.trim() || text.split(/\s+/).slice(0, maxWords).join(' ');
}

async function callGroq({
  apiKey,
  model,
  messages,
  temperature,
  maxTokens,
  jsonMode,
  reasoning = true,
  penalties = false,
}) {
  const controller = new AbortController();
  // Voice call me 20 second se zyada intezaar useless hai
  const timer = setTimeout(() => controller.abort(), 20000);

  const payload = {
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    // Halka penalty = agent wahi line dobara-dobara nahi bolta
    ...(penalties ? { frequency_penalty: 0.35, presence_penalty: 0.3 } : {}),
  };

  // Reasoning model ka sochna alag rakho, warna wo bola jaane wale text me ghus jaata hai.
  // "low" effort isliye ki voice call me latency sabse zyada matter karti hai.
  if (reasoning && /gpt-oss|deepseek|qwen|-r1|kimi/i.test(model)) {
    payload.reasoning_format = 'hidden';
    if (/gpt-oss/i.test(model)) payload.reasoning_effort = 'low';
  }

  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const raw = await res.text();

    if (!res.ok) {
      // Free tier ki sabse aam dikkat — rate limit
      if (res.status === 429) {
        return { ok: false, status: 429, error: 'Groq ka free-tier rate limit lag gaya. 30-60 second ruk kar dobara try karo.' };
      }
      if (res.status === 401) {
        return { ok: false, status: 401, error: 'GROQ_API_KEY galat hai ya expire ho gayi. console.groq.com/keys se nayi banao.' };
      }
      return { ok: false, status: res.status, raw, error: `Groq error ${res.status}: ${raw.slice(0, 300)}` };
    }

    const data = JSON.parse(raw);
    const content = data?.choices?.[0]?.message?.content ?? '';
    return { ok: true, content, usage: data?.usage || null, model };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { ok: false, status: 504, error: 'Groq ne 20 second me jawab nahi diya. Dobara try karo.' };
    }
    return { ok: false, status: 500, error: `Network error: ${err.message}` };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * callGroq ka wrapper — model band ho gaya ho to chupchaap agla model try karo.
 * Rate limit (429) ya galat key (401) pe retry NAHI karte, wahan model badalne
 * se kuch nahi hoga.
 */
async function callGroqSmart({ kind, ...args }) {
  const models = modelList(kind);
  let last = null;

  for (const model of models) {
    let res = await callGroq({ ...args, model });

    // Groq ne reasoning wala param na maana? Wahi model, bina us param ke.
    if (!res.ok && isParamUnsupported(res.status, res.raw)) {
      res = await callGroq({ ...args, model, reasoning: false });
    }

    if (res.ok) {
      working[kind] = model;
      return res;
    }
    last = res;
    if (!isModelGone(res.status, res.raw)) return res;
    // ye model ab nahi hai — aage isko skip karo (warna har turn pe 404 ka wait)
    dead.add(model);
    if (working[kind] === model) working[kind] = null;
  }

  return {
    ...last,
    error:
      `Groq pe ye model nahi mile: ${models.join(', ')}. ` +
      `Groq ne purane model band kar diye honge — console.groq.com/docs/models se chaalu naam dekh ke ` +
      `.env.local me GROQ_MODEL daal do.`,
  };
}


export async function POST(req) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: 'GROQ_API_KEY set nahi hai. .env.local me daalo (ya Vercel ke Environment Variables me), phir redeploy karo.' },
      { status: 500 }
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const {
    action = 'reply',
    businessId,
    langKey = 'hinglish',
    mode = 'inbound',
    messages = [],
    context = {},
    fast = false,
  } = body;

  const business = getBusiness(businessId);

  // ---------- Call khatam: transcript se lead nikalo ----------
  if (action === 'extract') {
    const transcript = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => `${m.role === 'user' ? 'INSAAN' : business.agentName}: ${m.content}`)
      .join('\n');

    if (!transcript.trim()) {
      return Response.json({ error: 'Transcript khaali hai — kuch extract karne ko nahi.' }, { status: 400 });
    }

    const result = await callGroqSmart({
      kind: 'smart',
      apiKey,
      messages: [
        { role: 'system', content: buildExtractionPrompt(business) },
        { role: 'user', content: transcript },
      ],
      temperature: 0,
      // reasoning_format "hidden" hone ke baad bhi reasoning tokens budget me
      // ginte hain — isliye extraction ko khula haath diya hai, warna JSON
      // aadha aa kar parse fail hota hai.
      maxTokens: 1400,
      jsonMode: true,
    });

    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });

    try {
      // jsonMode hone ke baad bhi defensive parse — model kabhi fence laga deta hai
      const cleaned = stripReasoning(result.content)
        .replace(/^```(?:json)?/i, '')
        .replace(/```$/, '')
        .trim();
      const lead = JSON.parse(cleaned);
      return Response.json({ lead, usage: result.usage });
    } catch {
      return Response.json(
        { error: 'Model ne valid JSON nahi diya.', raw: result.content.slice(0, 500) },
        { status: 502 }
      );
    }
  }

  // ---------- Normal turn: agla jawab banao ----------
  const systemPrompt = buildSystemPrompt({ business, langKey, mode, context });

  // Sirf pichhle 20 turn bhejte hain. Poori history bhejne se
  // latency badhti hai aur free-tier ka token limit jaldi khatam hota hai.
  const history = messages
    .filter((m) => m && typeof m.content === 'string' && m.content.trim())
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content }));

  const result = await callGroqSmart({
    kind: fast ? 'fast' : 'smart',
    apiKey,
    messages: [{ role: 'system', content: systemPrompt }, ...history],
    // Thoda temperature rakha hai warna agent robot jaisa repeat karta hai
    temperature: 0.65,
    // 160 tokens bahut kam tha: reasoning model pehle sochta hai, aur us
    // sochne me hi budget khatam ho jaata tha — isliye jawab adhoora aata tha.
    // Bolne wali brevity enforceBrevity() sambhalta hai, max_tokens ko nahi.
    maxTokens: 420,
    penalties: true,
  });

  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });

  const spoken = enforceBrevity(cleanForSpeech(stripReasoning(result.content)));

  if (!spoken) {
    return Response.json(
      { error: 'Model sirf soch ke ruk gaya, jawab nahi diya. Dobara boliye — ya left me "Fast model" on kar do.' },
      { status: 502 }
    );
  }

  return Response.json({
    reply: spoken,
    // Debugging ke liye — UI me dikhta nahi, par network tab me dekh sakte ho
    raw: result.content !== spoken ? result.content : undefined,
    usage: result.usage,
    model: result.model,
  });
}

/**
 * Health check — Help tab isko padhta hai.
 * Key lagi ho to Groq se poochh bhi lete hain ki abhi kaun-kaun se model
 * chaalu hain. Isse "model_not_found" wali dikkat 10 second me pakdi jaati hai.
 */
export async function GET() {
  const apiKey = process.env.GROQ_API_KEY;
  const out = {
    ok: true,
    configured: Boolean(apiKey),
    model: modelList('smart')[0],
    fastModel: modelList('fast')[0],
    tried: { smart: modelList('smart'), fast: modelList('fast') },
  };

  if (!apiKey) return Response.json(out);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(GROQ_MODELS_URL, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      const ids = (data?.data || []).map((m) => m.id).filter(Boolean).sort();
      out.available = ids;
      // hamara pehla choice asli me maujood hai ya nahi
      out.modelOk = ids.includes(out.model);
      if (!out.modelOk) {
        out.warning = `"${out.model}" aapke account pe nahi hai. Ye chaalu hain: ${ids
          .filter((id) => !/whisper|tts|guard/i.test(id))
          .slice(0, 8)
          .join(', ')}`;
      }
    } else if (res.status === 401) {
      out.keyValid = false;
      out.warning = 'GROQ_API_KEY galat ya expire ho gayi hai.';
    }
  } catch {
    // model list na mile to koi baat nahi — health check fail nahi karna chahiye
  }

  return Response.json(out);
}
