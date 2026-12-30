# 12. Only fill in what is blank

Accepted, 2026-12-30

## Context

Company, role, location and salary will be filled in from job links where the job board publishes them. A value you typed must never be overwritten.

## Decision

Anything filled in automatically goes only into fields that are empty at the moment it is saved. These fields can be empty in the database, as long as an application has a company, a role or a link.

## Alternatives

- **Recording where each value came from:** would allow refreshing old values, but needs an extra column for each field, and nothing needs refreshing.
- **Keeping typed and found values side by side:** nothing is lost, but every screen has to choose between them.

## Consequences

A wrong value that was filled in automatically stays until you correct it. A field you clear on purpose could be filled in again if the link is read again.
