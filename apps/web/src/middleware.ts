import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // If Supabase URL or anon key is not configured, redirect all routes to /setup
  if (!supabaseUrl || !supabaseAnonKey) {
    if (!pathname.startsWith('/setup') && !pathname.startsWith('/api/setup')) {
      const setupUrl = request.nextUrl.clone();
      setupUrl.pathname = '/setup';
      return NextResponse.redirect(setupUrl);
    }
    return NextResponse.next();
  }

  // Allow /setup and /api/setup even if configured
  if (pathname.startsWith('/setup') || pathname.startsWith('/api/setup')) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // IMPORTANT: Do not run complex code between createServerClient and supabase.auth.getUser()
  const authHeader = request.headers.get('authorization');
  let user = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const { data } = await supabase.auth.getUser(token);
    user = data.user;
  }
  if (!user) {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  }

  // Public routes exempt from session check (all other pages including /dashboard and all non-auth /api/* require auth)
  // POST /api/devices/pair handles its own auth: `create` requires owner session, `claim` requires valid expiring 6-digit code
  const isPublicRoute =
    pathname === '/login' ||
    pathname === '/setup' ||
    pathname.startsWith('/api/auth') ||
    (pathname === '/api/devices/pair' && request.method === 'POST') ||
    (pathname === '/api/victor/gateway' &&
      (request.method === 'GET' || request.method === 'OPTIONS'));

  const screenLocked = request.cookies.get('victor_screen_locked')?.value === '1';

  // If user is not authenticated (or screen is locked) and trying to access a protected route
  if ((!user || screenLocked) && !isPublicRoute) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Unauthorized: Valid session required.' },
        { status: 401 }
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    return NextResponse.redirect(loginUrl);
  }

  // If user is authenticated (and not screen-locked) and navigating to login, redirect to Command Centre
  if (user && !screenLocked && pathname === '/login') {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = '/command';
    return NextResponse.redirect(homeUrl);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - static asset extensions
     */
    '/((?!_next/static|_next/image|favicon.ico|manifest\\.json|sw\\.js|offline\\.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|glb)$).*)',
  ],
};
