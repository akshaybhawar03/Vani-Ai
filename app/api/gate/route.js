/**
 * app/api/gate/route.js
 * ------------------------------------------------------------
 * Login/logout. Bas itna:
 *   POST { code }  -> sahi hai to httpOnly cookie set, warna 401
 *   DELETE         -> cookie hatao (logout)
 *   GET            -> app ka taala kis haalat me hai
 *
 * Brute-force se bachne ke liye chhota throttle bhi hai. Serverless me
 * ye per-instance hai (poora bulletproof nahi), par 4-akshar wale code
 * ko random guess karne se rok deta hai.
 */

import { NextResponse } from 'next/server';
import { COOKIE, hashCode, gateMode } from '../../../lib/gate.js';

export const dynamic = 'force-dynamic';

const WINDOW_MS = 10 * 60 * 1000;   // 10 min
const MAX_TRIES = 8;
const tries = new Map();            // ip -> { n, first }

function tooMany(ip) {
  const now = Date.now();
  const rec = tries.get(ip);
  if (!rec || now - rec.first > WINDOW_MS) {
    tries.set(ip, { n: 1, first: now });
    return false;
  }
  rec.n += 1;
  return rec.n > MAX_TRIES;
}

function clientIp(req) {
  return (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
}

export async function GET() {
  return Response.json({ mode: gateMode(), locked: gateMode() === 'locked' });
}

export async function POST(req) {
  const real = String(process.env.APP_ACCESS_CODE || '').trim();
  if (!real) {
    return Response.json({ ok: true, note: 'APP_ACCESS_CODE set nahi hai — app pehle se khula hai.' });
  }

  const ip = clientIp(req);
  if (tooMany(ip)) {
    return Response.json({ error: 'Bahut baar galat code. 10 minute baad try karo.' }, { status: 429 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const given = String(body?.code || '').trim();
  if (!given) return Response.json({ error: 'Access code daalo.' }, { status: 400 });
  if (given !== real) return Response.json({ error: 'Galat access code.' }, { status: 401 });

  tries.delete(ip);

  // NextResponse use kiya hai (plain Response nahi) — cookie set karne ka
  // yahi tareeka Next me pakka chalta hai.
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await hashCode(real), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,        // 30 din
    secure: process.env.NODE_ENV === 'production',
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
  return res;
}
