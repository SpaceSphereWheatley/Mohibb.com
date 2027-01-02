import { api, photoUrl, LOGIN_URL, DATA_CACHE } from './api.js';
import { preparePhoto } from './images.js';
import { makeZip } from './zip.js';
import {
  TYPES, COLORS, PATTERNS, MATERIALS, WEIGHTS, SLEEVES, FORMALITY, STYLES, SEASONS, FITS,
} from './vocabulary.js';

const $ = id => document.getElementById(id);
const COLOR_HEX = Object.fromEntries(COLORS.map(c => [c.value, c.hex]));
const colorNames = COLORS.map(c => c.value);
const SPELLING = { gray: 'grey', fall: 'autumn' };
const words = v => SPELLING[v] || v.replaceAll('-', ' ');
const label = v => words(v)[0].toUpperCase() + words(v).slice(1);

const FIELDS = [
  { key: 'name', label: 'Name', text: 100, full: true },
  { key: 'type', label: 'Type', options: TYPES.map(t => t.value) },
  { key: 'subtype', label: 'Kind', text: 50 },
  { key: 'primary_color', label: 'Main colour', options: colorNames },
  { key: 'pattern', label: 'Pattern', options: PATTERNS },
  { key: 'colors', label: 'All colours', many: colorNames },
  { key: 'material', label: 'Fabric', options: MATERIALS },
  { key: 'weight', label: 'Fabric weight', options: WEIGHTS },
  { key: 'sleeve', label: 'Sleeves', options: SLEEVES },
  { key: 'fit', label: 'Fit', options: FITS },
  { key: 'formality', label: 'Formality', options: FORMALITY },
  { key: 'brand', label: 'Brand', text: 100 },
  { key: 'seasons', label: 'Seasons', many: SEASONS },
  { key: 'styles', label: 'Style', many: STYLES },
  { key: 'notes', label: 'Notes', text: 2000, full: true, multiline: true },
];

let items = [];
let offline = false;
let current = null;      // the item open in the dialog
let currentPhoto = null;
let formBefore = '';

/* ── Small DOM helpers ─────────────────────── */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in node && k !== 'list') node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
}
const swatch = color => {
  const s = el('span', { className: 'swatch' });
  s.style.background = COLOR_HEX[color];
  return s;
};
function say(node, text, isError = false) {
  node.textContent = text;
  node.classList.toggle('error', isError);
}
function fillSelect(select, first, values) {
  select.replaceChildren(el('option', { value: '', textContent: first }), ...values.map(v => el('option', { value: v, textContent: label(v) })));
}
const itemTitle = item => item.name || (item.type ? label(item.subtype || item.type) : 'Untagged item');

/* ── Page states ───────────────────────────── */
function showPanel(text, ...buttons) {
  $('panelText').textContent = text;
  $('panelActions').replaceChildren(...buttons);
  $('panel').hidden = false;
  $('browser').hidden = true;
}
const button = (text, onclick, primary) => el('button', { type: 'button', className: primary ? 'btn primary' : 'btn', textContent: text, onclick });

function showProblem(e) {
  $('addBtn').hidden = $('settingsBtn').hidden = true;
  if (e.code === 'signed_out') showPanel('This wardrobe is private. Sign in to open it.', button('Sign in', () => { location.href = LOGIN_URL; }, true));
  else showPanel(e.message, button('Try again', load));
}

async function load() {
  showPanel('Opening your wardrobe…');
  try {
    const me = await api('me');
    const before = localStorage.getItem('wardrobe.email');
    if (before && before !== me.email) await caches?.delete(DATA_CACHE);
    localStorage.setItem('wardrobe.email', me.email);
    const list = await api('items');
    items = list.items;
    offline = me.fromCache || list.fromCache;
    $('email').textContent = me.email;
    $('modelSelect').value = me.tag_model;
    $('offlineBanner').hidden = !offline;
    $('settingsBtn').hidden = $('addBtn').hidden = offline;
    render();
  } catch (e) {
    showProblem(e);
  }
}

/* ── Browsing ──────────────────────────────── */
function matches(item) {
  const show = $('fShow').value;
  if ((show === 'archived') !== !!item.archived_at) return false;
  if (show === 'favorite' && !item.favorite) return false;
  if (show === 'untagged' && item.status === 'tagged') return false;
  if ($('fType').value && item.type !== $('fType').value) return false;
  const color = $('fColor').value;
  if (color && item.primary_color !== color && !item.colors.includes(color)) return false;
  const season = $('fSeason').value;
  if (season && !item.seasons.includes(season) && !item.seasons.includes('all-season')) return false;
  const terms = $('q').value.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const text = [item.name, item.type, item.subtype, item.primary_color, item.pattern, item.material, item.formality, item.brand, item.notes, ...item.colors, ...item.styles]
    .filter(Boolean).map(words).join(' ').toLowerCase();
  return terms.every(t => text.includes(words(t)));
}

function tile(item) {
  const meta = el('span', { className: 'tile-meta' });
  if (item.primary_color) meta.append(swatch(item.primary_color));
  meta.append([item.type ? label(item.type) : 'Needs tags', item.favorite ? 'Favourite' : ''].filter(Boolean).join(' · '));
  return el('li', {}, el('button', { type: 'button', className: 'tile', onclick: () => openItem(item) },
    el('img', { src: photoUrl(item.photos[0], 'thumb'), alt: '', loading: 'lazy', decoding: 'async' }),
    el('span', { className: 'tile-text' }, el('span', { className: 'tile-name', textContent: itemTitle(item) }), meta)));
}

const untagged = () => items.filter(i => i.status !== 'tagged' && !i.archived_at);

function render() {
  if (!items.length) {
    showPanel('Your wardrobe is empty. Add a photo of something you own, or choose many at once.', ...(offline ? [] : [button('Add clothes', () => $('fileInput').click(), true)]));
    return;
  }
  $('panel').hidden = true;
  $('browser').hidden = false;
  const shown = items.filter(matches);
  $('grid').replaceChildren(...shown.map(tile));
  $('count').textContent = shown.length ? `${shown.length} ${shown.length === 1 ? 'item' : 'items'}` : 'Nothing matches these filters.';
  const waiting = untagged().length;
  $('tagAllBtn').hidden = offline || !waiting || busy();
  $('tagAllBtn').textContent = `Tag ${waiting} untagged`;
}

function replaceItem(item) {
  const i = items.findIndex(x => x.id === item.id);
  if (i >= 0) items[i] = item;
  else items.unshift(item);
  if (current?.id === item.id) current = item;
  render();
}

/* ── Uploading and tagging ─────────────────── */
const jobs = [];
let running = 0;
const busy = () => jobs.some(j => j.state === 'waiting' || j.state === 'working');

function photoForm({ full, thumb }) {
  const form = new FormData();
  form.append('full', full, 'full.jpg');
  form.append('thumb', thumb, 'thumb.jpg');
  return form;
}

/* Every finished step is remembered on the job, so a retry carries on from
   where it stopped and never uploads the same photo twice. */
async function runJob(job) {
  while (job.files.length) {
    const form = photoForm(await preparePhoto(job.files[0]));
    if (job.item) ({ item: job.item } = await api(`items/${job.item.id}/photos`, { method: 'POST', body: form }));
    else {
      form.append('upload_key', job.key);
      ({ item: job.item } = await api('items', { method: 'POST', body: form }));
    }
    job.files.shift();
    replaceItem(job.item);
  }
  ({ item: job.item } = await api(`items/${job.item.id}/tag`, { method: 'POST' }));
  replaceItem(job.item);
}

async function work() {
  const job = jobs.find(j => j.state === 'waiting');
  if (!job || running >= 2) return;
  running++;
  job.state = 'working';
  renderTray();
  work();
  try {
    await runJob(job);
    job.state = 'done';
  } catch (e) {
    job.state = 'failed';
    job.error = e.message;
    if (e.code === 'signed_out' || e.code === 'offline') for (const j of jobs) if (j.state === 'waiting') Object.assign(j, { state: 'failed', error: e.message });
  }
  running--;
  renderTray();
  render();
  work();
}

function addJobs(list) {
  if (!busy()) jobs.length = 0;
  jobs.push(...list.map(j => ({ key: crypto.randomUUID(), files: [], item: null, state: 'waiting', ...j })));
  renderTray();
  render();
  work();
}

function renderTray() {
  const tray = $('tray');
  const failed = jobs.filter(j => j.state === 'failed');
  const done = jobs.filter(j => j.state === 'done').length;
  tray.hidden = !jobs.length || (!busy() && !failed.length);
  if (tray.hidden) return;
  const parts = [];
  if (busy()) parts.push(el('p', { textContent: `Adding and tagging: ${done} of ${jobs.length} done. Keep this page open.` }), el('progress', { max: jobs.length, value: done + failed.length, 'aria-label': 'Progress' }));
  if (failed.length) {
    parts.push(el('ul', {}, ...failed.map(j => el('li', { textContent: `${j.title}: ${j.error}` }))));
    if (!busy()) {
      parts.push(el('div', { className: 'tray-actions' },
        el('button', { type: 'button', className: 'link', textContent: 'Try again', onclick: () => { for (const j of failed) j.state = 'waiting'; renderTray(); work(); } }),
        el('button', { type: 'button', className: 'link', textContent: 'Dismiss', onclick: () => { jobs.length = 0; renderTray(); } })));
    }
  }
  tray.replaceChildren(...parts);
}

const MAX_PHOTOS = 6;
let chosen = [];
function addFiles(files) {
  chosen = [...files];
  if (chosen.length === 1) addJobs([{ files: chosen, title: chosen[0].name }]);
  else if (chosen.length) {
    $('groupOne').hidden = chosen.length > MAX_PHOTOS;
    $('groupDialog').showModal();
  }
}

/* ── Item dialog ───────────────────────────── */
function buildForm() {
  $('itemForm').replaceChildren(...FIELDS.map(f => {
    if (f.many) {
      return el('fieldset', {}, el('legend', { textContent: f.label }), el('div', { className: 'chips' },
        ...f.many.map(v => {
          const text = el('span', {});
          if (f.key === 'colors') text.append(swatch(v));
          text.append(label(v));
          return el('label', { className: 'chip' }, el('input', { type: 'checkbox', name: f.key, value: v }), text);
        })));
    }
    const id = `f-${f.key}`;
    let input;
    if (f.options) {
      input = el('select', { id, name: f.key });
      fillSelect(input, 'Not set', f.options);
    } else input = el(f.multiline ? 'textarea' : 'input', { id, name: f.key, maxLength: f.text, ...(f.multiline ? {} : { type: 'text' }) });
    return el('label', { className: f.full ? 'field full' : 'field', htmlFor: id }, el('span', { textContent: f.label }), input);
  }), el('label', { className: 'check full' }, el('input', { type: 'checkbox', name: 'favorite' }), 'Favourite'));
}

function readFormValues() {
  const data = new FormData($('itemForm'));
  const out = { favorite: data.has('favorite') };
  for (const f of FIELDS) out[f.key] = f.many ? data.getAll(f.key) : data.get(f.key);
  return out;
}
const dirty = () => JSON.stringify(readFormValues()) !== formBefore;

function fillForm(item) {
  for (const input of $('itemForm').elements) {
    if (input.name === 'favorite') input.checked = item.favorite;
    else if (input.type === 'checkbox') input.checked = item[input.name].includes(input.value);
    else if (input.name) input.value = item[input.name] || '';
  }
  formBefore = JSON.stringify(readFormValues());
}

function showPhotos() {
  if (!current.photos.includes(currentPhoto)) currentPhoto = current.photos[0];
  $('mainPhoto').src = photoUrl(currentPhoto, 'full');
  $('mainPhoto').alt = itemTitle(current);
  $('strip').hidden = current.photos.length < 2;
  $('strip').replaceChildren(...current.photos.map((id, i) => el('li', {},
    el('button', { type: 'button', 'aria-pressed': String(id === currentPhoto), 'aria-label': `Photo ${i + 1}`, onclick: () => { currentPhoto = id; showPhotos(); } },
      el('img', { src: photoUrl(id, 'thumb'), alt: '' })))));
  $('photoAdd').hidden = current.photos.length >= MAX_PHOTOS;
  $('photoMain').hidden = currentPhoto === current.photos[0];
  $('photoDelete').hidden = current.photos.length < 2;
}

function showItem() {
  $('itemTitle').textContent = itemTitle(current);
  $('tagBtn').textContent = current.status === 'tagged' ? 'Tag again' : 'Tag with Claude';
  $('archiveBtn').textContent = current.archived_at ? 'Move back' : 'Archive';
  showPhotos();
}

function openItem(item) {
  current = item;
  currentPhoto = item.photos[0];
  say($('itemMessage'), '');
  fillForm(item);
  showItem();
  for (const b of $('itemDialog').querySelectorAll('button:not([data-close], .strip button), #itemForm *')) b.disabled = offline;
  $('itemDialog').showModal();
  $('itemDialog').scrollTop = 0;
}

/* Runs one action on the open item, with the buttons locked while it works. */
async function act(working, done, fn) {
  const { id } = current;
  const buttons = [...$('itemDialog').querySelectorAll('button')].filter(b => !b.disabled && !b.hasAttribute('data-close'));
  for (const b of buttons) b.disabled = true;
  say($('itemMessage'), working);
  try {
    await fn(id);
    if (current?.id === id) say($('itemMessage'), done);
  } catch (e) {
    if (current?.id === id) say($('itemMessage'), e.message, true);
  }
  for (const b of buttons) b.disabled = false;
}

const change = (path, options) => async id => {
  const { item } = await api(`items/${id}${path}`, options);
  replaceItem(item);
  if (current?.id === id) showItem();
  return item;
};

$('itemForm').addEventListener('submit', event => {
  event.preventDefault();
  const body = readFormValues();
  act('Saving…', 'Saved.', async id => {
    const item = await change('', { method: 'PATCH', body })(id);
    if (current?.id === id) fillForm(item);
  });
});
$('tagBtn').addEventListener('click', () => {
  if (dirty()) return say($('itemMessage'), 'Save your changes first. Tagging replaces everything except the name, brand and notes.', true);
  act('Claude is looking at the photos…', 'Tagged. Check the details and correct anything wrong.', async id => {
    const item = await change('/tag', { method: 'POST' })(id);
    if (current?.id === id) fillForm(item);
  });
});
$('archiveBtn').addEventListener('click', () => {
  const archived = !current.archived_at;
  act('Saving…', archived ? 'Archived.' : 'Moved back.', change('', { method: 'PATCH', body: { archived } }));
});
$('deleteBtn').addEventListener('click', () => {
  if (!confirm(`Delete "${itemTitle(current)}" and its photos? This cannot be undone.`)) return;
  act('Deleting…', '', async id => {
    await api(`items/${id}`, { method: 'DELETE' });
    items = items.filter(i => i.id !== id);
    formBefore = JSON.stringify(readFormValues());
    $('itemDialog').close();
    render();
  });
});
$('photoAdd').addEventListener('click', () => $('photoInput').click());
$('photoInput').addEventListener('change', event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  act('Adding photo…', 'Photo added.', async id => {
    const item = await change('/photos', { method: 'POST', body: photoForm(await preparePhoto(file)) })(id);
    if (current?.id === id) { currentPhoto = item.photos.at(-1); showPhotos(); }
  });
});
$('photoMain').addEventListener('click', () => act('Saving…', 'Main photo changed.', change(`/photos/${currentPhoto}/main`, { method: 'POST' })));
$('photoDelete').addEventListener('click', () => {
  if (confirm('Delete this photo? This cannot be undone.')) act('Deleting…', 'Photo deleted.', change(`/photos/${currentPhoto}`, { method: 'DELETE' }));
});

/* ── Dialog closing ────────────────────────── */
const mayClose = () => offline || !dirty() || confirm('Close without saving your changes?');
$('itemDialog').addEventListener('cancel', event => { if (event.target === $('itemDialog') && !mayClose()) event.preventDefault(); });
$('itemDialog').addEventListener('close', () => { current = null; });
for (const b of document.querySelectorAll('[data-close]')) {
  b.addEventListener('click', () => {
    const dialog = b.closest('dialog');
    if (dialog !== $('itemDialog') || mayClose()) dialog.close();
  });
}

/* ── Settings ──────────────────────────────── */
$('settingsBtn').addEventListener('click', () => { say($('settingsMessage'), ''); $('settingsDialog').showModal(); });
$('modelSelect').addEventListener('change', async () => {
  try {
    await api('me', { method: 'PATCH', body: { tag_model: $('modelSelect').value } });
    say($('settingsMessage'), 'Saved. New tags will use this model.');
  } catch (e) {
    say($('settingsMessage'), e.message, true);
  }
});
$('signOutBtn').addEventListener('click', async () => {
  localStorage.removeItem('wardrobe.email');
  await caches?.delete(DATA_CACHE);
  location.href = '/cdn-cgi/access/logout';
});
$('exportBtn').addEventListener('click', async () => {
  const message = $('settingsMessage');
  $('exportBtn').disabled = true;
  try {
    const { items: all } = await api('items');
    const ids = all.flatMap(i => i.photos);
    const files = [{ name: 'wardrobe.json', bytes: new TextEncoder().encode(JSON.stringify({ exported_at: new Date().toISOString(), items: all }, null, 2)) }];
    for (const [i, id] of ids.entries()) {
      say(message, `Collecting photo ${i + 1} of ${ids.length}…`);
      const r = await fetch(photoUrl(id, 'full'));
      if (!r.ok || r.headers.get('content-type') !== 'image/jpeg') throw new Error('A photo could not be downloaded, so the export was stopped.');
      files.push({ name: `photos/${id}.jpg`, bytes: new Uint8Array(await r.arrayBuffer()) });
    }
    const url = URL.createObjectURL(makeZip(files));
    el('a', { href: url, download: `wardrobe-${new Date().toISOString().slice(0, 10)}.zip` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    say(message, `Exported ${all.length} items and ${ids.length} photos.`);
  } catch (e) {
    say(message, e.message, true);
  }
  $('exportBtn').disabled = false;
});

/* ── Start ─────────────────────────────────── */
fillSelect($('fType'), 'Any type', TYPES.map(t => t.value));
fillSelect($('fColor'), 'Any colour', colorNames);
fillSelect($('fSeason'), 'Any season', SEASONS.filter(s => s !== 'all-season'));
buildForm();
for (const id of ['q', 'fType', 'fColor', 'fSeason', 'fShow']) $(id).addEventListener('input', render);
$('addBtn').addEventListener('click', () => $('fileInput').click());
$('fileInput').addEventListener('change', event => { addFiles(event.target.files); event.target.value = ''; });
$('groupMany').addEventListener('click', () => { $('groupDialog').close(); addJobs(chosen.map(f => ({ files: [f], title: f.name }))); });
$('groupOne').addEventListener('click', () => { $('groupDialog').close(); addJobs([{ files: chosen, title: chosen[0].name }]); });
$('tagAllBtn').addEventListener('click', () => addJobs(untagged().map(item => ({ item, title: itemTitle(item) }))));
addEventListener('beforeunload', event => { if (busy()) event.preventDefault(); });
addEventListener('online', () => { if (offline) load(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/wardrobe/sw.js', { scope: '/wardrobe/' }).catch(() => {});
load();
