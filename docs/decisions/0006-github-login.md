# 6. Sign in with GitHub, built into the app

Accepted, 2026-12-29

## Context

The app is moving to a public address and has one user. Later it will hold job applications and other people's contact details. Claude's connection has its own token and isn't part of this.

## Decision

Sign in with GitHub, and allow one account, matched by its permanent ID. The Worker checks the login before it sends anything, including the page's own files, and only three addresses are open without it. A sign-in lasts 30 days, is kept in the database as a hash, and can be ended on every device at once.

## Alternatives

- **Cloudflare Access:** strangers would be stopped before reaching the app, with almost no login code to maintain. Its free plan asks for a payment method.
- **A password or passkey of our own:** no other company involved, but there would be more to store, protect and recover.

## Consequences

The app's own check is the only thing in front of the data, so its tests cover faked, expired and wrong-person sign-ins, and changes to it need a security review. Anyone who takes over the GitHub account can get in, so that account needs two-factor authentication. The 30 days don't restart with use, so a stolen cookie always stops working.
