# 2. Use a relational database with Drizzle

Accepted, 2026-12-28

## Context

Most of the data is links: features to decisions and history, contacts to applications across job searches.

## Decision

Use D1 (SQLite) with Drizzle. The schema lives in `src/server/schema.ts` and every change is a migration in version control.

## Alternatives

- **A document database:** simpler to start, but the app would have to keep links correct itself.
- **Plain SQL:** one less dependency, but no type checking between the database and the code.

## Consequences

The database rejects broken links. Schema changes need a migration.
