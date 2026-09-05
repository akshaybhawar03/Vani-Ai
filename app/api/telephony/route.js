/**
 * app/api/telephony/route.js
 * ------------------------------------------------------------
 * Teen kaam karta hai:
 *
 *  GET   -> status. Dashboard ka "Help" tab yahi padhta hai.
 *           Koi secret bahar nahi jaata — sirf provider naam + ready flag.
 *
 *  POST  -> DO tarah ka POST aata hai:
 *           (a) Plivo/Exotel ka webhook (call uth gayi) -> XML wapas
 *           (b) Hamara dashboard "call lagao" bolta hai -> JSON wapas
 *           Farak Content-Type se pata chalta hai: webhook form-encoded
 *           bhejta hai, hamara dashboard JSON.
 *
 * Abhi browser demo mode default hai, to POST (b) seedha mana kar dega —
 * aur yahi sahi hai jab tak DLT registration nahi hua.
 */

import { telephonyStatus, placeCall, buildAnswerXml, PROVIDERS } from '../../../lib/telephony.js';
import { getBusiness } from '../../../config/business.js';
import { getLanguage } from '../../../lib/languages.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  const status = telephonyStatus();
  return Response.json({
    ...status,
    providers: Object.values(PROVIDERS).map((p) => ({ key: p.key, label: p.label, note: p.note })),
    hint:
      status.provider === 'browser'
        ? 'Browser demo mode — Rs 0. Client ko dikhane ke liye yahi sabse safe hai.'
        : status.canPlaceCalls
          ? 'Asli call ready hai. Yaad rahe: sirf consent wale numbers pe.'
          : 'Provider set hai par call band hai — neeche missing/compliance dekho.',
  });
}

export async function POST(req) {
  const type = (req.headers.get('content-type') || '').toLowerCase();

  // ---- (a) Provider ka webhook: call uth gayi, XML maang raha hai ----
  if (!type.includes('application/json')) {
    let businessId = null;
    let langKey = null;
    let mode = 'inbound';
    try {
      const form = await req.formData();
      const url = new URL(req.url);
      businessId = url.searchParams.get('business') || form.get('business') || null;
      langKey = url.searchParams.get('lang') || form.get('lang') || null;
      mode = url.searchParams.get('mode') || form.get('mode') || 'inbound';
    } catch {
      // form parse fail — default se kaam chala lo
    }

    const biz = getBusiness(businessId || undefined);
    const lang = getLanguage(langKey || 'hindi');

    return new Response(
      buildAnswerXml({
        agentName: biz.agentName,
        businessName: biz.name,
        businessId: biz.id,
        language: lang?.ttsLang || 'hi-IN',
        mode: mode,
      }),
      { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8' } }
    );
  }

  // ---- (b) Dashboard: "is number pe call lagao" ----
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  if (!body?.to) return Response.json({ error: '"to" (phone number) chahiye.' }, { status: 400 });

  const result = await placeCall({ 
    to: body.to,
    mode: body.mode || 'outbound',
    businessId: body.businessId,
    langKey: body.langKey
  });
  // Compliance/browser mode ko 409 bhejte hain — UI isse "band hai" dikha sakta hai
  return Response.json(result, { status: result.ok ? 200 : result.code === 'bad_number' ? 400 : 409 });
}
