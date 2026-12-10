# Mohammed Hashem — engineering portfolio

The website at **https://frosty-ksa.github.io/** and the private editor behind it at **https://frosty-ksa.github.io/admin/**.

- Everything you see on the site (text, projects, photos, 3D models, PDFs, charts) lives in `data/content.json` and the
  `assets/` folder. The site only displays it.
- You change content in the **admin panel**, in a browser, on a computer or a phone. Pressing **Publish** saves everything
  to GitHub in one step, and the live site updates about a minute later.
- There is no build step and nothing to install. GitHub Pages serves the files as they are.

Contents: [Creating a GitHub token](#creating-a-github-token) · [Logging in](#logging-in) ·
[Editing content](#editing-content) · [Publishing](#publishing) · [Restoring an earlier version](#restoring-an-earlier-version) ·
[Visitor statistics (GoatCounter)](#visitor-statistics-goatcounter) · [Sharing and PDF](#sharing-links-and-the-pdf-portfolio) ·
[If your token leaks](#if-your-token-leaks-revoke-it) · [Backup plan: editing on github.com](#backup-plan-editing-contentjson-on-githubcom) ·
[Repository size](#repository-size) · [Custom domain](#custom-domain) · [For developers](#for-developers)

---

## Creating a GitHub token

The admin panel talks to GitHub with a **fine-grained personal access token**. The token is like a password that can
only touch this one repository. You create it once per device (or reuse it) and paste it into the login screen.

1. On github.com, click your profile picture → **Settings** → **Developer settings** (at the bottom of the left menu)
   → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. **Token name:** something you will recognise, e.g. `Portfolio admin – laptop`.
3. **Expiration:** choose a date, e.g. **90 days**. Avoid "no expiration". When the token expires the admin panel
   says the token is no longer valid; create a new one and log in again. GitHub emails you a few days before it expires.
4. **Repository access:** choose **Only select repositories** and pick **Frosty-KSA/Frosty-KSA.github.io**.
   Do not give it access to all repositories.
5. **Permissions → Repository permissions**, set exactly these three:
   - **Contents: Read and write** (to save content and files)
   - **Metadata: Read-only** (GitHub selects this automatically)
   - **Pages: Read-only** (so the panel can show when the live site has finished updating)

   Leave everything else on "No access".
6. Click **Generate token** and **copy it now** (it starts with `github_pat_`). GitHub shows it only once.
   If you lose it, delete it and make a new one.

Never put the token in a file in the repository, in an email or in a chat. The admin panel keeps it only in the browser
where you pasted it.

## Logging in

1. Open **https://frosty-ksa.github.io/admin/**.
2. Paste the token into **GitHub token** and press **Log in**.
   - "Your GitHub token is missing, expired or revoked" → create a new token (above).
   - "Your token does not have the permissions this needs" → the token is missing **Contents: Read and write** or does not
     include this repository. Edit the token on GitHub (or make a new one) with the permissions above.
   - A warning that deploy progress cannot be shown → add **Pages: Read-only** to the token. Everything else still works.
3. Leave **Repository settings** alone. It only exists for working on a test copy of the site.
4. **Log out** (in the menu) removes the token from that browser. Always log out on a computer that is not yours.

The admin page is hidden from search engines and shows nothing but the login form without a valid token.

## Editing content

The menu has: **Dashboard, Projects, Home sections, Timeline, Awards, Skills, Certificates, Categories, Site text, Media,
Settings, History**. On a phone, the main four are tabs at the bottom and the rest are under **More**.

- **Dashboard** shows what you have changed but not yet published, placeholders still to fill in (`[PLACEHOLDER: …]`),
  images missing alt text, errors that block publishing, storage use, and links to the live site, the PDF portfolio and
  visitor statistics.
- **Projects:** add a project (choose a template to get suggested headings), then fill in the card text, details, photos,
  3D models (STL), PDFs, videos (YouTube/Vimeo), before/after comparisons and CSV charts. Use **Status** to control
  visibility: **Published** (on the site), **Draft** (work in progress) or **Hidden** (taken off the site but kept).
  **Featured** puts a project in the scrolling "lap" on the home page. Drag (or use the arrows) to change the order.
- **Home sections:** show, hide, reorder or add sections of the home page, and edit their titles.
- **Timeline, Awards, Skills, Certificates, Categories:** lists you can add to, edit, reorder and delete from.
  An award's **note** is where the national result goes, next to the regional one.
- **Site text:** every label and button on the site (menu, "View project", and so on).
- **Media:** every uploaded file, where each is used, alt text, and clean-up of files nothing uses.
- **Settings:** name, tagline, bio, hero numbers, contact links, CV, colours and fonts, site description and link-preview
  image, site address, visitor statistics.

Good to know:

- **Your edits are saved in the browser as you type** (even before publishing). If you close the tab, they are still
  there when you come back on the **same browser and device**. Other devices only see what you have published.
- **Every image needs alt text** (a short description for people using screen readers). Uploading asks for it.
- **Deleting always asks for confirmation.** After removing or replacing a file, the panel offers to delete the
  old file if nothing else uses it. It never deletes files on its own.
- Photos are optimised on upload (smaller file, same look) unless you choose **Keep original**. CFD plots and screenshots
  keep their original quality by default.
- **Preview** (eye icon) opens the real site with your unpublished edits, drafts included. Only you can see it, in that
  browser.
- **The repository is public.** Drafts and hidden projects are not shown on the site, but anyone who looks at the
  repository on GitHub can read them. Do not put anything private in the admin panel.

## Publishing

Press **Publish**. The panel then does this:

1. Checks the content. Errors (for example an image without alt text) block publishing and are listed so you can click
   straight to them. Warnings do not block.
2. Checks that nobody changed the site somewhere else since you opened the panel. If someone did, nothing is
   overwritten. You can **Load the latest** (dropping your unpublished edits), **Keep my edits** (they go on top of
   the newer version) or **Download backup** first.
3. Uploads new files, checks that each one arrived byte for byte, and saves everything as **one** change (one commit).
   It also updates the link previews, the share pages and the sitemap.
4. Shows the deploy status: *Deploy queued… → Deploying… → Live ✓*, usually within 1–2 minutes.

If publishing fails (no internet, GitHub down), **nothing is lost**. Your edits stay in the browser and you can press
**Retry**.

## Restoring an earlier version

**History** lists every published version of the content, newest first.

- **Download** saves that version's `content.json`, as a backup copy.
- **Restore** makes the site's content and uploaded files exactly as they were in that version. It does this as a
  **new** version on top, so nothing is erased. You can even restore the version you just replaced. The site's design and
  code are not changed, only content and files.

## Visitor statistics (GoatCounter)

Statistics are **off until you enter a code**. GoatCounter counts page views without cookies and without collecting
personal data. The site sends one tiny request per page view and loads no outside script.

1. Create a free account at **https://www.goatcounter.com/signup** (free for personal, non-commercial sites).
2. Pick a code. Your statistics will be at `https://<code>.goatcounter.com`.
3. Skip GoatCounter's "add this script to your site" step. This site already sends the visits itself.
4. In the admin panel: **Settings → Visitor statistics (GoatCounter)**. Type the code (just the code, e.g.
   `mohammed-hashem`, not the whole address), then **Publish**.
5. Open the live site in a private window. The visit appears in GoatCounter within a minute or two.

Not counted: previews, your own browser once you have logged into the admin panel (you can change this with
**Count my own visits from this browser**), visitors whose browser asks not to be tracked, and automated browsers.
The dashboard has a link to your statistics. To turn statistics off, empty the code and publish.

## Sharing links and the PDF portfolio

- **Copy link** on a project copies a short address like `https://frosty-ksa.github.io/p/p_k7m2q9ra/`. Pasted into
  LinkedIn, WhatsApp, etc., it shows a preview card with the project title, card text and cover image, then opens the
  project. These share pages, `sitemap.xml` and the home page's preview are regenerated on every publish.
  The **Link preview image** and **Site description** in Settings are used for the home page.
- **Save as PDF** (on a project, on the Projects page, and on the dashboard) opens a printable version. Choose projects and
  sections, then press **Save as PDF / Print** and pick "Save as PDF" as the printer. The PDF has real, selectable
  text. Each project starts on a new A4 page. 3D models and videos appear as links.

## If your token leaks (revoke it)

If a token might have been seen by someone else (pasted somewhere, a lost or shared device):

1. **Delete it immediately:** github.com → profile picture → **Settings → Developer settings → Personal access tokens →
   Fine-grained tokens** → click the token → **Delete**. It stops working at once. Deleting the token does not change
   anything on the site.
2. Check the repository for changes you did not make: open the repository on GitHub → **Commits**, or the admin
   panel's **History**. If something was changed, use **Restore** on the last good version.
3. Create a new token (see [Creating a GitHub token](#creating-a-github-token)) and log in again on your devices.
4. If you also suspect your GitHub password, change it and turn on two-factor authentication.

## Backup plan: editing content.json on github.com

If the admin panel cannot be used (for example while away from your usual devices), you can still fix text directly on
GitHub:

1. Open the repository on github.com → `data/content.json` → click the **pencil** (Edit).
2. Change the text you need. Keep the JSON format intact: quotes, commas and brackets. Every text looks like
   `"title": { "en": "Team Gamma" }`, so only change the words inside the quotes.
3. **Commit changes** (directly to `main`).
4. Then open `data/version.json`, edit it and change the `publishId` value to anything new (e.g. add `-2`), and commit.
   This makes visitors' browsers fetch the new content straight away.

If the JSON is broken, the site shows "No signal" instead of the page. In that case use **History** on github.com
(the clock icon on `content.json`) to copy back an earlier version. Once the admin panel works again, open it and
**Publish** once. The panel repairs the share pages, sitemap and link previews from the current content.

To restore an old version without the admin panel: on github.com, open `data/content.json` → **History** → pick a version
→ **View file** → **Raw**, copy everything, then edit the current file, paste it over the contents, and commit
(plus the `version.json` step above).

## Repository size

GitHub Pages allows about **1 GB** for the published site. The dashboard's **Storage** card shows how much the uploaded
files take now and after your next publish, by type, with the largest files. Tips:

- Let photos be optimised on upload. A 6 MB camera photo becomes ~0.5 MB at full screen sharpness.
- Upload STL files as they are; the panel converts text STL to the smaller binary form. Files over 25 MB get a warning;
  GitHub refuses files over 100 MB.
- Use **Media → Clean up unused files** to delete files that nothing uses (it lists them and asks before deleting).
- The "whole repository" number includes the **history** of every version, which is what makes Restore possible. It
  does not go down when you delete files. That is normal and only becomes a concern at several GB.

## Custom domain

If you add your own domain later: set it up in the repository's **Settings → Pages → Custom domain** (GitHub creates the
`CNAME` file; never delete it), then in the admin panel change **Settings → Site address** to the new address and
**Publish**, so link previews, share pages and the sitemap use it.

---

## For developers

- Plain HTML/CSS/ES modules, no build step, no CDN. Libraries are vendored and pinned in `lib/`, fonts are self-hosted
  in `fonts/`. Every public page has a strict Content Security Policy (`script-src 'self'`).
- `data/content.json` (schema version in the file; upgrades in `js/shared/migrate.js`), `js/shared` (shared by site and
  admin), `js/site` (public pages), `admin/` (editor using the GitHub REST API). `CLAUDE.md` has the full file map and
  design notes.
- Run locally: `node tests/serve.mjs 8080` then open `http://localhost:8080/` (never open the files directly).
- Tests: `node --test tests/` (unit tests + admin publishing against a local mock GitHub API, no network).
  Admin against the mock in a browser: `node tests/mock-github/run.mjs 8787`, log in with token `good-token`, and set
  Repository settings to owner `test-owner`, repository `test-repo`, API `http://127.0.0.1:8787`.
- Real end-to-end tests run only against the separate `Frosty-KSA/portfolio-test` repository
  (`tests/real/`, token in a git-ignored `.env`).
