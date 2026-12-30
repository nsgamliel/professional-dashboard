# 9. Claude connects to the live site with a fixed token

Accepted, 2026-12-29

## Context

Scheduled tasks, the phone app and Claude Code sessions need the live dashboard. They can't sign in with GitHub the way a person does, and the free plan allows 10 ms of computing per request.

## Decision

Claude sends one long random token in the `Authorization` header. The live site has its own, separate from the local one. Everything about the connection that is the same for every request is prepared once, when the Worker starts.

## Alternatives

- **Signing Claude in with OAuth:** tokens that expire and can be withdrawn one by one, but the app would have to run its own sign-in service for one user.
- **The paid plan:** more computing time, but it costs money every month and isn't needed.

## Consequences

Anyone with the token can read all projects and features and change what Claude may change, until it is replaced. It can't delete anything, act as the user or open the page's API. Replacing it stops every connection at once, and each has to be given the new one. Measured on Cloudflare with 60 features, preparing the tools once brought connecting from 10 ms to about 1 ms, and no request took more than 7 ms. Much more data would need another look.
