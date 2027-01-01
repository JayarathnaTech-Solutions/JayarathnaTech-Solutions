# JayarathnaTech Solutions — Agent Guide

`CLAUDE.md` and `AGENTS.md` are byte-identical copies of this guide; edit both together.

## Project

JayarathnaTech Solutions agency website. **One React SPA, not a monorepo**, with two
route trees in `src/App.tsx`:

- **Public site** (`/`): Home, About, Services, Projects + detail, Blog + post, Contact,
  tokenized testimonial submission (`/testimonial/:token`), 404. Floating Gemini chat
  widget on every public page.
- **Admin dashboard** (`/admin/*`, Google or password sign-in, invite-only staff): Dashboard,
  Projects, Companies, Testimonials, Work, Accounts (Quotes with AI requirement refinement,
  a payment plan of three, two or one payments, and bank details on the PDF; Invoices; Receipts; Expenses; Reports),
  Customers (contact records, no login), Agreements, Staff, Settings (the one
  company bank account; the computers whose Claude has the AI team).

There is no customer login. The old engagements feature and `/portal` were removed; see
"Invoices and receipts" for what is left of their data.

**Admin is served only on the admin subdomain.** `App.tsx` compares
`window.location.hostname` against `ADMIN_URL` (`src/lib/siteInfo.ts`,
`admin.jayarathnatechsolutions.com`). On that host it renders *only* admin routes; on
every other host (including `localhost`) it renders *only* public routes, so
`/admin` hits the 404 page during plain `npm run dev`. Same Vercel deployment serves
both hosts. Any link the admin panel hands to a customer (testimonial invites, and
anything similar) must be built from `SITE_URL`, never `window.location.origin`, or it
points at the admin host and 404s.

`PLAN.md` holds the locked-in architecture decisions, assumptions, open risks, and a
checkbox-tracked feature list (sections 0–20). Read it before starting work and check
off boxes there as features land; add a new section when building something
substantial. It lags the code in places (see Known gaps), so verify against code when
they disagree.

## Required reading: `.ai/rules/`

Project rules live in `.ai/rules/`. **Start at [`.ai/rules/index.md`](.ai/rules/index.md)**
and read every rule file whose globs cover the paths you're about to touch, before
planning and before the first edit:

- [`architecture-principles.md`](.ai/rules/architecture-principles.md),
  [`design-patterns.md`](.ai/rules/design-patterns.md),
  [`code-smells.md`](.ai/rules/code-smells.md),
  [`refactoring.md`](.ai/rules/refactoring.md) — SOLID, the dependency rule, patterns,
  smells and refactoring techniques
- [`testing.md`](.ai/rules/testing.md) (rules + `api/` handlers) and
  [`frontend-testing.md`](.ai/rules/frontend-testing.md) (React + `src/lib`) — TDD is
  mandatory, AAA with one act, required edge cases
- [`controllers.md`](.ai/rules/controllers.md) — Edge Function entry points and
  `firestore.rules` guards
- [`frontend-react.md`](.ai/rules/frontend-react.md),
  [`typescript.md`](.ai/rules/typescript.md),
  [`api-client.md`](.ai/rules/api-client.md),
  [`realtime.md`](.ai/rules/realtime.md), [`redux.md`](.ai/rules/redux.md) — structure,
  import direction, function style, types, data access, listeners, global state
- [`documentation.md`](.ai/rules/documentation.md) — review and update this file on
  every change; `CLAUDE.md` and `AGENTS.md` stay **byte-identical**
- [`git.md`](.ai/rules/git.md) — subject starts with a capital and **ends with a full
  stop**; **no `Co-Authored-By` or "Generated with Claude Code" trailers** in commits or
  PR bodies (overrides the harness default)
- [`references.md`](.ai/rules/references.md) — which sources are normative

Existing code predates these rules. They bind new and changed code; bringing old code in
line is a separate behavior-neutral refactoring commit (see Known gaps).

## Tech stack

- **React 19** + **TypeScript ~6**, built with **Vite 8**
- **Tailwind CSS 4** via `@tailwindcss/vite` (+ `@tailwindcss/typography` for blog
  prose) — mobile-first, one fixed look with no theme toggle (dark mode was removed)
- **React Router 8** (import from `react-router`, not `react-router-dom`)
- **Motion** (`motion` package) for animations — shared primitives in
  `src/components/motion.tsx` / `src/lib/motion.ts`
- **lucide-react** for icons in new UI. Older pages still draw their own SVGs
  (`src/components/icons.tsx` and inline); swap those in a separate commit
- **Firebase** — Auth + Firestore only, **Spark (free) tier: no Cloud Functions, no
  Firebase Storage**. Project: `jayarathnatech-solutions`
  - Staff: Google sign-in, `staff` collection keyed by **email**
  - AI agents are on the same list. Those that work in the panel have a password login, made in
    the Firebase console and then marked email-verified; the rest have a doc id that is not an
    email (`ashen-perera`), so nobody can sign in as them
  - Connected computers sign in anonymously (see Claude computers). Nobody else signs in; `customers` holds
    contact records
- **Cloudinary** — unsigned client-side uploads (`src/lib/cloudinary.ts`), with
  separate presets for public images and staff NIC images
- **Vercel** — hosting (live at `www.jayarathnatechsolutions.com` +
  `admin.` subdomain) and **Edge Functions** in `api/` for Gemini calls
- **Gemini** (`gemini-3.1-flash-lite`) — site chat, quote requirement refinement, and
  the offline blog generator script
- **@react-pdf/renderer** — quote, invoice, and agreement PDFs (`src/lib/*Pdf.tsx`)
- **react-markdown** + `remark-gfm` — blog posts and chat replies
- **Web3Forms** — emails the contact form and the chat's contact details
  (`src/lib/contactEmail.ts`). Enquiries are only emailed, never stored; **GA4** analytics
- **Jest 30** (babel-jest) + **React Testing Library** + `@firebase/rules-unit-testing`

## Commands

- `npm run dev` — Vite dev server (also serves `/api/*` locally via plugins in
  `vite.config.ts`)
- `npm run build` — `scripts/generate-sitemap.mjs` (reads live Firestore `projects` +
  `src/content/blog/posts.json`, writes `public/sitemap.xml`), then `tsc -b && vite build`
- `npm run lint` — ESLint
- `npm run preview` — preview a production build
- `npm test` — app unit tests once (Jest, `jest.config.js`, jsdom, Firebase SDK mocked,
  no emulator). Only `src/test/unit/**`
- `npm run test:watch` — same suite, watch mode
- `npm run test:rules` — Firestore security-rules tests (`src/test/rules/*.rules.test.ts`,
  `jest.rules.config.js`, `--runInBand`) via `firebase emulators:exec`; starts and
  stops the emulator itself. Needs a JRE; first run downloads the emulator jar (~150MB)
- `npm run emulators` — Firebase emulators standalone (Auth :9099, Firestore :8080,
  UI :4000)
- `npm run generate-blog-posts` — one-off: calls Gemini per topic, writes
  `src/content/blog/posts/<slug>.md`, `posts.ts`, and `posts.json`. Idempotent (skips
  existing slugs). Needs `GEMINI_API_KEY`
- `npm run generate-og-image` — draws `public/og-image.jpg` from the hero layers with headless
  Chrome (`CHROME_PATH` if it isn't `google-chrome`). Re-run it when the hero changes
- `npm run fetch-photos` — `sharp`-based; writes the CC0 page photos in `src/assets/photos/`,
  sources in its `CREDITS.md`
- `npm run generate-sitemap` — sitemap only

Run a single unit test file: `npx jest src/test/unit/quote.test.ts`.

## Layout

```
api/              Vercel Edge Functions (chat, quoteAi). Each
                  `<name>.ts` is a thin Request/Response wrapper around a shared
                  `<name>Handler.ts`; own tsconfig (referenced from tsconfig.json)
scripts/          Node build/content scripts (sitemap, blog generation, images) and
                  the AI agents' scripts (usage, skills, pull request reviews)
.github/          The workflow that posts the AI reviewer's reviews
src/pages/        Public routes
src/components/   Shared/public UI (Navbar, Footer, Seo, JsonLd, ChatWidget,
                  SlidePanel, ConfirmDialog, motion primitives, ...)
src/admin/        Admin layout, RequireAuth + useAuthStatus/AuthContext,
                  AdminTheme + admin.css, adminNav, pages/, components/ (Sidebar,
                  Topbar, PageSearch, dashboard/, billing/, NicImageUpload)
src/lib/          Cross-cutting logic: Firestore mappers (`firestore.ts`), data hooks
                  (`useFirestoreCollection`, `useBilling`, `useBankDetails`, ...),
                  quote math (`quote.ts`), invoice rules (`invoices.ts`), invoice and
                  receipt writes (`billing.ts`), PDF generators, Cloudinary upload,
                  site constants (`siteInfo.ts`), blog loader
src/content/agentSkills.json  The AI agents' skills, read by the site and a script
src/content/blog/ Blog metadata (`posts.ts` + plain-data mirror `posts.json`) and
                  markdown bodies (`posts/*.md`, loaded via `import.meta.glob`)
src/firebase/     `config.ts`, the one app
src/types/        Shared TS types, one file per domain, re-exported by `index.ts`
src/test/         `setup.ts`, `unit/` (jsdom), `rules/` (emulator), `support/` (render
                  helper `renderAtRoute`, factories like `buildStaffMember`, Firestore
                  fakes like `bankDetailsSnapshot`)
jest/             Jest-only support files (see Testing below)
.ai/rules/        Project rules for agents and developers (see Required reading)
```

## Public site look

Night headers and bands over light sections. The palette is in `@theme` in
`src/index.css`: `night`, `ink`, `dusk`, `mist`, `blush`, `iris`. The admin panel has its own
dark look in the logo's blue (next section).

- **Every public page must open with a night section** (`PageHero`, or `bg-night` padded
  by `--nav-bottom`). The navbar is white on glass until the page scrolls, so it is
  unreadable over a light top.
- `--nav-*` in `src/index.css` sizes both `Navbar.css` and the home hero, whose headline
  is measured to clear the bar.
- **Home hero** (`CinematicHero`): a 6 s intro on one clock. All timings live in
  `src/lib/heroTimeline.ts`; `useHeroIntro` applies them to elements by `data-track`.
  It plays once per page load, and is skipped for reduced motion or data saver. Fixed UI
  that must stay hidden until the reveal gets the `waits-for-hero` class.
- Changing the giant word means re-measuring `--word-em` in `CinematicHero.css`.
- Hero images and videos are compressed local copies in `src/assets/hero/`, reached
  through `src/lib/heroMedia.ts`; its `README.md` has the encoding settings and the
  framing rule replacements must keep. Page photos go through `src/lib/sitePhotos.ts`.
- Buttons, links and inputs use the class constants in `src/lib/ui.ts`.

## Project screenshots

- `projects.screenshots` is optional: `{ url, view: 'web' | 'mobile', caption }[]`, array order = display order,
  at most 24 (`MAX_SCREENSHOTS`). `screenshotsFrom` (`src/lib/screenshots.ts`) drops bad entries on read.
- The admin form writes the field only when the list changed, so editing something else never touches it.
- Show pictures through `toResizedUrl` (`src/lib/cloudinary.ts`), with `object-contain`: they are never cropped.
- Visitors' large view is `ScreenshotViewer` (no download). The open picture is in history state, so Back closes it. `ImageLightbox` is the admin's, with Download.

## Admin look

Dark surfaces, the logo's blue as the one accent, borders instead of shadows, General Sans. Colours are the
`admin-*` tokens in `@theme`; use those in new admin UI.

- `AdminTheme` wraps every admin route (sign-in included) in `.admin-theme` and loads the
  font from Fontshare there, so the public site never requests it.
- Older admin pages and the shared dialogs and form fields still use slate/blue/white utilities. `src/admin/admin.css` re-points those colours while
  `.admin-theme` is on the page. A colour family new to an admin page needs an entry there.
- Pick the blue by job: `admin-accent` (the exact logo blue) for bars, borders and rings,
  `admin-accent-light` for text, `admin-accent-fill` behind white text. The logo blue itself
  fails 4.5:1 both as small text and behind it.
- Text on red or green fills is dark, never white (white is under 3:1).
- Pages and their roles are listed once, in `src/admin/adminNav.ts`; the sidebar, page
  search and breadcrumb all read it.
- Render dialogs outside the sidebar and header. Both are sticky, so they are separate
  stacking layers and a dialog inside one is painted under the other.
- Dashboard figures are pure functions in `src/lib/dashboardMetrics.ts`; `useDashboardData`
  keeps them live through listeners. Non-admins open none on money (invoices, receipts, engagements,
  customers, expenses): the rules refuse them, and one refused listener puts the page in its error state.
- "Left after expenses" is money received minus expenses, one currency at a time, negative when more
  was spent. Never call it profit.

## Invoices and receipts

- Numbers (`INV-000001`, `RCT-000001`) are the doc ids. They come from `counters/{invoices,
  receipts}`, taken in the same transaction that saves the document, so they never repeat.
- **All writes go through `src/lib/billing.ts`.** A receipt and its invoice's `amountPaid`
  always change together; `firestore.rules` refuses one without the other.
- Nothing is edited or deleted. A mistake is voided with a reason (one-way) and issued
  again. An invoice with payments needs its receipts voided first.
- Status is worked out from the balance and due date (`invoiceStatus`), never stored.
  Dates are plain `yyyy-mm-dd` days; don't pass them to `new Date()` directly.
- Void documents never count in totals or the sales report. The report is before tax and
  never mixes currencies.
- The PDFs' status seal is `src/lib/pdfSeal.tsx`, drawn under the text.
- Invoices opens on unpaid ones; a paid invoice is found under Receipts or its own tab.
- A quote's "Convert to invoice" opens `/admin/invoices?quote=<id>`. Issuing it sets the
  quote to accepted with its `invoiceNumber`, so it isn't offered again.
- Quotes invoiced before they stored an `invoiceNumber` still offer "Convert";
  `findSameInvoice` warns when the customer already has an invoice for that amount.
- **Old engagement invoices** live in the same `invoices` collection with a different shape
  (`engagementId`, `status`, `amount`), two halves per project. The docs can't be rewritten,
  so `loadBilling` fixes them on read:
  - `joinSplitInvoices` shows both halves as one invoice. `partIds` holds the real doc ids;
    pay and void through those, never `id`
  - `oldPaymentReceipts` lists their payments as receipts, dated like the invoice (not
    `verifiedAt`, the day staff confirmed). `hasDocument: false` means there is no doc to void
  - `dropAbandonedInvoices` leaves out every invoice of a deleted engagement, paid or not.
    That and the project title are why `engagements` is still readable

## Expenses

- Saved in `expenses` (admin and finance), written through `src/lib/expenses.ts`; the sums are pure
  functions in `src/lib/expenseReport.ts`. They can be edited and deleted.
- `project` is free text, compared without case or outer spaces. Receipts hold no project, so
  Received and Left are only shown for all projects together.

## Work

- Tasks, bugs, designs and releases in `workItems`, for admin, ceo, uiux, developer and qa.
- The steps are one table in `src/lib/workFlow.ts` and the same table in `firestore.rules`; change
  both together. Only an admin approves designs and releases, and content is locked from review on.
- An update either edits or moves an item, never both. Sending back needs a reason.
- For the admin the page also lists the AI agents' jobs, read live from `agentJobs`. They are never written to
  `workItems`, and only the admin's page mounts that listener, because the rules refuse it to everyone else.

## AI team on the Dashboard

- The admin's Dashboard opens with what the AI agents did (`src/admin/components/dashboard/agents/`), from
  `agentJobs`, `agentPackets` and `agentLimits`. Only an admin may read them all; besides the script below, only
  connected computers write there, each its own (see Claude computers).
- `scripts/agent-usage.mjs` writes them from the owner's computer and connected ones, run by Claude Code hooks in the owner's
  `~/.claude/settings.json`. It uses the owner's firebase-tools sign-in, which rules don't apply to, so
  `scripts/agentUsage/store.cjs` refuses every other path. It must never block a session or save chat content.
- The hook that starts work starts the session's one watcher, a process of its own that outlives the session, which updates running jobs every 5 s, or 10 s with
  more than 3 running, to stay under the free tier's daily writes (`scripts/agentUsage/watch.cjs`). To `agentJobs` it
  writes figures and a missing title only, never `status` or `endedAt`, so it can't undo a finish. Those hooks must be `async`.
  No hook runs when the owner stops a session or closes it in the middle of work, so the watcher saves that finish itself: at once
  when the transcript says it was interrupted or the Claude Code process that ran it is gone, else after 30 quiet minutes, tried again while
  offline. It lasts as long as the work does. What the hooks share is in the system temp folder.
- **What an agent received and sent** is in `agentPackets/{jobId}`: the newest 150 and the totals. Never save text,
  contents or a full command there. Names come only from `scripts/agentUsage/names.cjs`: commands and skills from its
  lists, files by their path inside the project, websites by their host. Anything else is saved as "" or "Outside the
  project". Tokens per packet are an estimate and always say "about".
- `updatedAt` there is written at least once a minute while a job runs. "Live" needs it to be under 2 minutes old.
- One agent can run several copies at once. Cards, circles and the line under the ring count its running jobs
  (`workingCount`), so "agents working" there counts copies.
- A moving dot on the ring is always one real packet that arrived after loading. Don't add decorative ones.
- The Data tab listens through one store, one listener per job (`src/lib/useAgentPackets.ts`). If those reads are
  refused, the rest of the AI team view must keep working.
- `resumedAt` is when the present stretch of a job began; "so far" times and the 6-hour stale rule count from it.
- `node scripts/agent-usage.mjs backfill` lists past jobs from the transcripts; `--save` writes them.
- "Tokens" is new input plus output. Cache reads are about ten times larger, so they are always shown apart.
- The plan limits come from a Claude Code mod on the owner's computer (`session.measure`), which runs
  `agent-usage.mjs limits` when a figure moves. `planLimitsAt` turns a window to 0% once its reset time passes.
- An agent's panel has a Skills tab. The 2,429 skills are listed in `src/content/agentSkills.json`; only the ids
  switched **off** are stored, in `settings/agentSkills` (admin; connected computers read it), so a missing document means all on.
- `node scripts/agent-skills.mjs list <agent>` prints the names of the ones that are on, by `group`; add a group to
  read what each is for. Keep that text under 10,000 characters: Claude Code cuts a hook's text there. Past 9,500 it
  gives each group's size, and the names go to `agent-skills-index-<agent>.md` beside the library, switched-on ones only. It
  can only read that one document (`scripts/agentSkills/reader.cjs`). The skill texts are on the owner's
  computer, in `~/.claude/skills/jayarathnatechsolutions/library/`, never in this repo: they are other people's work.
  Rows with `"only": "laravel"` are left out unless a `composer.json` in the project, or in a folder at its root,
  requires Laravel.
- `workItems.sentBack` goes up by one when a QA login fails a task or bug; the rules allow no other change to it.

## Claude computers

- Settings has "Connect a computer": the owner names it, copies one command and runs it on any computer with Claude
  Code. `public/connect.mjs` installs the team there: agents, skills, `/team` and the hooks.
- Each computer signs in as its own **anonymous** Firebase user, never with the owner's Firebase login. The command
  holds a code that works once and for 10 minutes (the rules allow 15 at most); using it creates `agentComputers/{uid}` and deletes the code in one
  commit. Deleting that document in Settings ends all its access. Anonymous sign-in must stay switched on in the
  Firebase console, with its "auto clean-up" off: that would delete every computer's sign-in after 30 days.
- A connected computer may write only its own `agentJobs`, `agentPackets` and `agentLimits` (they carry its uid in
  `computer`) and read `settings/agentSkills` and `agentBundle`. The owner's own computer writes no `computer` field
  on jobs and is `main` in `agentLimits`.
- `node scripts/agent-team.mjs publish` puts the team's files in `agentBundle`; run it after changing a skill, an agent
  or an agent script, or other computers keep the old ones. `--dry-run` shows the size, `check` looks over the
  owner's computer. The files run as hooks on those computers, so only the owner's script may write there.
- `computer.json` beside `scripts/` is what makes the scripts use the computer's own sign-in
  (`scripts/agentConnect/client.cjs`); without it they use firebase-tools.
- Plan limits are saved per Claude account (a hash of its id) and shown by its email, so changing account never mixes
  two accounts' figures. The desktop app and the terminal can be signed in to different accounts.

## Pull requests and the code reviewer

- Changes reach `main` through a pull request. Ruwan, the AI code reviewer, reviews each one on GitHub; the owner
  decides the merge, which deploys.
- GitHub doesn't let anyone approve their own pull request, so `scripts/agent-review.mjs post` starts
  `.github/workflows/agent-review.yml`, which posts the review as `github-actions[bot]`. Anyone with write access can
  start it, so never let that approval alone satisfy a branch protection rule.
- `agent-review.mjs hook` runs as a Claude Code hook after `gh pr create` and `git push`, and when a session starts.
  A pull request's title, body and branch name never go into the hook's text: anyone can write them.
- The workflow's inputs reach the shell through `env` only. Keep `${{ }}` out of `run` scripts.

## Several people on one browser

- Each person has their own named Firebase app (`src/lib/accountSlots.ts`, `src/firebase/config.ts`),
  so "Switch account" needs no password. localStorage holds only the app's name, email and name.
- Sign out with `signOutAccount` (`src/lib/accounts.ts`), never `signOut(auth)`, or the person stays
  on the switch list.

## Agreements

- Saved in `agreements` (admin and editor only: they hold NIC numbers), read and written
  through `src/lib/agreements.ts`. They can be edited and deleted.
- `paymentPlan` picks the payment clause in `src/lib/agreementTerms.ts`, from the same plans as a
  quote (`src/lib/paymentPlan.ts`); older documents have only `splitPayment`. The rest of the contract text is in `agreementPdf.tsx`.
- `signedOn` is the day it was last saved and is printed under our signature, so
  downloading it again later gives the same document.

## Roles and access

`StaffRole` = `admin | ceo | finance | editor | developer | hr | qa | intern | uiux`.

- `admin` — everything, including Invoices, Receipts, Expenses, Reports, Staff, Customers, Settings
- `ceo` — Work, and read-only Quotes, Invoices, Receipts, Expenses, Reports, Customers and Staff.
  Only an admin can give or take this role
- `finance` — Quotes, Invoices, Receipts, Expenses, Reports, Customers. Only an admin can give or
  take this role
- `editor` — Dashboard, Projects, Companies, Testimonials, Quotes, Agreements;
  none of the other pages above
- `developer` / `qa` / `uiux` — Work only
- `intern` — no pages; `AdminLayout` tells them so
- `hr` — Staff page only, plus `staffRecords` (personal info/NIC images), never for
  admin, ceo or finance targets

UI enforcement is `visibleTo` in `src/admin/adminNav.ts`; `src/admin/AdminLayout.tsx` sends
a role away from pages it isn't listed for. **The real enforcement is `firestore.rules`**; when adding
a role or page, update both, plus the rules tests.

## Firebase / security notes

- `.env` (gitignored) holds real config; `.env.example` documents every var.
  `VITE_USE_FIREBASE_EMULATORS` is currently `false`, so **local dev reads and writes
  the live Firestore project**. Be careful with destructive actions while testing.
- No backend besides Firestore rules and the stateless Gemini proxies, so
  `firestore.rules` is the only data-access safeguard. Treat rules changes as
  security-sensitive and cover them in `src/test/rules/`. Key invariants:
  - Staff access needs a **verified** email: anyone can register a password login with someone
    else's address
  - Invoices, receipts, expenses, counters and customers are for admin and finance; old
    engagements are readable by both, never written, and their chat is closed to everyone
  - Quotes are for admin, finance and editor; the ceo reads them and the accounts, never writes
  - The public site's content (projects, companies, testimonials) is changed by admin and editor only
  - HR opens `staffRecords` one at a time; a list would include the admin's
  - Counters only go up by one, and a new document must use the number just taken
  - `agentJobs`, `agentPackets` and `agentLimits` are read by admin; a connected computer writes only its own
  - Voiding is one-way and needs a reason; invoices and receipts are never deleted
  - URL fields must be `https://`
  - Catch-all `match /{document=**}` denies everything not listed
- Rules/index changes are **not live** until deployed:
  `firebase deploy --only firestore --project jayarathnatech-solutions`
- The company bank account is one doc, `settings/bankDetails` (admin-write, readable by
  the roles that see quotes), read through `useBankDetails`. Quotes store only the
  `includeBankDetails` tick, never the account: the quote PDF prints whatever account
  Settings holds at export time, so changing it in Settings updates later PDFs.
- Auth providers and Firestore DB setup are done in the Firebase console/CLI, not code.

## API / env gotchas

- `GEMINI_API_KEY` has **no** `VITE_` prefix and must never be read from client code.
- Edge Function imports must be extensionless (`'./chatHandler'`, not
  `'./chatHandler.ts'`); Vercel's edge bundler fails to resolve them otherwise.
- When adding an `api/` endpoint, also add a matching dev middleware plugin in
  `vite.config.ts` that calls the same shared handler, or it 404s under `npm run dev`.
- `vite.config.ts` imports `api/*Handler.ts`, which import `src/lib/siteInfo.ts`. Don't
  put `import.meta.env` reads in any module reachable from those handlers (that's why
  `src/lib/signature.ts` is separate); it crashes `vite build` at config load.
- Node scripts load `.env` with `process.loadEnvFile()`; they run outside Vite, so they
  can't import TS modules (hence `posts.json` mirroring `posts.ts`).
- Chat system prompt in `api/chatHandler.ts` is hand-written site knowledge. Update it
  when services, contact info, or pages change.

## Testing

- Import test APIs explicitly from `@jest/globals` (`describe`, `it`, `expect`, `jest`);
  jest-dom matchers come from `@testing-library/jest-dom/jest-globals` in `setup.ts`
- `jest.mock()` factories are hoisted, so any outer variable they reference must be named
  `mock*` (e.g. `mockAddDoc`). Use `jest.requireActual()` to spread the real module
- Jest runs CommonJS, so `jest/` bridges Vite-only behaviour:
  - `babel-plugin-vite-meta.cjs` rewrites `import.meta.env` to `process.env`,
    `import.meta.glob` to `vite-glob.cjs` (eager `?raw` only), and any other
    `import.meta` to a plain object
  - `env.cjs` seeds dummy `VITE_*` values. Tests never read `.env` or hit the live project
  - `jsdom-environment.cjs` adds Node's `fetch`/`Request`/`Response`/etc. to jsdom
  - `file-stub.cjs` stands in for image/video/CSS imports
- ESM-only packages in `node_modules` are transformed by Babel; `transformIgnorePatterns`
  in `jest.config.js` lists the CommonJS ones to skip. If a new dependency fails with
  "Must use import to load ES Module", it's missing from that list or still has
  `import.meta` in it
- `src/test/setup.ts` fakes `matchMedia` and media playback. Fake Web Animations per test
  with `mockWebAnimations()`, never globally: Motion switches to it and its exit
  animations then never finish
- After editing anything in `jest/`, run `npx jest --clearCache`: Jest's transform cache
  doesn't track plugin source changes

## Code style

- ESLint flat config (`eslint.config.js`): `js` recommended, `typescript-eslint`
  recommended, `react-hooks`, `react-refresh`. Not type-aware
- No Prettier, and formatting varies by file (2 vs 4-space indent, semicolons in some
  public components, none elsewhere). Match the file you're editing
- TS targets ES2023 with `noUnusedLocals`, `noUnusedParameters`,
  `noFallthroughCasesInSwitch`, `verbatimModuleSyntax` (use `import type`)
- Comments explain *why* (constraints, past bugs, platform quirks); keep that style
- New code: arrow functions assigned to `const` (classes only where required: error
  boundaries, `Error` subclasses, Jest environment, `new`-constructed fakes);
  `I`-prefixed interfaces in `src/types/`, named props interfaces, no object-shape
  `type` aliases. See `.ai/rules/frontend-react.md` and `.ai/rules/typescript.md`
- Firestore reads go through mapper functions in `src/lib/firestore.ts` and hooks in
  `src/lib/`; reuse `useFirestoreCollection` rather than hand-rolling fetch state. New
  code keeps Firestore queries and `fetch` calls out of components
- Public pages set metadata with `Seo` (and `JsonLd` where relevant); use
  `buildPageTitle` from `siteInfo.ts` for titles
- Shared form classes live in `src/lib/ui.ts`

## Known gaps

Delete an entry in the same commit that fixes it; add one for anything knowingly left
incomplete.

- **Admin unreachable on localhost.** Admin routes render only on
  `admin.jayarathnatechsolutions.com` (`App.tsx` hostname check), so `/admin` 404s under
  `npm run dev`. Needs a hosts-file entry or a dev override.
- **Admin AI endpoint is public.** `/api/quoteAi` doesn't verify a Firebase ID token;
  anyone can spend the Gemini quota. No handler tests exist for any `api/*Handler.ts`.
- **Local dev uses the live database** (`VITE_USE_FIREBASE_EMULATORS=false`).
- **`PLAN.md` is behind**: no sections for blog, agreements, companies, the AI quote
  tool, HR/QA/Intern/UI-UX roles and `staffRecords`, or the admin subdomain; it still
  says the domain isn't chosen and names `gemini-2.5-flash` (code uses
  `gemini-3.1-flash-lite`).
- **Pre-rule code style**: components and helpers use `function` declarations; interfaces
  in `src/types/` lack the `I` prefix; most components declare props inline. ESLint doesn't yet enforce arrow functions
  (`no-restricted-syntax`) or import direction (`no-restricted-imports`).
- **TypeScript `strict` is off** in `tsconfig.app.json`, `tsconfig.node.json` and
  `api/tsconfig.json`.
- **Data access in components**: several admin pages and `ChatWidget.tsx` query Firestore or
  call `fetch` inline instead of through `src/lib` hooks/functions.
- **Swallowed errors**: `useFirestoreCollection` turns any read failure into an empty
  list, so Customers and the invoice form's pickers look empty when a read fails.
- **Test infrastructure**: `restoreMocks` not set in `jest.config.js` (`clearMocks` is); the
  render helper doesn't provide auth contexts yet; most pages have no tests.
- **Leftover data**: old `engagements`, their chat, the customers' email/password Auth
  accounts and `contactMessages` (from the removed Messages page, closed to everyone by the
  rules) are still in the Firebase project, unused.
- **Deferred features**: sending invoices by email.
