# CLAUDE.md — Mohammed Hashem portfolio (Frosty-KSA.github.io)

Read this first in every session. Update it after every completed stage, not only at the end.

## Project in one paragraph
Static portfolio for an engineering student aiming at F1 aerodynamics (F1 in Schools cars, CAD, CFD, competitions,
personal projects). Hosted on GitHub Pages from `main`. **No build step**: files are served as they are. All content
lives in `data/content.json` + `/assets`; the public site only renders it. A private GitHub-API-backed admin panel at
`/admin` edits everything and publishes atomically to `main`. Built in 3 phases, each approved by the owner before
the next starts.

## Hard rules (owner's instructions — do not break)
- Work on branch `dev`. **Never merge into or push to `main` without the owner's explicit approval.** `dev` is pushed to origin as backup.
- Wherever a placement is shown, the national result appears alongside the regional one when there is one
  (cards, timeline, project results, awards `note`). Unit test enforces it.
- Never invent projects, achievements, numbers or text. Missing content = clearly marked `[PLACEHOLDER: …]`.
  The PUBLIC site never shows them: `js/shared/public-content.js` `forPublic()` strips markers on load (data.js, not in
  preview), drops lines/headings/items left empty; projects without an image get a designed trace cover, no hero box on the
  project page, CV button only once a CV file exists. Preview (`?preview=1`) still shows every marker for the owner.
- Never recover/reuse the old site. Never commit `/references` (git-ignored; design inspiration only).
- No orange anywhere in the colour scheme. Do not copy landonorris.com layout/branding/text/colours.
- No external CDNs: every library lives in `/lib/<name>-<version>/` (pinned). Fonts are self-hosted in `/fonts`.
- ES modules split by feature, **no file over ~400 lines**.
- Relative paths everywhere (`./data/…`, `./assets/…`) so a custom domain works. Never delete/overwrite root files like `CNAME`.
- Velo Racing is described in the past tense (team disbanded). The wind tunnel is a design in progress: never "built"/"tested".
- Skills: never list programming languages or CNC machining as skills.
- Do not say a feature works unless it was actually tested; after each test list exactly what was tested and the result.
- Ask for confirmation before deleting anything in the UI. Every image needs alt text.

## Design direction: A · "TELEMETRY" (final, chosen 2026-12-10)
- Dark base carbon `#0A0B0D`, panels `#121419`/`#181B21`, text `#ECEEF1`, muted `#8B919B`.
  Light theme: paper `#F2F3F5`, panel `#FFFFFF`, text `#0B0C0F`. Accent **Signal Magenta** `#FF2D78` (dark) / `#C90D55` (light).
  Accent colours and fonts are editable in admin → Settings.
- Type: **Archivo** variable (wdth 62–125, wght 100–900) — stacked headings use `font-stretch: 62%`, weight 900, uppercase;
  **JetBrains Mono** for readouts/labels. Files: `fonts/archivo-5.3.1.woff2`, `fonts/jetbrains-mono-5.3.1.woff2`.
- Signature details: telemetry traces behind the hero that draw away on scroll; split-letter hero name (outline line +
  solid accent line); faint 64 px grid; tool marquee whose speed follows scroll velocity; fade-up reveals (A's own —
  **not** C's wipe reveals); count-up readouts; "lap history" table rows that fill with accent on hover; fixed
  "LAP 03/05" section counter; pill CTA + square icon buttons.
- **Pinned "lap" of featured projects**: section pins and scroll moves cards horizontally. Must stay quick
  (~55vh of scroll per card), with a clear progress bar + "02 / 05" counter + clickable sector ticks.
- **Card glow (borrowed from C)**: radial accent glow that follows the pointer + accent outline on hover.
  On touch (`hover: none`) the glow shows on tap or on the card nearest the screen centre while scrolling.
- Cards: chamfered top-right corner (clip-path), sector badge, mono meta strip (category · period), title,
  and the **full card description** from the project's own `cardText` field (never auto-generated).
- **Reduced motion**: no pinning, no horizontal scroll, no traces animation/marquee/count-up; cards become a normal
  vertical grid and everything is visible immediately.

## Content structure — `data/content.json` (schemaVersion 1, covers all 3 phases)
Every user-facing text is a **localized object** `{ "en": "…" }` (Arabic later = add `"ar"`, no migration).
Stacked headings use `\n` between lines; the last line is drawn in the accent colour.
```
schemaVersion, updatedAt
settings: name*, eyebrow*, tagline*, bio* (md), email, links[{id,kind,label*,url}], cv{asset,label*},
          theme{defaultMode, accentDark, accentLight, fontHeading, fontBody, fontMono},
          analytics{goatcounterCode}, seo{description*, ogImage, siteUrl}, heroStats[{id,label*,value,unit,caption*,visible}],
          marquee[{id,text*}]
home: sections[{id, type: hero|marquee|about|featured|timeline|awards|skills|certificates|contact|custom,
                visible, title*, intro*, body* (custom only)}]           ← reorderable, custom sections addable
strings: { key: {en} }   ← every UI label/button/nav text; registry with descriptions in js/shared/strings.js
categories[{id, label*}]
projects[{ id "p_xxxxxxxx" (permanent), slug, status published|draft|hidden, featured, template,
           primaryCategory, categories[], title*, cardText*, period*, role*, team*, location*, statusNote*,
           summary*, body* (md), results[{id,text*}], stats[{id,label*,value,unit}], tools[str],
           hero{asset,alt*}, gallery[{id,asset,alt*,caption*,kind photo|cfd|screenshot}],
           models[{id,asset,preview,alt*,title*}], documents[{id,asset,title*}],
           videos[{id,provider youtube|vimeo,videoId,title*}],
           comparisons[{id,before,after,alt*,labelBefore*,labelAfter*,caption*}]   (alt required; shape mismatch = warning)
           charts[{id,asset(csv),title*,caption*,x{key,label*,unit},series[{key,name*,unit,visible}]}]  (≤5 series, one y-axis)
           related[ids], links[{id,label*,url}] }]
timeline[{id,status,period*,title*,org*,body*,projectId}]
awards[{id,status,date*,title*,event*,note*,projectId}]   (note = result shown alongside, e.g. national)
skills[{id,status,group*,items[{id,name*,note*}]}]
certificates[{id,status,title*,issuer*,date*,asset}]
assets{ "assets/…": {alt*, kind, width, height, bytes, keepOriginal, uploadedAt} }
```
(* = localized). Array order = display order. `data/version.json` = `{publishId, publishedAt}` written on every
publish; the site fetches it with `?t=now` and then `content.json?v=<publishId>` (cache-busting).
Migrations: `js/shared/migrate.js` `MIGRATIONS[n]` upgrades n→n+1; runs in site and admin; admin saves upgraded file.

## File map
```
index.html projects.html project.html(?id=p_…) print.html 404.html README.md sitemap.xml p/<id>/ (generated) robots.txt _config.yml favicon.svg .gitignore .gitattributes
css/        base.css cards.css home.css project.css chart.css print.css
js/shared/  public-content.js schema.js strings.js validate.js migrate.js i18n.js markdown.js dom.js asset-refs.js stl.js csv.js chart.js templates.js share.js
js/site/    theme-init.js boot.js analytics.js data.js header.js motion.js cards.js lap.js sections.js home.js projects-page.js
            project-page.js project-media.js gallery.js stl-viewer.js stl.worker.js notfound.js
data/       content.json version.json
assets/     img/ models/ docs/ data/ cv/      (created by uploads)
lib/        three-0.170.0/ marked-15.0.12/ dompurify-3.2.6/ sortablejs-1.15.6/
fonts/      archivo, inter-tight, unbounded, jetbrains-mono (5.3.1 woff2 + OFL)
admin/      index.html css/{admin,forms}.css js/ (see below)
tests/      serve.mjs fixtures.mjs make-test-site.mjs mock-github/{server,run}.mjs unit/ e2e/
```
Admin modules (`admin/js/`): `app.js` (boot, token gate, restore autosave, router), `shell.js` (sidebar / phone tabs,
save state, Preview, Publish), `config.js` (owner/repo/branch/apiBase, overridable on login), `auth.js` (token in
localStorage `mh-admin-token`, access check), `github-api.js`, `base64.js`, `repo.js`, `publish.js`, `publish-ui.js`,
`restore.js` (history + restore), `deploy-status.js`, `store.js` (IndexedDB `mh-admin`), `state.js` (working copy, dirty,
autosave, pending files), `upload.js` + `workers/upload.worker.js` + `media-tools.js` (EXIF strip, STL→binary, hash),
`ui/storage.js` (dashboard storage card), `generated.js` (share pages/sitemap/OG on publish+restore), `paths.js`, `ui/` (dialog, toast, fields, list-editor, md-editor, asset-picker),
`views/` (login, dashboard, projects, project-edit, project-media, collections [timeline/awards/certificates/categories],
skills, sections, strings, settings, media, history).

## How the admin panel works
- Token: fine-grained PAT (this repo only; Contents R/W, Metadata R, Pages R) pasted once → `localStorage` only,
  never committed. Logout clears it. 401/403/missing scope → exact message + link to README#token.
  `/admin` has `noindex`, is disallowed in robots.txt, and shows only the login form without a valid token.
- Working copy + pending files (blobs) autosaved to IndexedDB (`mh-admin` DB); restored on reopen.
- Preview: `index.html?preview=1` etc. read the working copy + pending blobs straight from the same IndexedDB.
- Publish (atomic, one commit): validate (block on errors) → GET ref; if head ≠ base SHA loaded at start →
  conflict dialog (reload / download backup / cancel) → create blobs (binary as Base64) → verify each by
  reading it back (byte-for-byte) → POST tree with `base_tree` = current tree (keeps CNAME etc.; deletions via
  `sha:null`) → POST commit → PATCH ref (non-force). Failure keeps edits + Retry. Then poll Pages build status.
- History: commits touching `data/content.json`. Restore = new commit whose `data/content.json` and `assets/**`
  equal the old commit's (blob SHAs reused, newer assets removed), code untouched. Never force-push.
- Uploads: size warn > 25 MB, block > 100 MB; EXIF/metadata stripped losslessly (JPEG APPn / PNG text+eXIf chunks)
  in a worker; alt text required for images. Usage check before deleting files.
- Repo is public: banner says drafts/hidden items are hidden on the site but readable in the repo.

## Implementation notes (things a future session must know)
- `lib/three-0.170.0/OrbitControls.js` is patched: it imports `./three.module.min.js` instead of bare `three` (no import map,
  because the CSP forbids inline scripts). STL parsing is our own `js/shared/stl.js` (worker `js/site/stl.worker.js`), not STLLoader.
- Never hand-edit between `<!-- og:auto -->` markers in index.html/projects.html, nor `p/`, `sitemap.xml` or the robots
  `Sitemap:` line: publish rewrites them from Settings (site address, SEO description, link preview image).
- Public pages have a CSP meta tag (`script-src 'self'`); no inline scripts. Theme is set pre-paint by `js/site/theme-init.js`.
- 404.html uses `<base href="/">` and root-absolute paths because GitHub Pages serves it at any depth.
- `.md`, `.sec__head`, placeholders live in `css/base.css`; `[hidden]` is forced to `display:none`.
- Light accent is `#C90D55` (5.15:1 on paper) — `#E0115F` failed WCAG AA for small text.
- LTR islands (3D viewer, lightbox stage, future slider/charts) use `dir="ltr"`; `isolateTechTerms()` wraps Re/Cd/units in `<bdi dir="ltr">`.
- Admin in a browser without real GitHub: `node tests/mock-github/run.mjs 8787`, rebuild the test site (its admin CSP
  allows 127.0.0.1), log in with token `good-token`, Repository settings → owner `test-owner`, repo `test-repo`, API `http://127.0.0.1:8787`.
- `loc()` fields mutate `obj[key].en` in place (other code keeps references to the localized objects).
- Real GitHub test (only Frosty-KSA/portfolio-test, token `PORTFOLIO_TEST_TOKEN` in .env): `node tests/real/portfolio-test.mjs --run`.
  To check LIVE pages there, first copy the committed code: `node tests/real/sync-code.mjs --run` (skips data/, assets/, tests/,
  README; refuses the real repo). The live test site is a project site: https://frosty-ksa.github.io/portfolio-test/
  Without `--run` it does nothing, because `node --test tests/` picks the file up.
- `tests/serve.mjs` gzips text like GitHub Pages does (Lighthouse is meaningless without it).
- Each public page has `<link rel="modulepreload">` for its whole static import graph — update them when imports change.
- Chart colours: 5 fixed slots `--s1..--s5` in `css/chart.css`, validated (dataviz skill validator) for CVD separation and
  3:1 contrast on the panel colour, per theme. Never add a 6th generated colour; a series keeps its slot when others hide.
  `.mono` uppercases text — never use it on anything containing units (mN vs MN).
- `renderMarkdown(md, { topLevel })`: biggest heading becomes h<topLevel> (2 on the project page, 3 inside sections).
- Deploy status: real GitHub sometimes labels a Pages build with the PREVIOUS commit and cancels builds of commits
  pushed seconds apart ("errored"). `watchDeploy` therefore matches by commit OR build created after the publish
  (`since`), and prefers the live `data/version.json` publishId (`checkLive`, only when admin runs on the site itself).
- Test site with fake media: `node tests/make-test-site.mjs && node tests/serve.mjs 8090 tests/.tmp/site` (git-ignored).

## Testing rules
- Always test through a local HTTP server: `node tests/serve.mjs 8080` (binds 0.0.0.0, prints LAN URL). Never file://.
  If something fails, check that first.
- `node --test tests/unit` — pure logic tests. `node --test tests/e2e` — admin logic against the local mock GitHub
  API (`tests/mock-github/server.mjs`), no network.
- Visual checks: headless Chrome via puppeteer-core installed in the session scratchpad (not in repo), at
  390/768/1440 px, both themes, reduced motion, console errors.
- Real end-to-end only against **Frosty-KSA/portfolio-test**, token in git-ignored `.env`, never logged/committed.
  Never commit test projects/files/commits to the real repo.

## Progress checklist
### Setup
- [x] Step 1 questions answered (placements → awards; 3 car projects + Gamma jigs CAD project; publish → main; multi-category)
- [x] Step 2 mockups A + C built, A chosen with C's card glow; /mockups deleted
- [x] Step 3 CLAUDE.md created
### Phase 1 (core)
- [x] Scaffolding, vendored libs, config files
- [x] Shared modules: schema, strings registry, validate, migrate, i18n, markdown + seed content.json + unit tests
- [x] Site design system + home (hero, marquee, about, pinned lap w/ glow, timeline, awards, skills, contact)
- [x] Projects list (filters) + project detail (gallery/lightbox, PDF, video, stats, tools, results) + STL viewer
- [x] Admin: auth, shell, CRUD + reorder for all collections, sections, site text, settings, uploads, editor, preview, autosave
- [x] Admin: atomic publish, Base64 + verify, conflict check, validation gate, errors/retry, deploy status
- [x] Admin: history + non-destructive restore
- [x] Phase 1 tests (unit, mock API, visual, Lighthouse, real portfolio-test E2E) + report to owner — **APPROVED 2026-12-10** (full suite 140/0)
### Phase 2 — **APPROVED 2026-12-10** (full suite 257/0 + real portfolio-test E2E of chart/comparison/optimised photo 20/0)
- [x] Before/after slider (site `js/site/compare.js`, LTR island, range input for keyboard) + admin editor with
      size/shape check and Crop & align (`admin/js/ui/align.js`, `views/project-compare.js`)
- [x] Smart CSV charts: parser `js/shared/csv.js` (delimiter, decimal comma, units in header/units row/cells, comments,
      bad rows with line numbers), own SVG renderer `js/shared/chart.js` (shared by site + admin preview), site
      `js/site/charts.js` (lazy CSV fetch), styles `css/chart.css`, admin `views/project-charts.js`
- [x] Templates (`js/shared/templates.js`): picked in the New project dialog; headings + [PLACEHOLDER] prompts only,
      results prompt for regional AND national; suggested-media hint in the editor
- [x] Image quality options: Add-image dialog = alt + Optimised JPEG / Optimised WebP / Keep original (JPEG/WebP only;
      PNG/GIF stay lossless). Re-encode in the worker (OffscreenCanvas), width capped at 2560 px, kept only if smaller.
      Default: photos optimised; `imageHint: 'cfd'|'screenshot'` (comparisons) and the align tool keep original
- [x] Improved 3D loading: size on the View 3D button, viewer code warms up on hover/focus/touch, Downloading % →
      Preparing stages, Cancel (AbortController); admin shows size + triangle count (warns > 500k) and renders a
      preview PNG from the STL (`admin/js/ui/stl-preview.js`)
- [x] Unused-file clean-up: `admin/js/ui/cleanup.js` — after Remove/Replace/list-item delete/align, a toast offers to
      delete a file that just became unused (confirm dialog, never automatic); dashboard shows unused count + Review
### Phase 3 — **APPROVED 2026-12-10**, merged dev → main (site live)
- [x] print.html PDF export (`js/site/print-page.js` toolbar + `print-doc.js` builder, `css/print.css`): pick projects and
      sections (?ids=, ?sections=, ?auto=1), static chart/comparison/3D-link versions, A4 page breaks, real text.
      Links in the PDF use Settings → Site address. Buttons: project page, projects page, admin dashboard (preview).
- [x] Share pages + OG + sitemap + copy link: `js/shared/share.js` (pure generators) + `admin/js/generated.js` (tree entries).
      Every publish AND restore writes `p/<id>/index.html` per published project (OG tags, noindex, meta-refresh to
      project.html), `sitemap.xml`, the `Sitemap:` line of robots.txt and the `<!-- og:auto -->` block (incl. canonical)
      of index.html/projects.html — same single commit, unchanged files not re-uploaded, stale share pages removed.
      Copy link copies `p/<id>/`; 404 page forwards a missing `p/<id>/` to the project.
- [x] GoatCounter (`js/site/analytics.js`, called at the end of `boot`): off until Settings → code is set. No GoatCounter
      script: one image request to `https://<code>.goatcounter.com/count` (CSP `img-src https://*.goatcounter.com` on every
      public page; script-src stays 'self'). Never counts preview, local/private hosts, DNT/GPC, or a browser that logged
      into admin (`localStorage.skipgc`, switch in Settings). webdriver → b=153 (ignored by GoatCounter). Settings section with
      setup steps; dashboard link.
- [x] Repo size details: dashboard "Storage" card (`admin/js/ui/storage.js`, pure `storageSummary` unit-tested): uploaded
      files now / after next publish (+upload / −delete), by type, largest 5, files > 25 MB, warning near 1 GB, and
      GitHub's whole-repo size (includes history; explained that it never goes down).
- [x] README (owner guide: token with expiry, login, editing, publishing, restore, GoatCounter, sharing/PDF, revoking a
      leaked token, github.com backup plan, repository size, custom domain, developer notes). `tests/unit/readme.test.mjs`
      keeps the anchors the admin links to (`#creating-a-github-token`, `#repository-size`) in sync.

## Session log
- 2026-12-10: Planning, mockups, direction A chosen. Owner wants full card descriptions (role, tools, all placements),
  a separate editable `cardText` per project, and every piece of site text editable in admin.
- 2026-12-10: Admin panel built and tested against the mock API (30 unit+e2e tests and a headless-browser click-through, all pass); then real portfolio-test E2E 28/28 + browser publish, Lighthouse mobile 95–96 / desktop 99–100, a11y/BP/SEO 100.
- 2026-12-10: Owner request: hero stats → 3 seasons / P2 best regional (Engine + Gamma) / P7 best national (Gamma 2023–24),
  50.8 g removed from the strip; stats get a caption; awards show the national result alongside.
- 2026-12-10: Fixed deploy-status getting stuck on mislabelled Pages builds (found by the real E2E). Full suite 140 pass / 0 fail. Phase 1 approved; Phase 2 started.
- 2026-12-10: Phase 2 built (slider, CSV charts, templates, image quality, 3D loading, clean-up) + PDF embeds now mount lazily.
  Full suite 257 pass / 0 fail incl. real portfolio-test; Lighthouse real pages mobile 94–96 / desktop 99–100, a11y 100.
  Real E2E on portfolio-test (admin in browser → publish → live pages) 20/0. Phase 2 approved; Phase 3 started.
- 2026-12-10: Phase 3 built (print/PDF, share pages + sitemap + OG on publish/restore, GoatCounter, storage card, README).
  Full suite 315 checks incl. real portfolio-test API 28/0 + admin 5/0 (one test-script timing flaw in 3e fixed → 9/0);
  real Phase 3 E2E on live portfolio-test 23/24, the failing check had no media to print (suite 7 had restored older
  content) → media republished (Phase 2 real script 20/0) and the live print page verified with photo, comparison, chart
  and a 3-page PDF. Lighthouse mobile 94–96 / desktop 99–100, a11y 100 (print.html SEO 63 = intended noindex).
  Note: real suites change portfolio-test content (restore) — run media-dependent live checks after them.
  Rerun from a clean state (test repo code reset to dev, start state checked: test project has photo/comparison/chart,
  GoatCounter off, fresh browser): real Phase 3 E2E 24/24, no admin console errors.
- 2026-12-10: Owner's tagline ("…who loves anything aerodynamic.") + bio added verbatim. Placeholders hidden on the public site
  (forPublic + trace covers); found and fixed project pages printing "null"/"false" for empty blocks (replaceChildren).
  Local suites 343/0 incl. new hide check 56/0 (every public page, 1440 dark + 390 light, preview still marked, filled items
  appear). Phase 3 approved by owner; dev merged into main.
