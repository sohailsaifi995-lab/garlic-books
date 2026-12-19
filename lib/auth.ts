export const COOKIE = 'gb_session';

export async function sessionToken(): Promise<string | null> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return null;
  const secret = process.env.AUTH_SECRET || 'garlic-books';
  const data = new TextEncoder().encode(`${pw}::${secret}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
