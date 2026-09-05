import { buildSystemPrompt } from '../../../../lib/agent.js';
import { getBusiness } from '../../../../config/business.js';

// In-memory call session history
// Call UUID -> [{role: 'user', content: '...'}, {role: 'assistant', content: '...'}]
const sessions = new Map();

// Helper to escape XML
function xmlEscape(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function POST(req) {
  let form;
  try {
    form = await req.formData();
  } catch (err) {
    return new Response('Invalid form data', { status: 400 });
  }

  const callUuid = form.get('CallUUID');
  const recordUrl = form.get('RecordUrl');

  const url = new URL(req.url);
  const businessId = url.searchParams.get('businessId') || undefined;
  const language = url.searchParams.get('language') || 'hi-IN';
  const mode = url.searchParams.get('mode') || 'inbound';
  
  const biz = getBusiness(businessId);

  // XML response wrapper helper
  const sendPlivoXml = (speechText) => {
    const baseUrl = String(process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
    const turnUrl = `${baseUrl}/api/telephony/turn?businessId=${encodeURIComponent(businessId || '')}&amp;language=${encodeURIComponent(language)}&amp;mode=${encodeURIComponent(mode)}`;

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>`;
    
    if (speechText) {
      if (process.env.SARVAM_API_KEY) {
        xml += `\n  <Play>${baseUrl}/api/telephony/tts?text=${encodeURIComponent(speechText)}&amp;langKey=${encodeURIComponent(language)}</Play>`;
      } else {
        xml += `\n  <Speak language="en-IN" voice="WOMAN">${xmlEscape(speechText)}</Speak>`;
      }
    }

    // Har turn ke baad dobara record karo agle turn ke liye
    xml += `\n  <Record action="${turnUrl}" method="POST" maxLength="30" timeout="3" playBeep="true" />
</Response>`;

    return new Response(xml, { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  };

  if (!recordUrl) {
    // Agar empty recording aayi hai ya user chup tha, to dobara poochh lete hain
    return sendPlivoXml("Hello? Kya aap sun rahe hain?");
  }

  try {
    // 1. Download recording from Plivo
    const auth = Buffer.from(`${process.env.PLIVO_AUTH_ID}:${process.env.PLIVO_AUTH_TOKEN}`).toString('base64');
    const audioRes = await fetch(recordUrl, {
      headers: { Authorization: `Basic ${auth}` }
    });

    if (!audioRes.ok) {
      console.error('[turn] Failed to download recording:', audioRes.status);
      return sendPlivoXml("Maaf kijiye, mujhe awaaz theek se sunayi nahi di.");
    }
    
    const audioBuffer = await audioRes.arrayBuffer();

    // 2. Whisper STT using Groq
    const groqKey = process.env.GROQ_API_KEY;
    if (!groqKey) throw new Error('No GROQ_API_KEY');

    const formData = new FormData();
    formData.append('file', new Blob([audioBuffer], { type: 'audio/wav' }), 'audio.wav');
    formData.append('model', process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo');
    formData.append('response_format', 'json');
    formData.append('temperature', '0');
    // We can infer whisper lang from hi-IN -> hi
    const whisperLang = language.split('-')[0].toLowerCase();
    formData.append('language', whisperLang);

    const sttRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqKey}` },
      body: formData,
    });

    if (!sttRes.ok) {
      console.error('[turn] STT failed:', await sttRes.text());
      return sendPlivoXml("Main samajh nahi paayi, kya aap dobara bolenge?");
    }

    const sttData = await sttRes.json();
    let transcript = (sttData.text || '').trim();
    
    // Filter junk
    const junk = ['thank you for watching', 'thanks for watching', 'subscribe', 'please subscribe', 'thank you.', 'thank you', 'bye.', '...', 'music', '[music]', '(music)', 'शुक्रिया', 'धन्यवाद।'];
    if (junk.includes(transcript.toLowerCase())) {
        transcript = '';
    }

    if (!transcript) {
        return sendPlivoXml("Mujhe theek se aawaz nahi aayi, please dobara bolein.");
    }

    // 3. Conversation History Tracking
    if (!sessions.has(callUuid)) {
        sessions.set(callUuid, []);
    }
    const history = sessions.get(callUuid);
    history.push({ role: 'user', content: transcript });

    // Keep history small to fit contexts
    if (history.length > 20) history.splice(0, history.length - 20);

    // 4. Generate AI Reply using Groq LLM
    const systemPrompt = buildSystemPrompt({
        business: biz,
        langKey: language,
        mode: mode,
    });

    const llmRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${groqKey}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            model: process.env.GROQ_FAST_MODEL || process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
            messages: [{ role: 'system', content: systemPrompt }, ...history],
            temperature: 0.65,
            max_tokens: 500,
            frequency_penalty: 0.35,
            presence_penalty: 0.3
        })
    });

    if (!llmRes.ok) {
        console.error('[turn] LLM failed:', await llmRes.text());
        return sendPlivoXml("Maaf kijiye, system me koi dikkat aayi hai.");
    }

    const llmData = await llmRes.json();
    const replyText = llmData?.choices?.[0]?.message?.content || "Main samajh nahi paayi.";
    
    // Add reply to history
    history.push({ role: 'assistant', content: replyText });
    
    // Clean reply for speech (same logic as chat/route.js briefly)
    let spoken = replyText
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
      .replace(/\([^)]{0,40}\)/g, (m) => (/\d/.test(m) ? m : ''))
      .trim();

    // 5. Send Response
    return sendPlivoXml(spoken);

  } catch (err) {
    console.error('[turn] Exception:', err);
    return sendPlivoXml("Sorry, ek technical error aayi hai.");
  }
}
