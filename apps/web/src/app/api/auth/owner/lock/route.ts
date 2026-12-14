import { NextResponse } from 'next/server';
import { SCREEN_LOCK_COOKIE } from '@/lib/victor/owner-auth';

export async function POST() {
  const response = NextResponse.json({ ok: true, locked: true });
  response.cookies.set(SCREEN_LOCK_COOKIE, '1', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
  return response;
}
