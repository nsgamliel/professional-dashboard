# 8. Keep a weekly copy of the live site on a Mac

Accepted, 2026-12-29. Superseded by [decision 10](0010-no-copies-of-the-live-site.md).

## Context

Cloudflare's free plan can rewind the live database to any minute of the last 7 days, which covers most accidents. A copy somewhere else is for losing the Cloudflare account or the whole database.

## Decision

Download the live database to a Mac once a week, replacing the last copy. A restore replaces everything at once, after saving what was there in a separate file, and then checks that the result matches.

## Alternatives

- **Keeping a history of copies:** could undo a mistake found weeks later, but that isn't worth the extra files and code here.
- **Cloudflare's file storage (R2):** doesn't depend on a computer being on, but needs a pay-as-you-go subscription and is in the same account as the database.
- **GitHub:** the repository is public, so backups can't go there.

## Consequences

A mistake nobody notices for more than a week can't be undone. The copy holds personal data, so it's only as safe as the Mac. The download uses the Mac's Cloudflare sign-in. If that expires, the backup fails and shows a notification.
