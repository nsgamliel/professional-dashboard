# 11. One application per job link

Accepted, 2026-12-30

## Context

Applications will come from typing, from pasted links and from a scheduled task that finds job leads. The same job can turn up many times, often with different tracking codes in its link. A job that was turned down shouldn't come back as a new lead.

## Decision

Each application also stores a cleaned-up copy of its link, and the database refuses a second application with the same one. Closed and archived applications count. Nothing is deleted, so the dashboard remembers every job it has seen.

Cleaning up removes only what is known to be tracking. Applications without a link are never treated as duplicates.

## Alternatives

- **Comparing company and role:** works without a link, but one company can have several openings with the same title.
- **Checking in the scheduled task:** every other way of adding would need its own check, and two at once could both pass.

## Consequences

Applying to the same posting again means reopening the old application. The same job on two job boards has two links, so it can still appear twice. Changing how links are cleaned up means updating the stored copies too.
