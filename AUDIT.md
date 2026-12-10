# Flipside Production-Readiness Audit

**Review date:** 2026-12-10
**Scope:** Current repository checkout; Next.js web application, API routes, and local Supabase migrations.
**Status:** **Not ready for real-money marketplace operations or native app-store submission.** A limited web beta is possible only after the release blockers below are closed and the required database migration is applied and verified.

## Executive summary — top blockers

1. **High — Public request rows expose requester UUIDs.** The anonymous role can read all columns of open/completed `requests`, including `owner_id`, because the table has a public SELECT policy and table-wide SELECT grant (`supabase/migrations/20261210130000_flipside_marketplace.sql`; `lib/db/marketplace-store.ts`). Publish only a safe column set or a security-invoker view, and test the REST API as both anonymous and authenticated users.
2. **High — The production database schema is unverified and the structured-marketplace migration is local only.** Current routes depend on added columns and `get_request_offer_counts`; deploy code and database schema together only after staging migration, RLS, and rollback tests. Do not treat a successful local build as evidence that production is migrated.
3. **High — No real privacy/account lifecycle process exists.** The legal pages disclose gaps rather than serving as approved policies; there is no self-service account deletion, data-rights workflow, retention schedule, or verified support contact. Resolve these before collecting real user data or submitting a native app.
4. **High — Rate limiting and idempotency are process-local.** They reset on restart and do not coordinate across Vercel/serverless instances; IP keys trust `x-forwarded-for`. Use a shared, atomic store and trusted platform IP metadata, then test bypass and concurrency cases.
5. **High — Escrow, payments, dispute handling, and handoff verification are not implemented.** Offer acceptance changes marketplace records only; it does not fund or protect a transaction. Keep this explicit in product copy and do not claim money is held, released, or insured.
6. **High — No native iOS/Android clients or store artifacts exist in this repository.** App Store and Play submission checks (native build, privacy manifests/data safety, permissions, target SDK, account deletion, store assets) cannot pass from this web-only project.
7. **High — The deployed Vercel page does not match this checkout.** The public URL currently renders the older marketing landing page, not the new dashboard and capability disclosures. Do not treat local fixes or truthful copy as live until a reviewed deployment is verified.

## Findings by area

### 1. Security & vulnerabilities

| Severity | Location | Why it matters | Concrete next step |
|---|---|---|---|
| **High** | `supabase/migrations/20261210130000_flipside_marketplace.sql` (public request SELECT policy and grant); `lib/db/marketplace-store.ts` (`select('*')`) | Anonymous reads can retrieve `owner_id` UUIDs for every public request. RLS filters rows, not columns; public listing data therefore includes a stable user identifier. | Revoke broad anonymous table SELECT. Expose only approved public columns via a safe view or column grants; keep owner lookups behind participant-authorized server logic. Verify direct PostgREST queries, not just the UI. |
| **High** | `lib/rate-limit.ts`, `lib/idempotency.ts`; API route handlers | In-memory counters and idempotency records are per process, so multiple instances or restarts bypass them. Several routes derive caller IP from client-controlled `x-forwarded-for`, which can enable rate-limit evasion if the deployment does not overwrite it. | Use shared atomic Redis/Upstash or equivalent limits and durable idempotency records. Trust only verified Vercel/platform headers; fail closed or use authenticated-user keys when IP is unavailable. Test concurrent duplicate submissions. |
| **High** | `supabase/migrations/20261210160000_structured_intents_and_negotiation.sql`; `lib/db/marketplace-store.ts`; offer/message routes | A browser can call Supabase directly with the public key. API-only validation can be bypassed; the hard budget ceiling must also be enforced in the database. This branch now adds database triggers for offer/counter-offer ceiling, status, participant, and metadata checks plus an API offer check, but the migration is **not deployed or remotely verified**. | Apply only through a reviewed staging migration; exercise direct authenticated PostgREST inserts above the ceiling, self-offers, closed requests, malformed metadata, and valid boundary values. |
| **Medium** | `proxy.ts` | CSP includes `'unsafe-inline'` and `'unsafe-eval'`, reducing XSS protection. The app also needs a deployment check that the policy works with the actual Next.js/Vercel response and does not silently weaken on errors. | Remove unsafe directives using nonces/hashes where feasible; verify the deployed response headers and test representative routes. Keep HSTS only on HTTPS production domains. |
| **Medium** | `supabase/migrations/20261210130000_flipside_marketplace.sql` | User profiles and marketplace content are controlled by RLS, but there is no demonstrated automated RLS regression suite; authorization correctness depends on complex table policies and security-definer RPCs. | Add SQL tests for anonymous, requester, fulfiller, unrelated authenticated user, and service-role access—including RPC execution grants and cross-request IDs. |
| **Low** | `lib/logger.ts` | Structured logging redacts several secret-like keys but not all personal data (for example email/address fields) by default. Production stack traces are suppressed, which is good, but new log context can still introduce PII. | Define an explicit allow-list for log context; add tests for nested PII redaction and review provider retention/access settings. |
| **Informational** | `next.config.mjs`, `.env.example` | `.env.example` contains placeholders and the deployed client key is a publishable Supabase key, not a secret. No native certificate-pinning implementation exists; pinning is not applicable to this browser client. | Keep service-role keys server-only, scan the complete repository and deployment settings for accidental secrets, and document key rotation. Do not add pinning claims to web documentation. |

### 2. Privacy & compliance

| Severity | Location | Why it matters | Concrete next step |
|---|---|---|---|
| **High** | `app/privacy/page.tsx`, `app/terms/page.tsx` | These pages are transparent disclosures, not finalized legal documents. A production marketplace needs a real operator identity/contact, purposes and recipients, retention, rights and deletion instructions, security/payment terms, dispute process, and jurisdiction-specific legal review. | Obtain operator-approved policies and legal review; publish a monitored contact and link both pages from account and transaction flows. |
| **High** | Account/auth flows and missing API/page route | There is no self-service account deletion or verified data export/deletion workflow. Account creation without a working deletion path is a launch and store blocker; deleting an auth identity must also address dependent records and legal retention exceptions. | Implement authenticated deletion with re-authentication, clear consequences, cascade/anonymization policy, confirmation, and auditable completion; test the end-to-end flow. |
| **Medium** | `@vercel/analytics` in `app/layout.tsx`; `lib/telemetry.ts` | Analytics/crash telemetry is enabled without an in-product consent or preference flow. Applicability depends on data collected, configuration, user geography, and the final privacy notice; the current disclosure requires operator verification. | Inventory exact events, identifiers, cookies, recipients, and retention. Add jurisdiction-appropriate consent/opt-out where required and honor the choice in code. |
| **Medium** | Signup and product policy | No age gate or child-safety policy is visible. Audience age is unconfirmed; COPPA/child-directed obligations cannot be assumed away. | Decide and publish minimum age and audience policy; add age controls and moderation/escalation procedures if minors may use the service. |
| **Medium** | Marketplace data and `profiles`/`requests` tables | Location is currently a user-entered label rather than a demonstrated geospatial feature. Public listing content and profile identifiers still need a clear visibility/retention policy. | Minimize public data, define deletion/anonymization rules, and disclose any future precise-location processing before collecting coordinates. |

### 3. Reliability & error handling

| Severity | Location | Why it matters | Concrete next step |
|---|---|---|---|
| **High** | `supabase/migrations/20261210160000_structured_intents_and_negotiation.sql`; request/feed store | Routes depend on the structured migration and RPC. The local migration has not been confirmed on production, so the deployed site may return 500s if code is ahead of schema. | Check migration history and schema on staging; apply migration before application rollout; add a deployment health check that verifies required RPC/columns without exposing internals. |
| **Medium** | `components/error-boundary.tsx`; `app/` (no `error.tsx`, `global-error.tsx`, or `loading.tsx` found) | The dashboard has a client error boundary, but App Router server-rendering/route-level errors and loading states have no dedicated recovery UI. The fallback uses a full reload and console reporting only. | Add route-level error/loading states with a retry path; test both server and client failures, back navigation, and screen-reader announcements. |
| **Medium** | `lib/hooks/use-marketplace.ts`, `lib/fetch-with-retry.ts` | The feed retries transient errors, but there is no offline queue or persisted draft recovery. Users can lose form context during network changes. | Preserve composer drafts locally with clear privacy boundaries; show offline/retry state and avoid replaying non-idempotent actions without a durable idempotency key. |
| **Medium** | `components/deal-panel.tsx` | Conversation updates poll every six seconds; no websocket or push delivery is implemented. Background tabs and mobile sleep can delay updates and polling increases load. | Use a real-time channel or adaptive backoff; show last-updated/reconnect states and verify duplicate/out-of-order messages. |
| **Medium** | Public routing | No public shareable request-detail page or verified deep/universal-link flow is present; request IDs are used through APIs. | Add a server-rendered share route with safe public fields, canonical metadata, expired/cancelled states, and a tested sign-in return path. |
| **Medium** | `app/api/v1/support/route.ts` | Support submissions are rejected with `503`; no dispute/fraud/support intake reaches an operator. | Configure a monitored ticket/contact destination, abuse controls, retention, and a genuine success/failure response before launch. |
| **High** | `https://flipside-shopping.vercel.app/` vs current `app/page.tsx` and `components/flipside-dashboard.tsx` | The fetched public production page still shows the earlier “Find what you need. Closer to home.” marketing layout, not the current dashboard/disclosures. The current branch is therefore not the deployed experience; deployed headers and interactions were not validated. | Deploy only after release gates, then verify production build identity, page content, auth/API behavior, disclosures, and response headers. |
| **Low** | `app/api/v1/health/route.ts` | Health endpoint intentionally avoids leaking process details, but production readiness of Supabase dependencies and migrations is not exposed to operators. | Keep public liveness minimal; add authenticated/monitor-only readiness checks and alerting outside the public response. |

### 4. Performance & resource use

| Severity | Location | Why it matters | Concrete next step |
|---|---|---|---|
| **Medium** | `lib/hooks/use-marketplace.ts`; `app/api/v1/requests/route.ts` | API defaults to 12 items and supports paging, but the dashboard hook fetches only the first page. Older requests become undiscoverable as inventory grows. | Add cursor/page loading and preserve filters; test large feeds and query plans. |
| **Medium** | `components/deal-panel.tsx` | Polling every six seconds per open conversation can multiply API/database load with many active tabs. | Pause or slow polling when hidden, add backoff, and measure request volume under concurrent sessions. |
| **Low** | `components/flipside-dashboard.tsx`, `components/deal-panel.tsx` | Framer Motion is used across the interactive surface; no measured bundle or Core Web Vitals result was available in this review. | Measure production JS/LCP/INP on a representative low-end mobile profile; lazy-load non-critical panels if material. |
| **Unverified** | Deployed site | No current Lighthouse/Web Vitals, real-device memory, startup, or network-waterfall measurements were collected. | Run Lighthouse and field monitoring against production and a throttled mobile profile; fix measured regressions rather than guessing. |

### 5. Store-specific requirements

**Current state: not submittable as an iOS or Android app.** The repository contains a Next.js web app, not native iOS/Android projects or store packaging. Therefore native version/build numbers, target API, privacy manifests, permission declarations, store screenshots, content-rating answers, and review-device flows are absent or unverified.

| Severity | Location | Why it matters | Concrete next step |
|---|---|---|---|
| **High** | Repository structure; `app/api/v1/version/route.ts` | No native app targets, signed builds, or store metadata exist. The version endpoint correctly identifies web availability; it is not an app-store update mechanism. | Decide whether to build native clients or submit an eligible web wrapper; then complete current Apple/Google checklists for the chosen implementation. |
| **High** | `app/privacy/page.tsx`; missing deletion flow | Apple privacy disclosures and Google Play Data safety declarations must match actual SDK/data behavior, and account deletion must work where accounts can be created. Current documents disclose gaps and cannot substantiate completed declarations. | Finalize data inventory and legal policies, implement deletion, and prepare evidence-backed privacy/data-safety declarations before store submission. |
| **Medium** | Auth providers | Sign-in currently uses email/password; there is no social login. Apple Sign in is not currently triggered by another social login, but if social authentication is added, re-evaluate Apple’s equivalent-login requirement. | Keep the provider matrix accurate and test account creation, reset, deletion, and reviewer access. |
| **Medium** | Payments/product features | There is no payment/escrow rail, subscription, or in-app purchase implementation. Store payment rules are not presently exercised; do not describe an off-app payment or escrow capability as live. | If digital paid features or marketplace payments are added, classify them against current Apple/Google rules and implement the required purchase/consumer disclosures. |
| **Medium** | PWA/store assets | No verified manifest, native icon set, screenshots, support URL, or localized listing assets were found. | Prepare web/PWA assets only if distributing as a PWA; prepare store-specific assets and accessible reviewer credentials for a native submission. |

### 6. Final polish & missing production details

| Severity | Location | Why it matters | Concrete next step |
|---|---|---|---|
| **High** | Product/UI and database state transitions | Accepting an offer marks it accepted and closes competing offers, but no escrow contract, payment ledger, OTP handoff, dispute state, KYC, or transaction evidence is created. | Keep UI text explicit that acceptance is not payment protection; implement ledger/PSP, idempotent funding/release, reconciliation, disputes, and secure handoff before representing these features as available. |
| **Medium** | `components/flipside-dashboard.tsx`, `components/deal-panel.tsx`, `app/globals.css` | Dark responsive UI includes reduced-motion and focus styling, but no measured WCAG contrast audit, screen-reader traversal, zoom/reflow, or real-device touch-target audit was available. | Run axe plus manual keyboard/VoiceOver/TalkBack checks at 200% zoom and narrow widths; measure contrast from computed rendered colors. |
| **Medium** | Locale and currency handling | Examples and creation currently use KES/English; there is no complete locale/currency strategy. | Decide launch region first; use locale-aware money/date formatting and validate currency consistently across database, UI, and offers before enabling more regions. |
| **Medium** | Operations | No verified backup restore, retention schedule, production/staging separation evidence, alert policy, or incident runbook was available. | Verify Supabase PITR/backup settings and restore procedure; separate environments and keys; establish monitoring, on-call ownership, and an incident plan. |
| **Low** | `app/api/v1/version/route.ts` | The endpoint intentionally avoids fictional native download details; web release/build traceability remains an operator concern. | Surface deployment commit/build metadata only to authorized operations tooling; document web release rollback. |

### 7. Testing gaps

The current `npm test` suite is a small API/schema utility script, not an end-to-end security or marketplace test suite. Important missing cases:

- RLS matrix tests for anonymous users, request owners, offer creators, conversation participants, unrelated signed-in users, and deleted users.
- Direct REST attempts to read `owner_id`, insert an over-ceiling offer/counter-offer, self-offer, message a closed conversation, and submit oversized/unknown metadata.
- Migration apply/rollback and migration-vs-code compatibility tests against a disposable Supabase project.
- Concurrent offer acceptance, duplicate create/offer idempotency across multiple instances, and request status race tests.
- Auth flows: signup confirmation, sign-in failure, password reset, expired session, logout, deleted account, and return-to-request deep link.
- UI E2E for empty/error/loading states, mobile drawer navigation, keyboard-only dialogs, draft preservation, and high-zoom/screen-reader labels.
- Deployment smoke tests for real headers/CSP, environment separation, support endpoint behavior, and required database RPC availability.
- Performance/load tests for first-page feed queries, paging, and many active conversation clients.

## Prioritized action list

1. **Before real users:** close public `owner_id` exposure; add shared rate limiting/idempotency; finalize privacy/support/account deletion; deploy and test the structured migration in staging.
2. **Before transactions:** implement payment ledger/PSP integration, escrow state machine, disputes/refunds, fraud controls, audit trails, and verified handoff—or explicitly keep the product non-transactional.
3. **Before native stores:** choose native vs web distribution; create build pipeline and assets; complete data disclosures, deletion flow, permissions, privacy manifests/data safety, and reviewer tests.
4. **Before broad web launch:** add error boundaries, pagination, safe shareable request pages, real-time/reconnect behavior, CSP hardening, monitoring, and restore/runbook validation.
5. **Before claiming readiness:** add RLS/API/E2E tests and run device/accessibility/performance checks against the deployed environment.

## Recommended commands and tools

```powershell
npm test
.\node_modules\.bin\tsc.cmd --noEmit
npm run build
pnpm audit
pnpm audit --prod
```

Also run Supabase migration/RLS checks against a disposable staging project; Playwright E2E and axe accessibility checks; Lighthouse on desktop and throttled mobile; and a trusted-proxy/rate-limit concurrency test. Do not run migrations against production until reviewed and explicitly authorized.

## Evidence and limits

- Current checkout contains server-authenticated Supabase routes, Zod request/message validation, RLS migrations, structured logging, rate-limit/idempotency helpers, and a production build path.
- The production URL was fetched and its current rendered text is the older marketing landing page; no deployed interactive state or headers were verified.
- The structured migration is present locally but was not applied to production in this review.
- No PostgreSQL migration/RLS integration run was performed; trigger behavior still needs execution against a disposable Supabase/PostgreSQL project.
- `pnpm audit` and `pnpm audit --prod` report zero known advisories for the current lockfile after moving the CSS/tooling package out of runtime dependencies and pinning patched transitive versions.
- The production Next.js build and TypeScript check passed; the API/schema suite passed 23/23 cases.
- No local runtime credentials were used; production Supabase schema/policies, Vercel configuration, live response headers, telemetry settings, and store accounts were not independently verified.
- Browser visual inspection was unavailable because the Browser extension is not installed/enabled; local HTTP smoke checks returned 200 for `/` and `/privacy`.
- No native iOS or Android project was found. Store-specific conclusions above distinguish missing native deliverables from web-app findings.
- Local UI/API checks are not a substitute for staging/production security, legal, performance, or device testing.
