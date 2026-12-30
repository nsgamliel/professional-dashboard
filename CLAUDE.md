# Working in this repository

A personal dashboard. Claude builds all of it (the "Autopilot" AI level). Read `docs/plan.md` for what is being built and in what order, and `docs/ai-workflow.md` for the process.

## Commands

- `npm run dev`: run the app at http://127.0.0.1:5180
- `npm run check`: everything CI runs. It must pass before a pull request is merged.
- `npm run db:generate`: write a migration after changing `src/server/schema.ts`

## Rules

- Never commit to `main`. One branch per feature, named after its ticket: `feat/12-today-list`, `fix/18-note-dates`.
- Merge only by pull request, after CI passes and a fresh-context review is done.
- Keep the feature's ticket current in the dashboard as part of the work, through the `dashboard` MCP server, which is the live site. Cloud sessions can't reach that server, because their network blocks it. There, use the user's claude.ai connector to the same site, named "Nsgamliel MCP". Never change tickets through `/api`, which records changes as the user's.
- Every plan links its design decisions (`docs/decisions/`) or says there are none. Accepted decisions are not rewritten; a new one supersedes the old one.
- This repository is public. No personal data, real contacts, applications, or tokens in code, tests, docs, screenshots or commit messages.
- Who may change what is decided in `src/shared/rules.ts` and enforced on the server. Don't duplicate those rules elsewhere.
- Never edit a migration that has been merged. Add a new one. It has to work with the code that is already live, because it runs first.
- The live site holds the real data. The local app is for development, and its database is an old copy.
