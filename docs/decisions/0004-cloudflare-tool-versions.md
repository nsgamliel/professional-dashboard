# 4. Stay on Cloudflare's Wrangler tools for now

Accepted, 2026-12-28

## Context

Cloudflare is moving from Wrangler to a new tool called `cf`. Version 2 of its Vite plugin reads only the new configuration format, while the test plugin is set up here with the Wrangler format.

## Decision

Use version 1 of the Vite plugin and `wrangler.jsonc`, so one configuration serves development, tests and deploys.

## Alternatives

- **Move to `cf` now:** closer to where Cloudflare is heading, but it is new and would mean two configurations.

## Consequences

Revisit this at the move to Cloudflare.
