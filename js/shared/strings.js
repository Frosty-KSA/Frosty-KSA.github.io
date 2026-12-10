// Registry of every small piece of site text (labels, buttons, navigation).
// The owner edits the values in /admin → Site text; content.json `strings` stores them as { key: { en } }.
// `text` is the default used only when a key is missing from content.json. `help` explains where it appears.
// Placeholders in braces ({year}, {name}, {n}, {total}) are filled in by the site.

export const STRING_GROUPS = [
  ['Navigation & header', [
    ['nav.home', 'Home', 'Menu link to the home page'],
    ['nav.projects', 'Projects', 'Menu link to the projects page'],
    ['nav.about', 'About', 'Menu link to the About section'],
    ['nav.experience', 'Experience', 'Menu link to the timeline section'],
    ['nav.contact', 'Contact', 'Menu link to the contact section'],
    ['nav.menu', 'Open menu', 'Screen-reader label of the menu button'],
    ['nav.close', 'Close menu', 'Screen-reader label of the close button'],
    ['header.cta', 'Contact', 'Accent button in the top-right corner'],
    ['theme.toggle', 'Switch light / dark theme', 'Screen-reader label of the theme button'],
    ['skip', 'Skip to content', 'Keyboard "skip" link'],
  ]],
  ['Home page', [
    ['hero.scroll', 'Scroll', 'Small hint at the bottom of the hero'],
    ['lap.counter', 'Section', 'Label of the fixed section counter (bottom-left)'],
    ['lap.progress', 'Project {n} / {total}', 'Progress text of the pinned project scroll'],
    ['lap.skip', 'Skip past projects', 'Button that jumps past the pinned project scroll'],
    ['lap.allProjects', 'All projects', 'Button after the featured projects'],
    ['card.view', 'View project', 'Link text on project cards'],
  ]],
  ['Projects page', [
    ['projects.heading', 'ALL\nPROJECTS', 'Big heading on the projects page (new line = new heading line)'],
    ['projects.intro', '', 'Short text under the projects heading (optional)'],
    ['projects.filterLabel', 'Filter by category', 'Label for the category filter'],
    ['projects.filterAll', 'All', 'First filter button'],
    ['projects.empty', 'No projects in this category yet.', 'Shown when a filter has no projects'],
  ]],
  ['Project page', [
    ['project.back', 'All projects', 'Back link at the top of a project page'],
    ['project.role', 'Role', 'Fact label'],
    ['project.team', 'Team', 'Fact label'],
    ['project.period', 'Period', 'Fact label'],
    ['project.location', 'Location', 'Fact label'],
    ['project.results', 'Results', 'Heading of the results list'],
    ['project.stats', 'Key figures', 'Heading of the stats block'],
    ['project.tools', 'Tools used', 'Heading of the tools list'],
    ['project.gallery', 'Gallery', 'Heading of the image gallery'],
    ['project.compare', 'Before / after', 'Heading of the before/after comparison block'],
    ['compare.before', 'Before', 'Default label on the left image of a comparison'],
    ['compare.after', 'After', 'Default label on the right image of a comparison'],
    ['compare.slider', 'Drag to compare before and after', 'Screen-reader label of the comparison slider'],
    ['compare.value', '{n}% {before}, {after} on the right', 'Screen-reader reading of the slider position'],
    ['project.charts', 'Data', 'Heading of the charts block'],
    ['chart.table', 'Show the numbers as a table', 'Toggle under each chart'],
    ['chart.rows', '{n} of {total} rows shown', 'Under a long chart table'],
    ['chart.keys', 'Lines (tap to show or hide)', 'Screen-reader label of the chart legend'],
    ['chart.keyHelp', 'Use the arrow keys to read the values.', 'Screen-reader help for the chart'],
    ['chart.loading', 'Loading data…', 'Shown while chart data loads'],
    ['chart.error', 'The data for this chart could not be loaded.', 'Chart loading error'],
    ['chart.empty', 'No data to show.', 'Shown when a chart has no usable rows'],
    ['project.models', '3D model', 'Heading of the 3D viewer block'],
    ['project.view3d', 'View 3D', 'Button that loads the 3D model'],
    ['project.loading3d', 'Loading 3D model… {p}%', 'Shown while a 3D model loads ({p} = percent)'],
    ['project.error3d', 'The 3D model could not be loaded.', '3D loading error'],
    ['project.preparing3d', 'Preparing the 3D model…', 'Shown after the download while the model is processed'],
    ['project.cancel3d', 'Cancel', 'Button that stops a 3D model download'],
    ['project.wireframe', 'Wireframe', '3D viewer button'],
    ['project.resetView', 'Reset view', '3D viewer button'],
    ['project.hint3d', 'Drag to rotate · pinch or scroll to zoom', '3D viewer hint'],
    ['project.documents', 'Documents', 'Heading of the PDF block'],
    ['project.openPdf', 'Open PDF in a new tab', 'Link under each embedded PDF'],
    ['project.videos', 'Video', 'Heading of the video block'],
    ['project.related', 'Related projects', 'Heading of related projects'],
    ['project.links', 'Links', 'Heading of extra links'],
    ['project.share', 'Copy link', 'Share button'],
    ['project.copied', 'Link copied', 'Shown after copying the link'],
    ['project.notFound', 'This project could not be found.', 'Shown for a wrong or removed project link'],
    ['media.placeholder', 'Image coming soon', 'Shown where an image has not been uploaded yet'],
  ]],
  ['Lightbox', [
    ['lightbox.close', 'Close', 'Close button'],
    ['lightbox.prev', 'Previous image', 'Previous button'],
    ['lightbox.next', 'Next image', 'Next button'],
    ['lightbox.count', '{n} / {total}', 'Image counter'],
  ]],
  ['Contact & footer', [
    ['contact.email', 'Email', 'Label above the email address'],
    ['contact.cv', 'CV', 'Label above the CV download'],
    ['contact.cvDownload', 'Download CV', 'CV link text'],
    ['contact.cvMissing', 'CV coming soon', 'Shown until a CV is uploaded'],
    ['footer.copy', '© {year} {name}', 'Footer text'],
    ['footer.top', 'Back to top', 'Footer link'],
  ]],
  ['Messages', [
    ['error.load', 'The content could not be loaded. Please refresh the page.', 'Shown if content.json fails to load'],
    ['notFound.heading', 'OFF\nTRACK', 'Heading of the 404 page'],
    ['notFound.text', 'This page does not exist.', 'Text of the 404 page'],
    ['notFound.home', 'Back to home', 'Button on the 404 page'],
    ['preview.banner', 'Preview — unpublished changes', 'Banner shown in admin preview mode'],
  ]],
];

export const STRING_DEFAULTS = Object.fromEntries(STRING_GROUPS.flatMap(([, rows]) => rows.map(([k, text]) => [k, text])));

/** Build a complete `strings` object (used for seed content and to fill missing keys). */
export function defaultStrings() {
  return Object.fromEntries(Object.entries(STRING_DEFAULTS).map(([k, v]) => [k, { en: v }]));
}
