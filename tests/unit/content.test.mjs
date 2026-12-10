import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateContent, filterValid, validateProject } from '../../js/shared/validate.js';
import { migrate, fillDefaults } from '../../js/shared/migrate.js';
import { SCHEMA_VERSION, newId, ID_PATTERNS, emptyProject, slugify } from '../../js/shared/schema.js';
import { collectAssetRefs, findUnusedAssets } from '../../js/shared/asset-refs.js';
import { t, setStrings, loc } from '../../js/shared/i18n.js';
import { STRING_DEFAULTS } from '../../js/shared/strings.js';

const seed = () => JSON.parse(readFileSync(new URL('../../data/content.json', import.meta.url), 'utf8'));
const paths = (r) => r.errors.map((e) => e.path);

test('seed content.json is valid and on the current schema version', () => {
  const doc = seed();
  assert.equal(doc.schemaVersion, SCHEMA_VERSION);
  const r = validateContent(doc);
  assert.deepEqual(r.errors, []);
});

test('seed content: every project has its own card text, Velo past tense, wind tunnel not built', () => {
  const doc = seed();
  for (const p of doc.projects) assert.ok(p.cardText.en.trim().length > 20, `${p.id} has card text`);
  const velo = doc.projects.find((p) => p.slug === 'velo-racing');
  assert.match(velo.body.en, /\bwas printed\b/);
  assert.match(velo.summary.en, /disbanded/);
  const tunnel = doc.projects.find((p) => p.slug === 'subsonic-wind-tunnel');
  assert.doesNotMatch(JSON.stringify(tunnel), /\b(was built|has been built|tested in)\b/i);
  assert.match(tunnel.statusNote.en, /not built/);
  // every placement appears on its card
  const placements = { 'team-engine': ['2nd', '18th'], 'team-gamma': ['2nd', '7th'], 'velo-racing': ['4th'] };
  for (const [slug, list] of Object.entries(placements)) {
    const p = doc.projects.find((x) => x.slug === slug);
    for (const pl of list) assert.ok(p.cardText.en.includes(pl), `${slug} card mentions ${pl}`);
  }
  // no programming languages / CNC machining listed as skills
  const skills = JSON.stringify(doc.skills).toLowerCase();
  for (const bad of ['python', 'javascript', 'c++', 'cnc']) assert.ok(!skills.includes(bad), `skills exclude ${bad}`);
});

test('hero stats strip: 3 / P2 / P7 with captions, no car weight', () => {
  const st = seed().settings.heroStats;
  assert.deepEqual(st.map((x) => [x.value, x.label.en]), [['3', 'Seasons leading engineering'], ['P2', 'Best regional finish'], ['P7', 'Best national finish']]);
  assert.match(st[1].caption.en, /Team Engine.*Team Gamma/);
  assert.match(st[2].caption.en, /Team Gamma, 2023/);
  assert.ok(!JSON.stringify(st).includes('50.8'), 'car weight removed from the strip');
});

test('every regional placement is shown together with its national result', () => {
  const d = seed();
  const national = (p) => (p.results || []).map((r) => r.text.en).find((x) => /national/i.test(x));
  for (const p of d.projects) {
    const nat = national(p);
    if (!nat) continue;
    const place = nat.match(/^\d+\w\w/)[0];
    assert.match(p.cardText.en, new RegExp(`${place} Nationals`), `card of ${p.slug}`);
    for (const t of d.timeline.filter((x) => x.projectId === p.id)) assert.ok(t.body.en.includes(place), `timeline of ${p.slug}`);
    for (const a of d.awards.filter((x) => x.projectId === p.id)) assert.equal(a.note?.en, nat, `award of ${p.slug}`);
  }
});

test('validation of hero stats', () => {
  const d = seed();
  d.settings.heroStats.push({ id: 'hs1', label: { en: 'dup' }, value: '1', visible: true });
  d.settings.heroStats.push({ id: 'hs_ok', label: { en: 'No number' }, value: '', visible: true });
  const r = validateContent(d);
  assert.ok(paths(r).includes('settings.heroStats[3].id'), 'duplicate id is an error');
  assert.ok(r.warnings.some((w) => w.path === 'settings.heroStats[4].value'), 'missing number is a warning');
});

test('validation catches broken content', () => {
  const doc = seed();
  doc.projects[0].id = 'bad id';
  doc.projects[1].id = doc.projects[2].id; // duplicate
  doc.projects[3].title = { en: '' };
  doc.projects[3].status = 'live';
  doc.projects[4].gallery = [{ id: 'g1', asset: 'assets/img/x.png', alt: { en: '' }, caption: { en: '' }, kind: 'photo' }];
  doc.projects[4].videos = [{ id: 'v1', provider: 'youtube', videoId: 'nope', title: { en: '' } }];
  doc.settings.email = 'not-an-email';
  doc.settings.theme.accentDark = 'magenta';
  doc.home.sections.push({ id: 'zz', type: 'banana', visible: true });
  const r = validateContent(doc);
  assert.equal(r.ok, false);
  const p = paths(r);
  for (const expected of ['projects[0].id', 'projects[2].id', 'projects[3].title.en', 'projects[3].status',
    'projects[4].gallery[0].alt', 'projects[4].videos[0].videoId', 'settings.email', 'settings.theme.accentDark', 'home.sections[9].type']) {
    assert.ok(p.includes(expected), `expected error at ${expected}; got ${p.join(', ')}`);
  }
  assert.ok(r.warnings.some((w) => w.path === 'projects[4].gallery[0].asset'), 'unknown file is a warning');
});

test('validation rejects path traversal in asset paths', () => {
  const doc = seed();
  doc.settings.cv.asset = 'assets/cv/../../admin/index.html';
  assert.ok(paths(validateContent(doc)).includes('settings.cv.asset'));
});

test('filterValid skips only broken items (site never blanks)', () => {
  const doc = seed();
  const orig = console.warn; console.warn = () => {};
  doc.projects[1].title = null;
  doc.projects[2] = 'garbage';
  const kept = filterValid(doc.projects, (p, i, c) => validateProject(p, i, c, doc));
  console.warn = orig;
  assert.equal(kept.length, doc.projects.length - 2);
});

test('migrate: current version passes through unchanged and fills defaults', () => {
  const doc = seed();
  delete doc.strings['nav.home'];
  doc.strings['footer.copy'] = { en: 'custom' };
  const { doc: out, applied } = migrate(doc);
  assert.deepEqual(applied, []);
  assert.equal(out.strings['nav.home'].en, STRING_DEFAULTS['nav.home']);
  assert.equal(out.strings['footer.copy'].en, 'custom', 'owner text is never overwritten');
});

test('migrate: runs a chain of migrations in order and refuses gaps/newer files', () => {
  const migrations = {
    1: (d) => { d.projects.forEach((p) => { p.newField = 'x'; }); return d; },
    2: (d) => { d.renamed = d.categories; return d; },
  };
  const { doc, applied } = migrate(seed(), { target: 3, migrations });
  assert.deepEqual(applied, ['1→2', '2→3']);
  assert.equal(doc.schemaVersion, 3);
  assert.equal(doc.projects[0].newField, 'x');
  assert.ok(Array.isArray(doc.renamed));
  assert.throws(() => migrate(seed(), { target: 3, migrations: { 1: migrations[1] } }), /Missing migration from schemaVersion 2/);
  assert.throws(() => migrate({ ...seed(), schemaVersion: 99 }), /newer/);
  assert.throws(() => migrate({ projects: [] }), /schemaVersion/);
});

test('migrate does not mutate its input', () => {
  const doc = seed();
  const before = JSON.stringify(doc);
  migrate(doc, { target: 2, migrations: { 1: (d) => { d.x = 1; return d; } } });
  assert.equal(JSON.stringify(doc), before);
});

test('ids, slugs and empty project factory', () => {
  for (let i = 0; i < 200; i++) assert.match(newId('p'), ID_PATTERNS.project);
  assert.equal(slugify('Team Gamma Jigs & Fixtures'), 'team-gamma-jigs-fixtures');
  const doc = seed();
  doc.projects.push(emptyProject());
  assert.deepEqual(validateContent(doc).errors, []);
});

test('asset references and unused files', () => {
  const doc = seed();
  doc.assets = { 'assets/img/a.png': {}, 'assets/img/b.png': {}, 'assets/cv/cv.pdf': {} };
  doc.projects[0].hero = { asset: 'assets/img/a.png', alt: { en: 'x' } };
  doc.settings.cv.asset = 'assets/cv/cv.pdf';
  const refs = collectAssetRefs(doc);
  assert.equal(refs.get('assets/img/a.png').length, 1);
  assert.deepEqual(findUnusedAssets(doc), ['assets/img/b.png']);
});

test('i18n: t() uses owner text, falls back to defaults, fills placeholders', () => {
  setStrings({ 'footer.copy': { en: '© {year} {name}' }, 'projects.intro': { en: '' } });
  assert.equal(t('footer.copy', { year: 2026, name: 'M' }), '© 2026 M');
  assert.equal(t('nav.home'), 'Home');
  assert.equal(t('projects.intro'), '', 'an intentionally empty string stays empty');
  assert.equal(loc({ en: 'a', ar: 'ب' }), 'a');
  fillDefaults({});
});
