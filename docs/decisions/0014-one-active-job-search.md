# 14. One active job search, which new applications join

Accepted, 2026-12-30

## Context

Applications belong to a job search, and only one search is active at a time. The active one decides whether the home page shows a summary. Applications will come from typing, from links and from a scheduled task.

## Decision

Whatever adds an application, the server puts it in the active search, or in none when no search is active. You can move it later.

Starting a search ends the one that was active. The database itself refuses a second active search.

Ending a search only takes its summary off the home page. Its applications keep their states and stay in every list. Searches are never deleted, and an ended one can be made active again.

## Alternatives

- **Choosing the search for each application:** one more question every time, almost always with the same answer.
- **Having to end a search before starting another:** nothing ends by surprise, but it takes two steps. The form says what will end instead.
- **Hiding or closing the applications of an ended search:** tidier lists, but someone could still reply, and closing them would lose their states.

## Consequences

Applications added before the first search, or between searches, belong to none until you move them. Something added late for an old search has to be moved there by hand.
