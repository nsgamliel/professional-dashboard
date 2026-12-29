# Professional dashboard

> **Built by AI.** Claude (Anthropic) writes the code, tests and documentation in this repository, opens the pull requests and merges them. Natan Gamliel sets the requirements and makes the product decisions. See [how AI is used here](docs/ai-workflow.md).

One place to manage professional work: projects, job applications, LeetCode practice and networking. Projects is being built first. See [the plan](docs/plan.md).

## Run it

You need Node 24.

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5180. The database is created on first run and lives in `.wrangler/`, which is not in version control.

## Connect Claude

Claude Code sessions opened in this folder can manage tickets through `.mcp.json` while the app is running. Claude Code asks you to approve the connection the first time.

## Check it

```bash
npx playwright install chromium
npm run check
```

This runs the type checks, linting, tests, build and browser tests, the same as CI.

## Learn more

- [Plan](docs/plan.md): what it does and the build order
- [How AI is used](docs/ai-workflow.md): the agent pattern and its limits
- [Decisions](docs/decisions/): why it is built this way

Built with React, TypeScript, Hono, Drizzle and Cloudflare Workers.
