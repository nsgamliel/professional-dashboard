# 10. Rely on Cloudflare to undo mistakes

Accepted, 2026-12-30. Supersedes [decision 8](0008-backups-on-a-mac.md).

## Context

The weekly copy on a Mac never worked in the background, because macOS keeps background jobs out of the Documents folder. Losing older data is acceptable for now.

## Decision

Keep no copies of the live database. Cloudflare can rewind it to any minute of the last 7 days, at no cost. The command that loads a file into the live database stays, because the move from the local database uses it. It still saves what it replaces.

## Alternatives

- **Letting Node read the Documents folder:** a small change, but it applies to every background program run by Node.
- **Running the backup from another folder:** no permission needed, but a second copy of the scripts to keep up to date.

## Consequences

A mistake nobody notices within 7 days can't be undone. Losing the Cloudflare account or deleting the database loses everything in it.
