# Flipside Security & Store-Readiness Findings

This report is maintained with [`AUDIT.md`](./AUDIT.md), which contains the complete production-readiness review across security, privacy, reliability, performance, store requirements, polish, and test gaps.

## Highest-priority security and privacy findings

1. **High — Public owner identifiers:** The public request SELECT policy and broad grant expose `requests.owner_id` through direct Supabase REST reads. Replace public table access with an allow-listed view/column policy and test anon/authenticated access.
2. **High — Local-only migration:** The structured-intent migration required by the current application is present in the repository but has not been verified on production. Stage and test schema/RLS/function deployment before rolling out dependent code.
3. **High — Distributed abuse controls missing:** Rate limiting and idempotency are in-memory and trust `x-forwarded-for` in multiple routes. Move to shared atomic storage and trusted platform IP data.
4. **High — Privacy lifecycle incomplete:** The privacy/terms pages are candid drafts, but there is no self-service account deletion, verified support contact, or completed data-rights/retention process.
5. **High — No financial protection:** Offer acceptance is not escrow, payment, settlement, or a verified handoff. Do not make financial-protection claims until those systems exist.
6. **High — Native store submission is not possible from this repository:** There are no native iOS/Android projects, signed builds, store assets, or target SDK declarations.

## Recently hardened in this branch

- API-level offer submission now rejects amounts above the request budget ceiling and disallows self-offers or offers on closed requests.
- The local structured-marketplace migration adds database triggers to enforce offer/counter-offer ceilings and offer status, validates structured message metadata at the database boundary, and relies on RLS for participant authorization.
- These protections remain **unreleased** until the migration is reviewed, applied to staging, tested against direct PostgREST access, and then safely deployed.

See `AUDIT.md` for exact file locations, impact, fix steps, app-store implications, test gaps, recommended commands, and review limits.
