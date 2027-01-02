/* Validation for an item's editable fields. Used for both manual edits and
   Claude's tags, so nothing outside the vocabulary reaches the database. */

import {
  TYPES, COLORS, PATTERNS, MATERIALS, WEIGHTS, SLEEVES, FORMALITY, STYLES, SEASONS, FITS,
} from '../../../wardrobe/vocabulary.js';
import { HttpError } from './http.js';

const colorNames = COLORS.map(c => c.value);

export const ONE_OF = {
  type: TYPES.map(t => t.value),
  primary_color: colorNames,
  pattern: PATTERNS,
  material: MATERIALS,
  weight: WEIGHTS,
  sleeve: SLEEVES,
  formality: FORMALITY,
  fit: FITS,
};
export const MANY_OF = { colors: colorNames, styles: STYLES, seasons: SEASONS };
const TEXT = { name: 100, subtype: 50, brand: 100, notes: 2000 };

const bad = field => new HttpError(400, 'invalid_field', `That value for "${field}" is not allowed.`);

/* Returns { column: storable value } for the known fields present in input. */
export function cleanFields(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw bad('body');
  const out = {};
  for (const [field, allowed] of Object.entries(ONE_OF)) {
    if (!(field in input)) continue;
    const v = input[field] || null;
    if (v !== null && !allowed.includes(v)) throw bad(field);
    out[field] = v;
  }
  for (const [field, allowed] of Object.entries(MANY_OF)) {
    if (!(field in input)) continue;
    const v = input[field];
    if (!Array.isArray(v) || v.some(x => !allowed.includes(x))) throw bad(field);
    out[field] = JSON.stringify([...new Set(v)]);
  }
  for (const [field, max] of Object.entries(TEXT)) {
    if (!(field in input)) continue;
    const v = input[field] ?? '';
    if (typeof v !== 'string' || v.length > max) throw bad(field);
    out[field] = v.trim() || null;
  }
  return out;
}
