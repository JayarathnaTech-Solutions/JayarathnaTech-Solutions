# JayarathnaTech Solutions — Build Plan

This is the single source of truth for what we're building and how far along it is.
As a feature is completed, check its box (`- [ ]` → `- [x]`). Nothing here is code —
this file only tracks scope and progress.

## Locked-in decisions

- **Site**: JayarathnaTech's own agency site (not a resold/multi-tenant product).
- **Database**: Firestore only (no Realtime Database).
- **Auth**: Google sign-in only, admin-invited only (no self-signup). Roles: **Admin**
  (full access, incl. staff management) and **Editor** (projects/testimonials/quotes,
  no staff management). A third staff role, **Developer** (Section 18), was added
  later for engagement-scoped access to Engagements and chat — same Google-sign-in
  `staff` mechanism, no new auth provider.
- **Customer Portal auth**: customers are a *separate* account type from staff —
  Firebase Auth **email/password**, not Google, and a `customers` collection keyed
  by **uid** (not email, unlike `staff` — see Assumptions). Admin creates the
  account and a temp password from the admin panel; the customer verifies their
  email (Firebase's built-in flow) and is forced to set their own password on
  first login. See Section 18.
- **Firebase plan**: Spark (free tier) — **no Cloud Functions**. All logic lives in the
  client + Firestore security rules.
- **Styling**: Tailwind CSS, mobile-first.
- **App structure**: single React + TypeScript + Vite SPA with React Router; public
  routes are open, `/admin/*` is guarded.
- **Hosting**: Vercel for the app; Firebase provides Auth and Firestore only.
  Domain not yet chosen.
- **File storage**: no Firebase Storage — Google now requires the Blaze plan to
  enable Cloud Storage on any project created after Oct 2024, and we're staying on
  Spark. Project cover images use Cloudinary's free tier instead (unsigned
  client-side uploads, no backend needed).
- **Language**: English only for v1.
- **Content**: About/Services pages are hardcoded in code (not admin-editable) for v1.
- **Project schema**: extended beyond the original title/description/cover image to
  also support optional `category`, `client`, `technologies` (string list), `challenge`,
  `solution`, and `keyFeatures` (string list) — needed for the Projects listing filter
  tabs and the richer detail-page layout. All new fields are optional so existing docs
  keep working; the admin add/edit project form (section 10) still needs to be built to
  capture them.
- **Quotes**: internal admin tool only, exported as PDF (no public shareable quote link).
- **Contact form**: submits via Web3Forms (external form-to-email API, access key in
  `VITE_WEB3FORMS_ACCESS_KEY`) and is only emailed. The chat's contact details go the
  same way. Nothing is stored in Firestore since the admin inbox was removed (Section 13).
- **Testing**: automated tests are required for v1 (not just manual click-through).
- **Customer engagements**: a customer's paid project ("engagement") is a *separate*
  Firestore collection (`engagements`) from the public-portfolio `projects`
  collection — they serve different purposes (private billing/progress vs. public
  showcase) and shouldn't share a schema or security rules. See Section 18.
- **Payments (v1)**: bank transfer only, fully manual — customer uploads a receipt
  (Cloudinary), admin reviews and marks it verified. No payment gateway in v1.
  **PayPal is explicitly deferred** until a PayPal account exists; the `Invoice`
  schema has an optional fee-line-item field reserved for PayPal's processing fee
  so adding it later isn't a breaking schema change, but no PayPal SDK/checkout
  code exists yet. Building it will very likely require revisiting the
  no-Cloud-Functions decision above, since verifying a PayPal payment securely
  wants a server-side capture/webhook step that client + Firestore rules can't do
  safely alone.
- **Payment gating is enforced in Firestore rules, not just the UI**: a 50%
  advance invoice must be admin-verified before an engagement can move to
  `in_progress`, and the 50% final invoice must be admin-verified before it can
  be marked `delivered`. Customers can submit payment proof but can never write
  `status: 'verified'` themselves — see `firestore.rules` and Section 18's rules
  tests. This is the most security-sensitive rule set in the app.
- **AI chat assistant uses Gemini, proxied through a Vercel Edge Function**
  (`api/chat.ts` + shared `api/chatHandler.ts`) so `GEMINI_API_KEY` stays
  server-side only (no `VITE_` prefix — never bundled to the client). The
  assistant's knowledge is a hand-written system prompt (services, engagement
  models, FAQs, contact info), not a live data feed, so it needs manual updates
  if those facts change. Since `vite dev` doesn't run Vercel's `/api` functions,
  a matching Vite plugin middleware in `vite.config.ts` re-implements the same
  route for local development by calling the same shared handler.

## Assumptions

- First-ever Admin account is bootstrapped manually (seeded directly in the Firebase
  console or via a one-off script) — there's no in-app way to create the first admin.
  Concretely: the `staff` collection's doc id is the person's **email** (not uid —
  Section 14 invites people by email before they've ever signed in, so the uid isn't
  known yet; the security rule checks `request.auth.token.email == staffId` instead,
  and the invitee's display name is auto-backfilled into the doc on their first
  sign-in). Bootstrap is: manually create a doc at `staff/{email}` with fields
  `email`, `name`, `role: "admin"`, `invitedBy`, `createdAt` — no prior sign-in needed.
- PDF export uses a client-side library (`@react-pdf/renderer`), not server-rendered
  — lazy-loaded (dynamic `import()`) so it doesn't bloat the public site's bundle.
- Single Firebase project for v1 (no separate staging project). Day-to-day local dev
  connects directly to the live project (`VITE_USE_FIREBASE_EMULATORS=false`) — the
  Local Emulator Suite is only used for the rules test suite (see below), not for
  everyday dev.
- Test stack: Jest (babel-jest; migrated from Vitest) + React Testing Library for app code (`npm test`, no emulator
  needed — Firebase SDK calls are mocked), plus `@firebase/rules-unit-testing` for
  security-rule tests (`npm run test:rules`), which specifically requires the Local
  Emulator Suite and is kept in a separate Jest config/npm script so `npm test`
  doesn't depend on it. The Firestore emulator jar (~150MB) is a slow first-time
  download on some networks — `npm run test:rules` triggers it automatically via
  `firebase emulators:exec` if not already cached.
- Vercel free tier is sufficient for hosting.
- Contact/testimonial forms use standard fields (name, email, phone optional, message).
- Quotes are per-quote USD or LKR (selectable in the quote form, defaults to USD)
  rather than one fixed site-wide currency.
- Testimonial invite links don't expire by default; admin manages validity manually.
- `customers` collection doc id is the Auth **uid**, the opposite of `staff` (keyed
  by email). This is intentional, not an inconsistency: `staff` invites are
  created by email before the invitee has ever signed in, so the uid isn't known
  yet; a customer account, by contrast, is created and signed-up for in the same
  admin action (Section 18's secondary-Firebase-app flow), so the real uid is
  already in hand when the Firestore doc is written.
  - Admin can't use the normal client Auth SDK to create a customer account
    without it signing the admin out of their own session mid-click
    (`createUserWithEmailAndPassword` signs in as the newly created user). The
    workaround: a second, isolated Firebase App instance
    (`src/firebase/secondaryApp.ts`) used only for that one call, immediately
    signed out afterward — the admin's primary session never sees it. This is a
    client-side trick made necessary by staying on Spark tier; a real backend
    (Firebase Admin SDK) would do this more cleanly.
  - Accepted risk: if account creation fails partway (e.g. the Firestore
    `customers` doc write fails right after the Auth user was created), you get
    an orphaned Auth user with no matching Firestore doc. There's no Cloud
    Function to reconcile this — it needs manual cleanup via the Firebase
    console if it ever happens. Not worth engineering around for v1 traffic.
- Customer temp passwords are generated client-side and shown to the admin
  exactly once (a "copy now" panel) — never persisted to Firestore. The admin
  relays it to the customer out-of-band (email/chat), matching how the original
  staff-invite flow also doesn't email invitees automatically.
- An engagement's `sprints` is a nested, admin-defined structure: each sprint
  (e.g. "Sprint 1", "Sprint 2") has its own phase checklist (default template:
  Analysis → Design → Development → Testing → Deploy, editable), and each
  phase's status (not_started / in_progress / completed) is tracked
  independently — more than one phase can be in progress at once, admin has
  full manual control (no auto-advance). No fixed global stage list, no
  integration with an external PM tool (Jira/Linear/etc). The last phase of
  the last sprint is treated as the delivery phase by convention, not a
  separate flag — see `hasReachedDelivery()` in `src/lib/engagement.ts`.
  This shape went through two earlier iterations during development (a plain
  `string[]` + single `currentSprintIndex` pointer, then briefly a flat
  `{name,status}[]`); `engagementFromDoc` in `src/lib/firestore.ts` migrates
  any of the older shapes on read, so no manual data fix-up was needed for
  engagements created before the final shape landed.
- The engagement chat (`engagements/{id}/messages`) is one shared thread per
  engagement (customer + admin + assigned developers), not per-person DMs, and
  messages are immutable once posted (no edit/delete, by anyone, including
  admin) — same append-only philosophy as an audit log.
- No email notifications for new chat messages, stage changes, or payment
  verification in v1 — the only outbound email is Firebase Auth's built-in
  verification email. A customer has to check the portal to see updates.

## Open risks

- **Bootstrap gap**: no in-app path to create the first admin — must not be forgotten
  when setting up the Firebase project.
- **No abuse protection on public forms**: without Cloud Functions there's no
  server-side rate-limiting/spam filtering on the contact form or testimonial
  submissions — only Firestore rules + client-side validation (Firebase App Check is
  a possible future mitigation).
- **Firestore security rules are the single point of failure** for authorization since
  there's no backend server — a mistake there is a direct data-leak or
  privilege-escalation risk, so these need careful design and thorough testing.
- **Free-tier ceilings**: Spark plan quotas cap Firestore/Storage usage; upgrading to
  Blaze later would reopen the Cloud Functions option (email notifications, server PDF
  generation, etc.).
- Domain not yet chosen — custom domain/DNS setup deferred.
- **Payment gating has no server double-check**: since there's no backend, whether
  an invoice is "verified" or an engagement is "delivered" is decided entirely by
  Firestore security rules evaluated against client writes. A bug in
  `firestore.rules` here is a direct money-related privilege-escalation risk
  (e.g. a customer marking their own payment verified), not just a data leak —
  see Section 18's rules test suite, which specifically targets this.
- **PayPal will likely force revisiting Spark tier**: securely verifying a PayPal
  payment (webhook signature verification, server-side order capture) really
  wants a backend. When PayPal is eventually wired up, expect that decision to
  come back into question — flagged now so it isn't a surprise mid-implementation.
- **Cloudinary receipt/attachment uploads are unsigned and client-trusted**, same
  as the existing public project-image uploads — there's no way to verify
  server-side that an uploaded "payment receipt" is what it claims to be before
  a human (the admin) looks at it. Acceptable for a manual-review flow, would not
  be acceptable if verification were ever automated.
- **Orphaned Auth users on partial customer-creation failure** (see Assumptions)
  — no automated cleanup path on Spark tier.
- **No rate-limiting on the `/api/chat` endpoint**: same class of risk as the
  public contact/testimonial forms — without a backend beyond a single Edge
  Function, there's nothing stopping repeated automated requests from running
  up Gemini API usage/cost. Acceptable for current traffic; would need
  addressing (e.g. IP/session-based throttling) before high-traffic launch.

---

## 0. Project Setup
- [x] Install and configure Tailwind CSS
- [x] Install and configure React Router
- [x] Create Firebase project (Auth, Firestore enabled, Spark plan; no Storage — see
      locked-in decisions)
- [x] Install Firebase SDK and initialize config (env vars for Firebase config)
- [x] Set up Firebase Local Emulator Suite for local dev (Auth, Firestore)
- [x] Install test stack: Jest (originally Vitest), React Testing Library, `@firebase/rules-unit-testing`
- [ ] Connect Vercel project for deployment
- [x] Set up folder structure (public routes, admin routes, shared components, firebase lib, types)
- [x] Set up Cloudinary account (free tier) + unsigned upload preset for project cover images

## 1. Public — Home Page
- [x] Hero section (agency intro, mobile-first responsive) — multi-image
      crossfade carousel (`Hero.tsx`/`HeroBackdrop.tsx`) with a subtle
      drift-and-fade transition (not a full-width slide, which read as a
      jarring wipe) and a dark fallback background so no light-mode flash
      shows through at the transition edges
- [x] Featured projects section (pulled from Firestore `projects`)
- [x] Featured testimonials section (pulled from approved `testimonials`)
- [x] CTA to Contact/Services
- [x] Basic SEO meta/OG tags

## 2. Public — About Page
- [x] Static hardcoded content (agency story, mission, team)
- [x] SEO meta tags

## 3. Public — Services Page
- [x] Static hardcoded content listing services offered
- [x] SEO meta tags

## 4. Public — Projects Page
- [x] Projects listing grid (from Firestore `projects`), with category filter tabs and
      "Load More" pagination
- [x] Project detail view (title, description, cover image, plus optional category,
      client, technologies, challenge, solution, key features — see schema note below)
- [x] Empty state (no projects yet)
- [x] SEO meta tags

## 5. Public — Contact Page
- [x] Contact form (name, email, phone optional, message) with client-side validation
- [x] Submit → Web3Forms (see Locked-in decisions — not Firestore `contactMessages`)
- [x] Success/error UI states
- [x] SEO meta tags

## 6. Public — Testimonial Submission Flow
- [x] `/testimonial/:token` route, public, no login
- [x] Validate token against `testimonialInvites` collection
- [x] Submission form (client name, message, rating optional)
- [x] Write to `testimonials` with status "pending", mark invite as used
- [x] Invalid/expired/used token handling (error state)

## 7. Auth & Access Control
- [x] Firebase Auth Google sign-in for `/admin/login`
- [x] `staff` Firestore collection (doc id = **email**; fields: email, name, role, invitedBy, createdAt)
- [x] Auth guard: require signed-in + present in `staff` before allowing `/admin/*`
- [x] Role-based UI gating: Admin vs Editor (hide staff-management from Editors)
- [x] Document the manual bootstrap step for the first Admin (Firebase console seed)

## 8. Firestore Security Rules
- [x] `staff` — Admins write; staff can read their own doc
- [x] `projects` — public read, any staff write
- [x] `testimonials` — public read (approved only), public create via valid invite token, staff approve/update
- [x] `testimonialInvites` — staff-only list, public get-by-exact-id-only (no `list`) for token validation
- [x] `quotes` — staff-only read/write
- [x] `contactMessages` — public create only, staff-only read/update
- [x] Write rules tests using `@firebase/rules-unit-testing` against the emulator
      (27 tests, `npm run test:rules` — auto-starts/stops the Firestore emulator
      via `firebase emulators:exec`, separate from `npm test` since it needs the
      emulator jar; see `src/test/rules/firestore.rules.test.ts`)

## 9. Admin — Dashboard
- [x] Admin layout/shell (nav, protected route wrapper)
- [x] Dashboard landing page (pending testimonials, open quotes, unread messages counts)

## 10. Admin — Project Management
- [x] Project list view with edit/delete
- [x] Add/edit project form — title, description, cover image upload to Cloudinary,
      plus category, client, technologies (tag list), challenge, solution, and key
      features (see extended Project schema in Locked-in decisions)
- [x] Delete confirmation flow
- [x] Image upload progress/error handling

## 11. Admin — Testimonials
- [x] Generate invite link UI (creates `testimonialInvites` doc, produces shareable URL)
- [x] Pending testimonials queue (approve/reject)
- [x] Approved testimonials list (unpublish option)

## 12. Admin — Quote Builder
- [x] Quote list view with status filter (Draft/Sent/Accepted/Rejected)
- [x] Create/edit form: client info, dynamic line items, auto-calculated total
- [x] Status transitions
- [x] Client-side PDF export with branded template
- [x] Unit tests for total calculation logic
- [x] Per-quote payment plan (`paymentPlan`): 3 payments (30% at project start, 30% on
      design approval, 40% on completion; the default on a new quote), 2 payments
      (50/50) or full payment. Quotes saved with the older `splitPayment` switch, or
      with neither field, keep the terms they were printed with (`readPaymentPlan`).
      Labels and amounts come from `calcPaymentInstallments` in `src/lib/quote.ts`
- [x] "Include bank transfer details in PDF" tick (on by default; older quotes
      print it too). Prints a Payment Details block with the account from
      `settings/bankDetails`, read live when the form opens and never copied onto
      the quote, so a changed account shows on the next export. Disabled with a
      hint while loading or when no account is set up. Rows from `listBankDetails`
      in `src/lib/bankDetails.ts`, shared by the form preview and the PDF
- [x] Removed AI BRD/SRS generation (form section, `api/requirementsDocAi`,
      `requirementsDocPdf`, mermaid). Old quote docs may still hold the unused
      `brdContent`/`srsContent`/diagram fields; the mapper ignores them

## 13. Admin — Contact Messages Inbox
Removed: enquiries are emailed instead (Section 22).
- [x] List of submitted messages, newest first
- [x] Mark as read/unread
- [x] Basic filtering/search (optional)

## 14. Admin — Staff Management (Admin-only)
- [x] Staff list view
- [x] Invite staff form (add email + role to `staff` collection)
- [x] Edit role / remove staff member
- [x] Access restricted to Admin role only (UI + rules)

## 15. Testing
- [x] Auth/admin route guard tests (`RequireAuth` states + `AdminStaff` role gate)
- [x] Firestore security rules tests (emulator-based) — see Section 8
- [x] Quote total calculation unit tests
- [x] Public form validation tests (contact + testimonial submission)

## 16. SEO & Polish
- [x] Per-page meta titles/descriptions, Open Graph tags (via shared `Seo` component)
- [x] sitemap.xml generation
- [x] Favicon — branded JayarathnaTech "J" mark matching `Logo.tsx`
- [x] Mobile responsiveness pass across all public pages
- [x] 404 page (matches `design/404-page.png`, now rendered inside `PublicLayout` so it
      gets the same Navbar/Footer as every other page)
- [x] Site-wide footer — logo/tagline, quick links, services, contact info, GitHub link
- [x] Unified typography system — Inter font loaded site-wide, consistent H1/H2/H3 and
      body-text scale across every page
- [x] Custom scrollbar styling matching the dark theme
- [x] Google Search Console verification (`public/google039ffe3ad4a4c897.html`
      file-verification method, deployed at the site root)
- [x] Google Analytics 4 (`src/lib/analytics.ts` + `src/components/Analytics.tsx`)
      — loads `gtag.js` and reports a `page_view` on every client-side route
      change (GA's default pageview-on-load doesn't fire for SPA navigation);
      gated to production builds only via `import.meta.env.PROD` so local dev
      never pollutes analytics data

## 17. Deployment
- [x] Firebase Auth providers enabled (Google sign-in), Firestore rules deployed
      (no Storage — not used, see Locked-in decisions)
- [x] `vercel.json` SPA rewrite (`/(.*) → /index.html`) so client-side routes
      (e.g. `/admin/login`, `/projects/:id`) don't 404 on direct load/refresh
- [x] Environment variables set in Vercel — all vars from `.env.example`:
      `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`,
      `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`,
      `VITE_USE_FIREBASE_EMULATORS` (set to `false`), `VITE_CLOUDINARY_CLOUD_NAME`,
      `VITE_CLOUDINARY_UPLOAD_PRESET`, `VITE_CLOUDINARY_RECEIPTS_UPLOAD_PRESET`,
      `VITE_WEB3FORMS_ACCESS_KEY`, `VITE_GA_MEASUREMENT_ID`, plus `GEMINI_API_KEY`
      (no `VITE_` prefix — server-side only, see the AI chat assistant section) —
      same values as the local `.env` (not committed to git)
- [x] Vercel deployment connected to repo, production build verified — live at
      `jayarathnatechsolutions.com`; Vite framework preset auto-detects
      `npm run build` / `dist` output
- [ ] Post-deploy smoke test of all public pages + admin login

## 18. Customer Portal
_Removed in section 22, together with engagements._
- [x] Extend `StaffRole` with a **Developer** role (engagement-scoped access,
      reuses the existing Google-sign-in `staff` mechanism — no new auth provider)
- [x] `customers` collection (doc id = uid) + `src/firebase/secondaryApp.ts` +
      `src/lib/customerProvisioning.ts` — admin creates a customer's Auth user
      and Firestore doc without disturbing their own session (see Assumptions)
- [x] `engagements` collection — a customer's paid project, separate from the
      public `projects` portfolio: title/description, total value + currency,
      status (`pending_advance` → `in_progress` → `delivered`), assigned
      developer emails, admin-defined sprint list + current-sprint pointer
- [x] `invoices` collection — advance (50%) + final (50%), auto-generated
      together via `writeBatch` when admin sets the contract value (reuses
      `calcDeposit`/`calcBalance` from `src/lib/quote.ts`), bank-transfer proof
      upload + admin verification, optional fee-line-item field reserved for a
      future PayPal fee
- [x] Firestore rules: `customers`, `engagements`, `invoices`,
      `engagements/{id}/messages` — payment-gated status transitions, customers
      structurally unable to self-verify a payment, admin-only writes on
      engagements, immutable chat log. Extensive rules tests in
      `src/test/rules/{customers,engagements,invoices,chat}.rules.test.ts`
      (71 total rules tests across all five files as of this feature)
- [x] Admin UI — Customers (create/list), Engagements (list + detail: contract
      value, sprint planning/progression, developer assignment, delivery gate),
      Invoices (verify, export PDF)
- [x] Customer portal (`/portal/*`, separate `src/portal/` route tree,
      email/password login, email-verification + forced-first-login-password
      gates, dashboard listing the customer's engagements, read-only engagement
      detail with bank-transfer receipt upload)
- [x] Engagement group chat — one thread per engagement (customer + admin +
      assigned developers), real-time via Firestore listeners, text +
      Cloudinary attachments, shared `ChatThread` component used by both the
      admin and portal engagement-detail pages
- [x] Invoice PDF export (`src/lib/invoicePdf.tsx`, cloned from the existing
      quote-PDF pattern) and admin dashboard widgets (engagements awaiting
      advance, payments needing review)
- [x] Admin-editable bank transfer details (`settings/bankDetails`, a single
      global doc — any signed-in staff or customer can read it, only admin can
      write it — see `src/admin/pages/Settings.tsx`), replacing what was
      initially hardcoded placeholder text in the customer-facing bank details
      panel
- [x] The final (50%) invoice stays hidden from the customer until the
      engagement reaches its last sprint (or is delivered) — showing both
      invoices immediately was confusing since the final payment isn't due yet
- [x] Edit (title + description) and delete actions on the admin
      Engagements list, admin-only. Deleting leaves the engagement's invoices
      and chat behind (rules forbid deleting them); see Known gaps in
      `CLAUDE.md`
- [ ] PayPal checkout/gateway integration — deferred, see Locked-in decisions;
      requires a PayPal business account (not yet created) and will likely
      require revisiting the Spark-tier/no-Cloud-Functions decision
- [ ] Email notifications (new chat message, stage change, payment verified) —
      deferred; no outbound email service beyond Firebase Auth's built-in
      verification email exists yet

## 19. Public — AI Chat Assistant
- [x] `api/chat.ts` — Vercel Edge Function proxying Gemini (`gemini-2.5-flash`),
      keeping `GEMINI_API_KEY` server-side only; validates input and caps
      message length/history
- [x] `api/chatHandler.ts` — shared request-handling logic (system prompt +
      Gemini call), imported by both `api/chat.ts` (production) and the local
      dev middleware below, so the two never drift apart
- [x] System prompt grounds every answer in real site content (services,
      engagement models, FAQs, differentiators, contact info from
      `src/lib/siteInfo.ts`) and instructs the model to stay on-topic and
      never invent prices/timelines
- [x] Local dev parity — a Vite plugin (`vite.config.ts`) serves the same
      `/api/chat` route under plain `npm run dev`, since Vercel only runs the
      `api/` folder as serverless functions in production or under
      `vercel dev`
- [x] `src/components/ChatWidget.tsx` — floating widget on all public pages
      (mounted in `PublicLayout`, excluded from `/admin` and `/portal`)
  - [x] Markdown-link rendering: replies referencing site pages (Contact,
        Services, About, Projects) render as real clickable links, same-origin
        ones navigating client-side via `react-router`
  - [x] Auto-opens with the greeting once per browser session, a few seconds
        after landing (skipped if the visitor already opened/closed it
        manually), plus an in-browser-synthesized notification chime — queued
        and played on the visitor's first page interaction if the browser's
        autoplay policy blocked it at the moment of auto-open

## 20. Public — Night Redesign
- [x] Cinematic home hero (doors, layered skyline, rain loop, one-line pitch with
      a portfolio button) with a still version for reduced motion and data saver
- [x] Shared navbar with all links visible at every size, solid after scrolling
- [x] Night/light palette across Home, About, Services, Projects, Blog, Contact,
      testimonial submission and 404
- [x] CC0 page photos stored locally with recorded sources
- [x] Compressed hero media hosted with the site (`src/assets/hero/`)
- [x] Regenerate `public/og-image.jpg` in the new look

## 21. Admin — Dark Amber Redesign
- [x] Dark theme on every admin page, sign-in included; public site and portal unchanged
- [x] Grouped sidebar with profile card, breadcrumb, page search (Ctrl/⌘ K)
- [x] Metric cards with five-month sparklines, per currency (LKR/USD never summed)
- [x] Sales trend (quoted vs received) and revenue breakdown with a next-action line
- [x] Recent transactions built from invoices: search, selection totals, engagement link
- [x] Editor version with quote figures only (invoices and engagements are admin-only)

## 22. Admin — Accounts
Replaces engagements and the customer portal (section 18).
- [x] Accounts group in the sidebar: Quotes, Invoices, Receipts, Reports; company logo on top
- [x] Numbered invoices, filled in from a quote or a customer, with due dates and an overdue state
- [x] Full and part payments, each with its own numbered receipt
- [x] Void invoices and receipts with a reason; nothing is edited or deleted
- [x] Invoice and receipt PDFs with a status seal; sales report on screen and as a PDF
- [x] Dashboard figures from invoices and receipts, without invoices of deleted engagements
- [x] Customers are contact records; engagements, chat and customer login removed
- [x] Deploy the new Firestore rules together with the site
- [x] Old split payments shown as one invoice for the full amount; their payments listed as receipts
- [x] Invoices opens on unpaid ones, paid ones are under Receipts
- [x] Convert a quote to an invoice
- [x] Remove the Messages page; chat contact details are emailed like the contact form
- [x] After the site is live, deploy the rules that close `contactMessages`
- [x] Admin accent changed from amber to the logo's blue
- [x] Agreements saved in Firestore: list, edit, download again, delete; the same payment plans as a quote
- [x] Deploy the rules that open `agreements` before the site that uses them

## 23. Admin — Expenses
- [x] Expenses page: add, edit, delete; dates, currency and project filters; received, spent and left
- [x] New quotes start in LKR
- [x] Warn before invoicing a quote whose customer already has an invoice for the same amount
- [x] Deploy the rules that open `expenses` before the site that uses them

## 24. Admin — Finance Role and Password Sign-in
- [x] Finance role for the accounts pages and customers; only an admin can give it
- [x] Password sign-in beside Google, for staff without a Google account
- [x] Staff access needs a verified email
- [x] Deploy the rules before the site that uses them
- [x] Quotes closed in the rules to roles without the page

## 25. Admin — Work Page and CEO Role
- [x] Work page: tasks, bugs, designs and releases, with testing and the owner's approval
- [x] CEO role: assigns work, reads the accounts, changes nothing in them
- [x] Switch between people signed in on one browser without typing a password again
- [x] Projects, companies and testimonials closed in the rules to roles without the page
- [x] Deploy the rules before the site that uses them

## 26. Admin — AI Team on the Dashboard
- [x] Ring and cards: who is working, tokens today and over 7 days, last job; owner only
- [x] Opening an agent: tokens and time per job, jobs done, sent back by QA, job list
- [x] Usage script run by Claude Code hooks on the owner's computer; counts and names only
- [x] Figures move every 20 s while agents work, and Ashen shows as working
- [x] Deploy the rules before the site that uses them

## 27. Admin — AI Team Skills
- [x] 116 skills chosen from GitHub, at least 13 per agent, text only, scanned before use
- [x] Skills tab in the agent's panel: switch one, or all, on or off; owner only
- [x] Agents load the skills that are on before each job
- [x] Deploy the rules before the site that uses them

## 28. Admin — Code Reviewer, Live Limits and AI Jobs
- [x] Ninth agent, the code reviewer, on the Dashboard ring; 150 review skills
- [x] 100 Laravel and PHP skills and our own notes on the 22 design patterns for the backend developer
- [x] Plan limits saved whenever they move, and back to 0% when a window resets
- [x] The agents' jobs on the Work page: open while they run, done when they end; owner only
- [x] Reviews with comments and approval posted on pull requests by a workflow
- [x] Deploy the rules (600 skill ids) before the site that uses them
- [x] First real pull request reviewed on GitHub

## 29. Admin — What Each AI Agent Received and Sent
- [x] Script records each thing an agent received and sent: kind, safe name, size, time; never its text
- [x] Figures and data every 5 s while agents work, with a sign when the script stops
- [x] Click an agent, line, moving dot, job or the middle of the ring to see the data behind it
- [x] List the skills each job used, by name, also when several are read in one command
- [x] Deploy the rules, switch the saving on and add the data of older jobs
- [x] Show how many copies of each agent are working: on its card, its circle and under the ring

## 30. Admin — Claude on Any Account or Computer
- [x] Settings: connect a computer with one command, see when it was last used, remove it
- [x] Installer that puts the agents, skills, hooks and `/team` on that computer; update, check and remove commands
- [x] Each computer has its own sign-in and may write only its own jobs, data and limits
- [x] Plan limits kept and shown for each Claude account
- [x] Switch on anonymous sign-in in the Firebase console and deploy the rules before the site
- [x] Publish the team's files
- [ ] Connect a first real computer
- [x] Show agents as idle at once when Claude Code itself stops
