// Localization helpers. Today only "en" exists; an Arabic toggle later sets the language and `dir`.
import { STRING_DEFAULTS } from './strings.js';

let lang = 'en';
let strings = {};
const FALLBACK = 'en';

export function setLanguage(code) { lang = code || FALLBACK; }
export function getLanguage() { return lang; }
export function isRtl(code = lang) { return ['ar', 'he', 'fa', 'ur'].includes(code); }
export function setStrings(obj) { strings = obj || {}; }

/** Read a localized object { en, ar } (or a plain string) in the current language, falling back to English. */
export function loc(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return value[lang] ?? value[FALLBACK] ?? '';
  return String(value);
}

/** Site text by key, with {placeholders} filled in. */
export function t(key, vars) {
  const raw = loc(strings[key]) || (strings[key] ? '' : STRING_DEFAULTS[key] ?? key);
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** True when a text still contains an unfilled placeholder marker. */
export const isPlaceholder = (text) => /\[PLACEHOLDER[:\]]/i.test(loc(text));
