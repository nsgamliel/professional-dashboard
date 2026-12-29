# 3. Claude gets named actions, not database access

Accepted, 2026-12-28

## Context

Claude manages tickets from local sessions now and from scheduled cloud tasks later. The AI levels limit what it may do in each project.

## Decision

The app includes an MCP server with specific actions such as "move feature". They run through the same rules as the interface, are recorded in the history as Claude's, and include no way to delete anything. A token identifies Claude.

## Alternatives

- **Direct database access:** flexible, but Claude could skip the rules and the history.
- **Files in each repo:** works offline, but there would be two versions of the truth.

## Consequences

The AI levels are enforced by the server rather than by instructions. New abilities need new actions.
