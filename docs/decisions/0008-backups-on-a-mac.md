# 8. Keep backups of the live site on a Mac

Accepted, 2026-12-29

## Context

Cloudflare's free plan can rewind the live database up to 7 days. Older copies, and a copy that survives losing the Cloudflare account, have to be kept somewhere else.

## Decision

Download the live database to a Mac once a day while it's on. Keep every copy from the last 7 days that have one, then one a day for 60 days. A restore replaces everything at once, after saving what was there, and then checks that the result matches.

## Alternatives

- **Cloudflare's file storage (R2):** doesn't depend on a computer being on, but needs a pay-as-you-go subscription and is in the same account as the database.
- **GitHub:** the repository is public, so backups can't go there.

## Consequences

If the Mac is off for more than 7 days, there is a gap that nothing covers. Backups hold personal data, so they are only as safe as the Mac. The download uses the Mac's Cloudflare sign-in. If that expires, the daily backup fails and shows a notification.
