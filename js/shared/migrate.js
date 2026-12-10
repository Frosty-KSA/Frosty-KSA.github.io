// Schema migrations. MIGRATIONS[n] upgrades a document from version n to n + 1.
// Runs in the public site (in memory) and in /admin (which saves the upgraded file on the next publish).
// Rule: a migration must never lose the owner's content. Add a unit test for every migration.
import { SCHEMA_VERSION } from './schema.js';
import { defaultStrings } from './strings.js';

export const MIGRATIONS = {
  // 1: (doc) => { ...upgrade v1 → v2...; return doc; },
};

/**
 * Upgrade `doc` to `target` (default: current SCHEMA_VERSION). Returns { doc, from, to, applied }.
 * Throws if the document is newer than this code or a migration step is missing.
 */
export function migrate(input, { target = SCHEMA_VERSION, migrations = MIGRATIONS } = {}) {
  if (!input || typeof input !== 'object') throw new Error('Content is not a JSON object.');
  let doc = structuredClone(input);
  const from = Number(doc.schemaVersion);
  if (!Number.isInteger(from) || from < 1) throw new Error('Content has no valid schemaVersion.');
  if (from > target) throw new Error(`Content schemaVersion ${from} is newer than this site code (${target}). Update the site code first.`);
  const applied = [];
  for (let v = from; v < target; v++) {
    const step = migrations[v];
    if (typeof step !== 'function') throw new Error(`Missing migration from schemaVersion ${v} to ${v + 1}.`);
    doc = step(doc) || doc;
    doc.schemaVersion = v + 1;
    applied.push(`${v}→${v + 1}`);
  }
  fillDefaults(doc);
  return { doc, from, to: doc.schemaVersion, applied };
}

/** Additive, non-destructive defaults: new string keys and missing arrays. Never overwrites owner text. */
export function fillDefaults(doc) {
  doc.strings = { ...defaultStrings(), ...(doc.strings || {}) };
  for (const k of ['categories', 'projects', 'timeline', 'awards', 'skills', 'certificates']) {
    if (!Array.isArray(doc[k])) doc[k] = [];
  }
  doc.home = doc.home || { sections: [] };
  if (!Array.isArray(doc.home.sections)) doc.home.sections = [];
  doc.assets = doc.assets || {};
  doc.settings = doc.settings || {};
  return doc;
}
