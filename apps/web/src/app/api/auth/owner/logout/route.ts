import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { SCREEN_LOCK_COOKIE, TRUSTED_DEVICE_COOKIE } from '@/lib/victor/owner-auth';

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { forgetDevice?: boolean };
  const supabase = await createClient();
  await supabase.auth.signOut().catch(() => {});

  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SCREEN_LOCK_COOKIE);
  if (body.forgetDevice) {
    response.cookies.delete(TRUSTED_DEVICE_COOKIE);
  }
  return response;
}
