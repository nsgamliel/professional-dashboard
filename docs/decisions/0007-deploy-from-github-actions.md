# 7. Deploy from GitHub Actions

Accepted, 2026-12-29

## Context

Merging a pull request should update the live site, but only once the checks pass, and database changes have to be in place before the code that needs them.

## Decision

After the checks pass on `main`, GitHub Actions applies new migrations to the live database and then deploys. The Cloudflare token is limited to Workers and D1, and kept in a GitHub environment that only `main` can use. Keep using Wrangler, as in [decision 4](0004-cloudflare-tool-versions.md): changing tools during the move would make problems harder to trace.

## Alternatives

- **Cloudflare's own builds:** no token to create, but they don't wait for the checks on `main`, and their default token can't change the database.
- **Deploying from a computer:** nothing to set up, but easy to forget, and it could deploy code that was never checked.

## Consequences

A migration runs while the old code is still live, so each one has to work with both the old and the new code. If a deploy fails after its migration, the old code keeps running.
