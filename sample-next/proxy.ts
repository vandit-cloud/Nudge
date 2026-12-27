import { NextResponse, type NextRequest } from 'next/server'

// Like a real app with a login: unknown addresses are redirected.
export function proxy(request: NextRequest) {
  const known = ['/', '/print'].includes(request.nextUrl.pathname) || request.nextUrl.pathname.startsWith('/_next')
  return known ? NextResponse.next() : NextResponse.redirect(new URL('/', request.url))
}
