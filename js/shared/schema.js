// Content schema constants and factories shared by the public site and /admin.
// The full structure is documented in CLAUDE.md. Bump SCHEMA_VERSION only together with a migration in migrate.js.

export const SCHEMA_VERSION = 1;

export const STATUSES = ['published', 'draft', 'hidden'];
export const SECTION_TYPES = ['hero', 'marquee', 'about', 'featured', 'timeline', 'awards', 'skills', 'certificates', 'contact', 'custom'];
export const GALLERY_KINDS = ['photo', 'cfd', 'screenshot'];
export const VIDEO_PROVIDERS = ['youtube', 'vimeo'];
export const LINK_KINDS = ['linkedin', 'github', 'website', 'other'];
export const THEME_MODES = ['system', 'dark', 'light'];
export const TEMPLATES = ['blank', 'f1car', 'cfd', 'cad', 'competition', 'personal'];

// Fonts bundled in /fonts. Admin offers only these, so the site never needs an external font service.
export const FONTS = {
  'Archivo': { file: 'archivo-5.3.1.woff2', weight: '100 900', stretch: '62% 125%' },
  'Inter Tight': { file: 'inter-tight-5.3.1.woff2', weight: '100 900' },
  'Unbounded': { file: 'unbounded-5.3.1.woff2', weight: '200 900' },
  'JetBrains Mono': { file: 'jetbrains-mono-5.3.1.woff2', weight: '100 800' },
};
// Arabic-capable fonts can be added here later (e.g. IBM Plex Sans Arabic) without touching content.

export const ID_PATTERNS = {
  project: /^p_[a-z0-9]{8}$/,
  generic: /^[a-z][a-z0-9_-]{1,40}$/,
};

/** Random id with a prefix: "p_k3j9x0ab". Permanent once created. */
export function newId(prefix = 'x') {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `${prefix}_${[...bytes].map((b) => chars[b % chars.length]).join('')}`;
}

/** A localized text value. Arabic later = add an "ar" key; nothing else changes. */
export const L = (en = '') => ({ en });

export function slugify(text) {
  return String(text || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'project';
}

export function emptyProject(overrides = {}) {
  const id = newId('p');
  return {
    id, slug: 'new-project', status: 'draft', featured: false, template: 'blank',
    primaryCategory: '', categories: [],
    title: L('New project'), cardText: L(''), period: L(''), role: L(''), team: L(''), location: L(''),
    statusNote: L(''), summary: L(''), body: L(''),
    results: [], stats: [], tools: [],
    hero: { asset: '', alt: L('') },
    gallery: [], models: [], documents: [], videos: [], comparisons: [], charts: [],
    related: [], links: [],
    ...overrides,
  };
}

export const emptyTimeline = () => ({ id: newId('t'), status: 'draft', period: L(''), title: L('New entry'), org: L(''), body: L(''), projectId: '' });
export const emptyAward = () => ({ id: newId('a'), status: 'draft', date: L(''), title: L('New award'), event: L(''), note: L(''), projectId: '' });
/** One number in the hero stats strip: big value (+ unit), label above, optional small caption below. */
export const emptyHeroStat = () => ({ id: newId('hs'), label: L(''), value: '', unit: '', caption: L(''), visible: true });
export const emptySkillGroup = () => ({ id: newId('s'), status: 'draft', group: L('New group'), items: [] });
export const emptySkill = () => ({ id: newId('si'), name: L(''), note: L('') });
export const emptyCertificate = () => ({ id: newId('c'), status: 'draft', title: L('New certificate'), issuer: L(''), date: L(''), asset: '' });
export const emptySection = (type = 'custom') => ({ id: newId('sec'), type, visible: true, title: L('NEW\nSECTION'), intro: L(''), body: L('') });

/** Asset folders by kind. Upload paths are assets/<folder>/<name>-<hash>.<ext>. */
export const ASSET_FOLDERS = { image: 'img', model: 'models', pdf: 'docs', csv: 'data', cv: 'cv' };
export const ASSET_EXT = {
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif'],
  model: ['stl'],
  pdf: ['pdf'],
  csv: ['csv', 'txt'],
};
export const SIZE_WARN_BYTES = 25 * 1024 * 1024;   // suggest compressing
export const SIZE_BLOCK_BYTES = 100 * 1024 * 1024; // GitHub hard limit
export const REPO_WARN_BYTES = 750 * 1024 * 1024;  // GitHub Pages published-site limit is 1 GB
