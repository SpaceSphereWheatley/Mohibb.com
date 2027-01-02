/* ============================================================
   /api/wardrobe/* — the API behind mohibb.com/wardrobe/.
   Cloudflare Access guards this path; see functions/README.md.
   ============================================================ */

import { HttpError, json } from '../../_lib/wardrobe/http.js';
import { requireUser } from '../../_lib/wardrobe/auth.js';
import { TAG_MODELS } from '../../_lib/wardrobe/tagging.js';
import {
  listItems, createItem, updateItem, deleteItem, tagItem, addPhoto, makeMainPhoto, deletePhoto, servePhoto, readJson,
} from '../../_lib/wardrobe/items.js';

const ID = '([0-9a-f-]{36})';

const ROUTES = [
  // Opening this page is what makes Access show its sign-in; then it goes back to the app
  ['GET', 'login', ({ request }) => Response.redirect(new URL('/wardrobe/', request.url).href, 302)],
  ['GET', 'me', ({ user }) => json({ email: user.email, tag_model: user.tag_model })],
  ['PATCH', 'me', saveSettings],
  ['GET', 'items', listItems],
  ['POST', 'items', createItem],
  ['PATCH', `items/${ID}`, updateItem],
  ['DELETE', `items/${ID}`, deleteItem],
  ['POST', `items/${ID}/tag`, tagItem],
  ['POST', `items/${ID}/photos`, addPhoto],
  ['POST', `items/${ID}/photos/${ID}/main`, makeMainPhoto],
  ['DELETE', `items/${ID}/photos/${ID}`, deletePhoto],
  ['GET', `photos/${ID}/(full|thumb)`, servePhoto],
].map(([method, pattern, handler]) => ({ method, pattern: new RegExp(`^${pattern}$`), handler }));

async function saveSettings({ request, env, user }) {
  const { tag_model: model } = await readJson(request) || {};
  if (!TAG_MODELS.includes(model)) throw new HttpError(400, 'invalid_field', 'Unknown model.');
  await env.WARDROBE_DB.prepare('UPDATE users SET tag_model = ? WHERE id = ?').bind(model, user.id).run();
  return json({ email: user.email, tag_model: model });
}

export async function onRequest({ request, env }) {
  try {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/wardrobe\/?/, '').replace(/\/$/, '');
    // The Access cookie is sent by the browser on its own, so changes must come from our own page
    if (request.method !== 'GET' && request.headers.get('origin') !== url.origin) {
      throw new HttpError(403, 'wrong_origin', 'This request did not come from the wardrobe page.');
    }
    const user = await requireUser(request, env);
    for (const route of ROUTES) {
      const match = route.method === request.method && path.match(route.pattern);
      if (match) return await route.handler({ request, env, user, params: match.slice(1) });
    }
    throw new HttpError(404, 'not_found', 'Not found.');
  } catch (e) {
    if (e instanceof HttpError) return json({ error: { code: e.code, message: e.message } }, e.status);
    console.error('Wardrobe API error', e.stack || e);
    return json({ error: { code: 'server_error', message: 'Something went wrong. Try again.' } }, 500);
  }
}
