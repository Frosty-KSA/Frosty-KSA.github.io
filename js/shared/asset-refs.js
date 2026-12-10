// Find where each uploaded file is used in content.json (for "file in use" warnings and unused-file cleanup).

/** Returns Map<assetPath, string[]> — human-readable places where each asset is referenced. */
export function collectAssetRefs(doc) {
  const refs = new Map();
  const add = (path, where) => {
    if (!path || typeof path !== 'string' || !path.startsWith('assets/')) return;
    if (!refs.has(path)) refs.set(path, []);
    refs.get(path).push(where);
  };
  const s = doc?.settings || {};
  add(s.cv?.asset, 'Settings → CV');
  add(s.seo?.ogImage, 'Settings → Social share image');
  for (const p of doc?.projects || []) {
    const name = `Project "${p?.title?.en || p?.id}"`;
    add(p?.hero?.asset, `${name} → cover image`);
    (p?.gallery || []).forEach((g, i) => add(g?.asset, `${name} → gallery image ${i + 1}`));
    (p?.models || []).forEach((m, i) => { add(m?.asset, `${name} → 3D model ${i + 1}`); add(m?.preview, `${name} → 3D preview ${i + 1}`); });
    (p?.documents || []).forEach((d, i) => add(d?.asset, `${name} → document ${i + 1}`));
    (p?.comparisons || []).forEach((c, i) => { add(c?.before, `${name} → comparison ${i + 1} (before)`); add(c?.after, `${name} → comparison ${i + 1} (after)`); });
    (p?.charts || []).forEach((c, i) => add(c?.asset, `${name} → chart ${i + 1}`));
  }
  for (const c of doc?.certificates || []) add(c?.asset, `Certificate "${c?.title?.en || c?.id}"`);
  return refs;
}

/** Asset paths listed in the media library (doc.assets) or given as `known` that nothing references. */
export function findUnusedAssets(doc, known = Object.keys(doc?.assets || {})) {
  const refs = collectAssetRefs(doc);
  return known.filter((p) => !refs.has(p));
}
