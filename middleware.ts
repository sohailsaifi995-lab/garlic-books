import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, sessionToken } from './lib/auth';

export async function middleware(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith('/login')) return NextResponse.next();
  const expected = await sessionToken();
  const got = req.cookies.get(COOKIE)?.value;
  if (expected && got === expected) return NextResponse.next();
  const url = new URL('/login', req.url);
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'] };
