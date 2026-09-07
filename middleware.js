/**
 * middleware.js  (project root — Next.js isko khud uthata hai)
 * ------------------------------------------------------------
 * Ek chhota sa taala. Iske bina jo bhi aapka Vercel URL jaanta hai
 * wo /api/chat maar ke aapka Groq free-tier quota khatam kar sakta hai.
 *
 * Kaise chalta hai:
 *   APP_ACCESS_CODE khaali    -> sab khula (local dev me theek hai)
 *   APP_ACCESS_CODE bhara     -> pehle /login pe code daalo, phir dashboard
 *   ALLOW_PUBLIC_DEMO=true    -> taala band, sab khula (demo dene ke liye)
 *                                DEMO KE BAAD ISE false karna — warna quota jaayega
 *
 * Cookie me password nahi jaata — uska SHA-256 hash jaata hai, aur cookie
 * httpOnly hai to page ka JavaScript use padh bhi nahi sakta.
 */

import { NextResponse } from 'next/server';
import { COOKIE, hashCode, gateOff } from './lib/gate.js';

/** Ye raaste kabhi lock nahi hote, warna login hi nahi ho payega */
function isOpenPath(pathname) {
  return (
    pathname === '/login' ||
    pathname === '/api/gate' ||
    pathname.startsWith('/api/telephony/tts') ||
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt'
  );
}

/**
 * Plivo/Exotel ka webhook cookie nahi bhej sakta — usse 401 dena galat hoga,
 * call kat jaayegi. Wo POST form-encoded aata hai, hamara dashboard JSON bhejta hai.
 * Isliye sirf non-JSON POST ko chhoot di hai.
 *
 * Trade-off: koi bhi is URL pe form POST maar ke answer XML dekh sakta hai.
 * Usme na Groq ka kharcha hai na customer data — sirf swaagat wali line hai.
 * Phase 2 me isko Plivo ke signature (X-Plivo-Signature-V3) se verify karna.
 */
function isProviderWebhook(req) {
  return (
    req.nextUrl.pathname.startsWith('/api/telephony') &&
    req.method === 'POST' &&
    !(req.headers.get('content-type') || '').includes('application/json')
  );
}

export async function middleware(req) {
  const { pathname } = req.nextUrl;

  if (gateOff() || isOpenPath(pathname) || isProviderWebhook(req)) return NextResponse.next();

  const expected = await hashCode(String(process.env.APP_ACCESS_CODE).trim());
  if (req.cookies.get(COOKIE)?.value === expected) return NextResponse.next();

  // API ko redirect bhejna bekaar hai — fetch() HTML page nahi samajhta
  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'Locked. Pehle /login pe access code daalo.', code: 'locked' },
      { status: 401 }
    );
  }

  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

/**
 * Static files aur images ko chhod ke sab kuch check karo.
 * (matcher me regex hai — isko chhedne ki zaroorat nahi.)
 */
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
