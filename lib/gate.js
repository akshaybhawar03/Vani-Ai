/**
 * lib/gate.js
 * ------------------------------------------------------------
 * Access-code ka chhota sa helper. middleware.js (Edge runtime) aur
 * /api/gate (Node runtime) dono isi ko use karte hain — taaki hash
 * banane ka tareeka dono jagah bilkul same rahe.
 *
 * Sirf Web Crypto use kiya hai (Node ka 'crypto' nahi), kyunki Edge
 * runtime me Node modules nahi chalte.
 */

export const COOKIE = 'vaani_gate';

/** Cookie me asli password nahi, uska hash rakhte hain */
export async function hashCode(code) {
  const data = new TextEncoder().encode(`vaani:${code}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Taala laga hua hai ya nahi */
export function gateOff() {
  const code = String(process.env.APP_ACCESS_CODE || '').trim();
  const publicDemo = String(process.env.ALLOW_PUBLIC_DEMO || '').toLowerCase() === 'true';
  return !code || publicDemo;
}

/** UI ko batane ke liye — kaunsi haalat me hai */
export function gateMode() {
  if (!String(process.env.APP_ACCESS_CODE || '').trim()) return 'open_no_code';
  if (String(process.env.ALLOW_PUBLIC_DEMO || '').toLowerCase() === 'true') return 'open_public_demo';
  return 'locked';
}
