/* Cloudflare Access sits in front of /api/wardrobe/*. The signed token it adds
   is verified here as well, because *.pages.dev addresses reach the same
   Functions without passing through Access. Anything missing or wrong fails closed. */

import { HttpError } from './http.js';

const KEY_TTL_MS = 60 * 60 * 1000;
const KEY_MIN_REFRESH_MS = 60 * 1000;
const CLOCK_SKEW_S = 60;
let keyCache = { domain: null, fetchedAt: 0, keys: [] };

function b64urlBytes(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

function decodeJson(part) {
  return JSON.parse(new TextDecoder().decode(b64urlBytes(part)));
}

async function findKey(domain, kid) {
  const age = Date.now() - keyCache.fetchedAt;
  const fresh = keyCache.domain === domain && age < KEY_TTL_MS;
  let jwk = fresh ? keyCache.keys.find(k => k.kid === kid) : null;
  // An unknown kid usually means Access rotated its keys, so look again, but not on every request
  if (!jwk && (!fresh || age > KEY_MIN_REFRESH_MS)) {
    const r = await fetch(`${domain}/cdn-cgi/access/certs`);
    if (!r.ok) throw new HttpError(503, 'auth_unavailable', 'Could not check your sign-in. Try again.');
    keyCache = { domain, fetchedAt: Date.now(), keys: (await r.json()).keys || [] };
    jwk = keyCache.keys.find(k => k.kid === kid);
  }
  return jwk;
}

export async function verifyAccessToken(token, domain, audience) {
  const denied = () => new HttpError(401, 'signed_out', 'Please sign in.');
  const parts = (token || '').split('.');
  if (parts.length !== 3) throw denied();
  let header, payload, signature;
  try {
    header = decodeJson(parts[0]);
    payload = decodeJson(parts[1]);
    signature = b64urlBytes(parts[2]);
  } catch {
    throw denied();
  }
  if (header.alg !== 'RS256') throw denied();
  const jwk = await findKey(domain, header.kid);
  if (!jwk) throw denied();
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, alg, false, ['verify']);
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  if (!await crypto.subtle.verify(alg, key, signature, signed)) throw denied();
  const now = Date.now() / 1000;
  const audiences = [].concat(payload.aud || []);
  if (payload.iss !== domain || !audiences.includes(audience)) throw denied();
  if (!(payload.exp > now - CLOCK_SKEW_S) || payload.nbf > now + CLOCK_SKEW_S) throw denied();
  if (typeof payload.email !== 'string' || !payload.email) throw denied();
  return payload.email.toLowerCase();
}

async function signedInEmail(request, env) {
  const { hostname } = new URL(request.url);
  if (env.WARDROBE_DEV_USER && (hostname === 'localhost' || hostname === '127.0.0.1')) {
    return env.WARDROBE_DEV_USER.toLowerCase();
  }
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) {
    throw new HttpError(503, 'not_configured', 'Sign-in is not set up yet.');
  }
  return verifyAccessToken(
    request.headers.get('cf-access-jwt-assertion'), env.ACCESS_TEAM_DOMAIN.replace(/\/+$/, ''), env.ACCESS_AUD,
  );
}

export async function requireUser(request, env) {
  const email = await signedInEmail(request, env);
  if (!env.WARDROBE_DB || !env.WARDROBE_PHOTOS) {
    throw new HttpError(503, 'not_configured', 'Storage is not set up yet.');
  }
  const find = () => env.WARDROBE_DB.prepare('SELECT id, email, tag_model FROM users WHERE email = ?').bind(email).first();
  const user = await find();
  if (user) return user;
  await env.WARDROBE_DB.prepare('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING')
    .bind(crypto.randomUUID(), email, new Date().toISOString()).run();
  return find();
}
