# 5. One history for everything, with or without a project

Accepted, 2026-12-28

## Context

Open pages notice changes by asking for the number of the newest history entry, so every change has to add one. Until now each entry belonged to a project. The hit list on the home page doesn't.

## Decision

Changes to the hit list go in the same history. An entry's project is now optional. Project activity shows only entries that have one, so the hit list doesn't fill it up.

## Alternatives

- **A separate history for the hit list:** pages would have to check two numbers, then one more for each later section.
- **A counter that every change adds to:** simple, but it could drift from the history, and nothing would say what happened to the list.

## Consequences

Applications, LeetCode and networking can use the same history without a fake project. The database no longer insists that a project's entry names its project, so the code has to.
