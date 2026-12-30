# 13. Read job links on the server, within limits

Accepted, 2026-12-30

## Context

Pasting a job link should fill in the company, role, location and salary. A browser can't read another site's page, so the server has to. That makes the server visit whatever address it is given.

## Decision

The server reads the link and sends back what it found, before anything is saved. The form fills in its blanks ([decision 12](0012-only-fill-in-blanks.md)), and you can correct them before adding the application.

It only uses details that a job board publishes for other programs: the standard job data in a page, or the board's public address for a single job. It never guesses from other text.

Each lookup is limited:

- https on the normal port, and public names only. Numeric addresses and names used on home networks are refused.
- Redirects are followed one at a time, at most four, and each address is checked the same way.
- At most 1 MB is read, and at most 8 seconds pass in total.
- Only the four details come back, never the page itself.

When anything goes wrong, the result is blank and everything can be typed.

## Alternatives

- **Saving first and filling in later:** adding is instant, but wrong details are saved before you see them.
- **A paid service that reads any page:** covers more job boards, but costs money and sees every job you look at.
- **Asking an AI model to read the page:** also works without published data, but costs money and can make things up.

## Consequences

Job boards that refuse automated visitors, such as LinkedIn and Workday, have to be typed. A new board that publishes jobs in its own way needs its own few lines of code. A public name could still point at a private address. Cloudflare can't reach those, and on your own computer only a page with a valid certificate and job data would give anything back.
