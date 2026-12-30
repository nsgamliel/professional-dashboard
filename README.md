# Professional dashboard

> **Built by AI.** Claude (Anthropic) writes the code, tests and documentation in this repository, opens the pull requests and merges them. Natan Gamliel sets the requirements and makes the product decisions. See [how AI is used here](docs/ai-workflow.md).

One place to manage professional work: projects, job applications, LeetCode practice and networking. The home page and projects are built so far. See [the plan](docs/plan.md).

## Run it

You need Node 24.

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5180. The database is created on first run and lives in `.wrangler/`, which is not in version control.

## Connect Claude

Claude Code sessions opened in this folder can manage tickets through `.mcp.json` while the app is running. Claude Code asks you to approve the connection the first time.

For the live site, Claude needs a token of its own:

```sh
npm run live:token                 # make a new one, which stops the old one
npm run live:token -- --copy       # copy it, without showing it
```

To use the dashboard from claude.ai, the phone app and scheduled tasks, add a custom connector with the live site's address followed by `/mcp`. For the sign-in method, choose an API key sent as `Authorization: Bearer`, and paste the token.

## Backups

Cloudflare can rewind the live database to any minute of the last 7 days. A copy is also saved to `backups/live.sqlite` on this computer once a week, replacing the last one. Sign-ins aren't included.

```sh
npm run live:schedule              # turn the weekly copy on (add -- --remove to turn it off)
npm run live:backup                # make a copy now
npm run live:restore               # see what's in the copy, and how to put it back
```

The local database is backed up to `backups/` when the app starts, every hour while it runs, and when it stops. All backups stay out of version control.

```sh
npm run db:restore                 # list the backups
npm run db:restore -- <name>       # put one back, with the app stopped
npm run db:trial-move              # check that the data can move to a new database
```

## Check it

```bash
npx playwright install chromium
npm run check
```

This runs the type checks, linting, tests, build and browser tests, the same as CI.

## Deploy

Merging to `main` updates the live site on Cloudflare once the checks pass. The live site needs a [sign-in](docs/architecture.md#signing-in), and refuses everyone until its login settings are saved in Cloudflare.

## Learn more

- [Plan](docs/plan.md): what it does and the build order
- [How AI is used](docs/ai-workflow.md): the agent pattern and its limits
- [Decisions](docs/decisions/): why it is built this way

Built with React, TypeScript, Hono for handling requests to the server, Drizzle for reading and updating the database, and Cloudflare Workers for running it online.
