# 1. Run on Cloudflare

Accepted, 2026-12-28

## Context

The app has one user, needs a server for Claude's connection and for reading links, and will be reached from a phone and from a scheduled cloud task.

## Decision

Use Cloudflare Workers for the site and API and D1 for the database. Develop locally with the same runtime, and deploy after the projects section is approved.

## Alternatives

- **Firebase:** already used in the budget app, with live updates built in. Server code needs its paid-tier plan, and links between records would be maintained by hand.
- **Supabase:** a full Postgres database, but free projects pause after a week of inactivity and have no backups.

## Consequences

One platform and one deploy. The page checks for changes every few seconds instead of receiving them live. The free plan's small computing limit per request may be too low for reading very large job boards.
