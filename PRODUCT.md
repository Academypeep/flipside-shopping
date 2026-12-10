# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People seeking goods, services, or local errands, and people able to source or fulfill them. Users can take either role from one account.

## Product Purpose

Flipside is a demand-led marketplace where requesters describe what they need and set a firm spending ceiling before fulfillers make offers. Success means making it easier to reach a clear, locally fulfillable agreement.

## Positioning

The marketplace starts with buyer intent rather than a seller catalog. Requests can include a cash offer and an optional trade or skill sweetener.

## Operating Context

The product is intended to launch region by region, with Kenya and KES represented in the current web application. Requesters publish needs; fulfillers submit offers; both parties need a way to discuss terms.

## Capabilities and Constraints

- The current application is a Next.js web app with Supabase email authentication and persisted requests and cash offers.
- The repository does not contain native iOS or Android clients.
- Negotiation messaging, cash-plus-trade offers, geographic matching, reputation, KYC, a wallet, payment processing, and escrow are not yet production capabilities.
- Production database configuration is managed outside source; runtime environment values are not present in this checkout.
- Historical benchmark data does not exist in the application, so budget realism and match-likelihood scores must not be presented as measured facts.

## Brand Commitments

- Product name: Flipside.
- Positioning line: “The other side of commerce.”
- The current redesign brief calls for a dark, high-contrast interface with electric cyan and violet brand accents, emerald trust cues, and amber guardrails.

## Evidence on Hand

- Supabase schema and API handlers: `supabase/migrations/20261210130000_flipside_marketplace.sql`, `app/api/v1/`, and `lib/db/`.
- The public deployment currently displays an empty marketplace; no real user activity or verified reputation metrics are available to use as proof.

## Product Principles

- Make the request, ceiling, and offer terms explicit before negotiation.
- Never present invented activity, reputation, payment, or trust signals as real.
- Keep personal data and negotiation content visible only to participants.
- Build regional utility before claiming global liquidity.

## Accessibility & Inclusion

The web experience should meet WCAG AA contrast, support keyboard and screen-reader use, respect reduced motion, and remain usable at narrow mobile widths.
