/* Items and their photos: D1 holds the rows, R2 holds the JPEGs. Every query
   is limited to the signed-in user's own rows. */

import { HttpError, json } from './http.js';
import { cleanFields } from './fields.js';
import { tagPhotos, TAG_MODELS } from './tagging.js';

const MAX_PHOTOS = 6;
const TAG_PHOTOS = 3;
const MAX_BYTES = { full: 3_000_000, thumb: 400_000 };

const notFound = () => new HttpError(404, 'not_found', 'That item no longer exists.');
const photoKey = (userId, photoId, size) => `${userId}/${photoId}/${size}.jpg`;
const now = () => new Date().toISOString();

function present(row, photoIds) {
  const { user_id, upload_key, ...item } = row;
  return {
    ...item,
    favorite: !!row.favorite,
    colors: JSON.parse(row.colors),
    styles: JSON.parse(row.styles),
    seasons: JSON.parse(row.seasons),
    photos: photoIds,
  };
}

async function getRow(env, user, id) {
  const row = await env.WARDROBE_DB.prepare('SELECT * FROM items WHERE id = ? AND user_id = ?').bind(id, user.id).first();
  if (!row) throw notFound();
  return row;
}

async function photoIds(env, itemId) {
  const { results } = await env.WARDROBE_DB.prepare('SELECT id FROM photos WHERE item_id = ? ORDER BY position, created_at').bind(itemId).all();
  return results.map(p => p.id);
}

async function itemResponse(env, user, id, status) {
  return json({ item: present(await getRow(env, user, id), await photoIds(env, id)) }, status);
}

async function readJpeg(form, size) {
  const file = form.get(size);
  if (!file || typeof file === 'string') throw new HttpError(400, 'no_photo', 'The photo is missing.');
  if (file.size > MAX_BYTES[size]) throw new HttpError(413, 'photo_too_big', 'The photo is too large.');
  const buffer = await file.arrayBuffer();
  const head = new Uint8Array(buffer, 0, Math.min(3, buffer.byteLength));
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) throw new HttpError(415, 'not_jpeg', 'The photo must be a JPEG.');
  return buffer;
}

async function readForm(request) {
  try {
    return await request.formData();
  } catch {
    throw new HttpError(400, 'bad_form', 'The upload could not be read.');
  }
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, 'bad_json', 'The request could not be read.');
  }
}

async function storePhoto(env, user, form) {
  const [full, thumb] = [await readJpeg(form, 'full'), await readJpeg(form, 'thumb')];
  const id = crypto.randomUUID();
  const options = { httpMetadata: { contentType: 'image/jpeg' } };
  await Promise.all([
    env.WARDROBE_PHOTOS.put(photoKey(user.id, id, 'full'), full, options),
    env.WARDROBE_PHOTOS.put(photoKey(user.id, id, 'thumb'), thumb, options),
  ]);
  return id;
}

async function removePhotoFiles(env, user, ids) {
  if (ids.length) await env.WARDROBE_PHOTOS.delete(ids.flatMap(id => [photoKey(user.id, id, 'full'), photoKey(user.id, id, 'thumb')]));
}

export async function listItems({ env, user }) {
  const [items, photos] = await env.WARDROBE_DB.batch([
    env.WARDROBE_DB.prepare('SELECT * FROM items WHERE user_id = ? ORDER BY created_at DESC').bind(user.id),
    env.WARDROBE_DB.prepare('SELECT id, item_id FROM photos WHERE user_id = ? ORDER BY position, created_at').bind(user.id),
  ]);
  const byItem = new Map();
  for (const p of photos.results) byItem.set(p.item_id, [...(byItem.get(p.item_id) || []), p.id]);
  return json({ items: items.results.map(r => present(r, byItem.get(r.id) || [])) });
}

/* upload_key is made by the browser, so a retried upload returns the first
   item instead of creating a duplicate. */
export async function createItem({ request, env, user }) {
  const form = await readForm(request);
  const key = form.get('upload_key');
  if (typeof key !== 'string' || !/^[\w-]{8,64}$/.test(key)) throw new HttpError(400, 'bad_form', 'The upload could not be read.');
  const existing = () => env.WARDROBE_DB.prepare('SELECT id FROM items WHERE user_id = ? AND upload_key = ?').bind(user.id, key).first();
  const before = await existing();
  if (before) return itemResponse(env, user, before.id);

  const photoId = await storePhoto(env, user, form);
  const id = crypto.randomUUID();
  const t = now();
  try {
    await env.WARDROBE_DB.batch([
      env.WARDROBE_DB.prepare('INSERT INTO items (id, user_id, upload_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(id, user.id, key, t, t),
      env.WARDROBE_DB.prepare('INSERT INTO photos (id, item_id, user_id, position, created_at) VALUES (?, ?, ?, 0, ?)').bind(photoId, id, user.id, t),
    ]);
  } catch (e) {
    await removePhotoFiles(env, user, [photoId]);
    const winner = await existing();
    if (winner) return itemResponse(env, user, winner.id);
    throw e;
  }
  return itemResponse(env, user, id, 201);
}

async function updateRow(env, user, id, values, onlyIfUpdatedAt) {
  const set = { ...values, updated_at: now() };
  const columns = Object.keys(set);
  const guard = onlyIfUpdatedAt ? ' AND updated_at = ?' : '';
  const { meta } = await env.WARDROBE_DB
    .prepare(`UPDATE items SET ${columns.map(c => `${c} = ?`).join(', ')} WHERE id = ? AND user_id = ?${guard}`)
    .bind(...Object.values(set), id, user.id, ...(onlyIfUpdatedAt ? [onlyIfUpdatedAt] : [])).run();
  return meta.changes > 0;
}

export async function updateItem({ request, env, user, params: [id] }) {
  await getRow(env, user, id);
  const body = await readJson(request);
  const values = cleanFields(body);
  if (values.type) values.status = 'tagged';
  for (const flag of ['favorite', 'archived']) {
    if (flag in body && typeof body[flag] !== 'boolean') throw new HttpError(400, 'invalid_field', `"${flag}" must be true or false.`);
  }
  if ('favorite' in body) values.favorite = body.favorite ? 1 : 0;
  if ('archived' in body) values.archived_at = body.archived ? now() : null;
  await updateRow(env, user, id, values);
  return itemResponse(env, user, id);
}

export async function deleteItem({ env, user, params: [id] }) {
  await getRow(env, user, id);
  const ids = await photoIds(env, id);
  await env.WARDROBE_DB.batch([
    env.WARDROBE_DB.prepare('DELETE FROM photos WHERE item_id = ?').bind(id),
    env.WARDROBE_DB.prepare('DELETE FROM items WHERE id = ? AND user_id = ?').bind(id, user.id),
  ]);
  await removePhotoFiles(env, user, ids);
  return json({ ok: true });
}

export async function tagItem({ env, user, params: [id] }) {
  const row = await getRow(env, user, id);
  const ids = (await photoIds(env, id)).slice(0, TAG_PHOTOS);
  const files = await Promise.all(ids.map(p => env.WARDROBE_PHOTOS.get(photoKey(user.id, p, 'full'))));
  const buffers = await Promise.all(files.filter(Boolean).map(f => f.arrayBuffer()));
  if (!buffers.length) throw new HttpError(409, 'no_photo', 'This item has no photo to tag.');
  const model = TAG_MODELS.includes(user.tag_model) ? user.tag_model : 'claude-sonnet-5-6';
  let values;
  try {
    values = cleanFields(await tagPhotos(env, model, buffers));
  } catch (e) {
    if (row.status === 'untagged' && e.code !== 'not_configured') await updateRow(env, user, id, { status: 'failed' }, row.updated_at);
    throw e;
  }
  // A name someone typed is worth more than a generated one
  if (row.name) delete values.name;
  if (!await updateRow(env, user, id, { ...values, status: 'tagged' }, row.updated_at)) {
    throw new HttpError(409, 'changed', 'You changed this item while it was being tagged, so your version was kept.');
  }
  return itemResponse(env, user, id);
}

export async function addPhoto({ request, env, user, params: [id] }) {
  await getRow(env, user, id);
  if ((await photoIds(env, id)).length >= MAX_PHOTOS) throw new HttpError(409, 'too_many_photos', `An item can have at most ${MAX_PHOTOS} photos.`);
  const photoId = await storePhoto(env, user, await readForm(request));
  await env.WARDROBE_DB
    .prepare('INSERT INTO photos (id, item_id, user_id, position, created_at) SELECT ?, ?, ?, COALESCE(MAX(position), -1) + 1, ? FROM photos WHERE item_id = ?')
    .bind(photoId, id, user.id, now(), id).run();
  return itemResponse(env, user, id, 201);
}

async function ownPhoto(env, user, itemId, photoId) {
  await getRow(env, user, itemId);
  const ids = await photoIds(env, itemId);
  if (!ids.includes(photoId)) throw new HttpError(404, 'not_found', 'That photo no longer exists.');
  return ids;
}

export async function makeMainPhoto({ env, user, params: [id, photoId] }) {
  const ids = await ownPhoto(env, user, id, photoId);
  const order = [photoId, ...ids.filter(p => p !== photoId)];
  await env.WARDROBE_DB.batch(order.map((p, i) => env.WARDROBE_DB.prepare('UPDATE photos SET position = ? WHERE id = ?').bind(i, p)));
  return itemResponse(env, user, id);
}

export async function deletePhoto({ env, user, params: [id, photoId] }) {
  const ids = await ownPhoto(env, user, id, photoId);
  if (ids.length === 1) throw new HttpError(409, 'last_photo', 'An item needs at least one photo.');
  await env.WARDROBE_DB.prepare('DELETE FROM photos WHERE id = ?').bind(photoId).run();
  await removePhotoFiles(env, user, [photoId]);
  return itemResponse(env, user, id);
}

export async function servePhoto({ env, user, params: [photoId, size] }) {
  // The user's id is part of the key, so another user's photo id finds nothing
  const file = await env.WARDROBE_PHOTOS.get(photoKey(user.id, photoId, size));
  if (!file) throw new HttpError(404, 'not_found', 'That photo no longer exists.');
  return new Response(file.body, {
    headers: {
      'content-type': 'image/jpeg',
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, max-age=31536000, immutable',
    },
  });
}
