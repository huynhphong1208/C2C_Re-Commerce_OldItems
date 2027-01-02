import { NextRequest, NextResponse } from 'next/server';

const THIRTY_MINUTES = 30 * 60;
const THIRTY_DAYS = 30 * 24 * 60 * 60;

export function middleware(req: NextRequest) {
  const res = NextResponse.next();
  const isProd = process.env.NODE_ENV === 'production';
  const cookieBase = {
    path: '/',
    sameSite: 'lax' as const,
    secure: isProd,
    httpOnly: false,
  };

  // 1. Session ID trượt 30 phút
  const existingSid = req.cookies.get('rl_sid')?.value;
  const sid = existingSid || crypto.randomUUID();
  res.cookies.set('rl_sid', sid, {
    ...cookieBase,
    maxAge: THIRTY_MINUTES,
  });

  // 2. Referral code từ ?ref= hoặc /r/[code]
  const refParam = req.nextUrl.searchParams.get('ref')?.trim();
  const refPathMatch = req.nextUrl.pathname.match(/^\/r\/([A-Za-z0-9_-]+)$/);
  const refCode = refParam || refPathMatch?.[1];
  if (refCode) {
    res.cookies.set('rl_ref', refCode.toUpperCase(), {
      ...cookieBase,
      maxAge: THIRTY_DAYS,
    });
  }

  // 3. UTM tracking (last-click attribution, 30 ngày)
  const utmSource = req.nextUrl.searchParams.get('utm_source')?.trim();
  const utmMedium = req.nextUrl.searchParams.get('utm_medium')?.trim();
  const utmCampaign = req.nextUrl.searchParams.get('utm_campaign')?.trim();

  if (utmSource) {
    res.cookies.set(
      'rl_utm',
      JSON.stringify({
        source: utmSource.toLowerCase(),
        medium: (utmMedium || 'none').toLowerCase(),
        campaign: (utmCampaign || '').toLowerCase(),
        ts: Date.now(),
      }),
      {
        ...cookieBase,
        maxAge: THIRTY_DAYS,
      },
    );
  } else if (!req.cookies.get('rl_utm')?.value) {
    const referer = req.headers.get('referer');
    let source = 'direct';
    let medium = 'none';
    if (referer) {
      try {
        const refHost = new URL(referer).hostname.replace(/^www\./, '');
        const reqHost = req.nextUrl.hostname.replace(/^www\./, '');
        if (refHost && refHost !== reqHost) {
          source = refHost.toLowerCase();
          medium = 'referral';
        }
      } catch {
        // ignore invalid referer
      }
    }
    res.cookies.set(
      'rl_utm',
      JSON.stringify({
        source,
        medium,
        campaign: '',
        ts: Date.now(),
      }),
      {
        ...cookieBase,
        maxAge: THIRTY_DAYS,
      },
    );
  }

  return res;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|json|css|js|woff|woff2)$).*)',
  ],
};

