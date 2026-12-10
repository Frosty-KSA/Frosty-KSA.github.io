// Turns a content path such as "projects[2].gallery[0].alt" into a readable place and an admin link.
const SECTION_ROUTES = { timeline: 'timeline', awards: 'awards', certificates: 'certificates', skills: 'skills', categories: 'categories' };
const NICE = {
  title: 'Title', cardText: 'Card text', alt: 'Alt text', asset: 'File', url: 'Link', videoId: 'Video ID', label: 'Label',
  summary: 'Short summary', body: 'Long description', period: 'Period', role: 'Role', name: 'Name', caption: 'Caption',
  email: 'Email', group: 'Group name', org: 'Organisation', event: 'Event', date: 'Date', text: 'Text',
};

export function describePath(doc, path) {
  const parts = [...path.matchAll(/([A-Za-z_]+)|\[(\d+)\]/g)].map((m) => (m[1] ?? Number(m[2])));
  const [top, idx] = parts;
  const last = [...parts].reverse().find((p) => typeof p === 'string');
  const field = NICE[last] || last || '';
  if (top === 'projects' && typeof idx === 'number') {
    const p = doc.projects?.[idx];
    const sub = parts[2] && typeof parts[2] === 'string' && parts[2] !== last ? `${parts[2]} ${typeof parts[3] === 'number' ? parts[3] + 1 : ''} → ` : '';
    return { place: `Project "${p?.title?.en || p?.id || idx + 1}" → ${sub}${field}`, route: p?.id ? `project/${p.id}` : 'projects' };
  }
  if (SECTION_ROUTES[top]) {
    const it = doc[top]?.[idx];
    const name = it?.title?.en || it?.group?.en || it?.label?.en || (typeof idx === 'number' ? `#${idx + 1}` : '');
    return { place: `${top[0].toUpperCase() + top.slice(1)} "${name}" → ${field}`, route: SECTION_ROUTES[top] };
  }
  if (top === 'home') return { place: `Home sections → ${field}`, route: 'sections' };
  if (top === 'strings') return { place: `Site text → ${parts[1]}`, route: 'text' };
  if (top === 'settings') return { place: `Settings → ${parts.slice(1).filter((x) => typeof x === 'string').join(' → ')}`, route: 'settings' };
  if (top === 'assets') return { place: 'Media → file details', route: 'media' };
  return { place: path || 'Content', route: '' };
}
