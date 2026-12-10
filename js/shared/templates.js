// Starting structures for new projects. Only headings and clearly marked [PLACEHOLDER: …] prompts — never facts,
// numbers, tools or results: those must come from the owner.
import { newId } from './schema.js';

const P = (what) => `[PLACEHOLDER: ${what}]`;
const md = (sections) => sections.map(([head, what]) => `## ${head}\n${P(what)}`).join('\n\n');

export const TEMPLATE_INFO = {
  blank: { label: 'Blank', description: 'Empty project, no structure.', category: '', sections: [], results: [], media: [] },
  f1car: {
    label: 'F1 in Schools car', description: 'A season with one car: brief, design, CFD, manufacture, results.', category: 'f1',
    sections: [
      ['The brief', 'the season’s challenge and the rules that shaped the car'],
      ['My role', 'what you were responsible for in the team'],
      ['Design', 'the concept, key features and how the CAD model developed'],
      ['Aerodynamics and CFD', 'what you simulated, how, and what changed between iterations'],
      ['Manufacturing', 'how the car and its parts were made and checked'],
      ['Results', 'regional placement and national placement (if any), plus any awards'],
      ['What I learned', 'the main lessons from the season'],
    ],
    results: ['regional placement', 'national placement, if there was one'],
    media: ['Cover photo of the car', 'CAD renders', 'CFD images (before/after comparisons work well)', 'Drag or downforce CSV for a chart', 'STL of the car or wing for the 3D viewer', 'Design portfolio PDF'],
  },
  cfd: {
    label: 'CFD study', description: 'A simulation study: question, set-up, mesh, results, conclusions.', category: 'cfd',
    sections: [
      ['The question', 'what you wanted to find out and why'],
      ['Geometry', 'what was modelled and what was simplified'],
      ['Mesh', 'mesh type, refinement and how you checked it'],
      ['Set-up', 'solver, boundary conditions, turbulence model, flow speed'],
      ['Results', 'what the simulations showed (plots, numbers, pressure/velocity fields)'],
      ['Validation and limits', 'how far the results can be trusted'],
      ['Conclusions', 'what you concluded and what you would do next'],
    ],
    results: [],
    media: ['Before/after comparison of two runs (same view, same colour scale)', 'CSV of results for a chart (e.g. Cd vs speed)', 'Mesh screenshot', 'Report PDF'],
  },
  cad: {
    label: 'CAD design', description: 'A designed part or assembly: requirements, concept, detail, manufacture.', category: 'cad',
    sections: [
      ['Requirements', 'what the part or assembly had to do'],
      ['Concept', 'the options you considered and the one you chose'],
      ['Detailed design', 'key features, tolerances and design decisions'],
      ['Manufacturing', 'how it is or will be made'],
      ['Outcome', 'how it was used or the current status'],
    ],
    results: [],
    media: ['Renders or screenshots', 'STL for the 3D viewer', 'Drawings PDF', 'Photo of the finished part (if made)'],
  },
  competition: {
    label: 'Competition', description: 'An event entry: the challenge, approach, role and results.', category: 'competitions',
    sections: [
      ['The competition', 'what the event is and what it asked for'],
      ['Our approach', 'how the team tackled it'],
      ['My role', 'what you were responsible for'],
      ['Results', 'placement(s) — regional and national if both exist'],
      ['Takeaways', 'what you learned'],
    ],
    results: ['placement', 'national or final placement, if there was one'],
    media: ['Team or event photo', 'Presentation or report PDF', 'Video'],
  },
  personal: {
    label: 'Personal project', description: 'Something you are building or designing on your own.', category: 'personal',
    sections: [
      ['Why I started', 'the idea and the motivation'],
      ['What I am making', 'what it is and how it works'],
      ['Progress so far', 'the current state — say clearly if it is still a design'],
      ['Next steps', 'what comes next'],
    ],
    results: [],
    media: ['Sketches or CAD screenshots', 'STL for the 3D viewer', 'Progress photos'],
  },
};

/** Fields to merge into emptyProject() for a template. Categories the site does not have are left out. */
export function templateFields(id, doc) {
  const t = TEMPLATE_INFO[id] || TEMPLATE_INFO.blank;
  if (id === 'blank' || !TEMPLATE_INFO[id]) return { template: 'blank' };
  const cats = new Set((doc?.categories || []).map((c) => c.id));
  const L = (s) => ({ en: s });
  return {
    template: id,
    primaryCategory: cats.has(t.category) ? t.category : '',
    categories: cats.has(t.category) ? [t.category] : [],
    cardText: L(P('card text: your role, the tools you used and every placement (regional and national)')),
    summary: L(P('one or two sentences shown under the title')),
    role: L(P('your role')),
    period: L(P('when, e.g. 2024–25')),
    body: L(md(t.sections)),
    results: t.results.map((r) => ({ id: newId('r'), text: L(P(r)) })),
  };
}
