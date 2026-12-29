# How AI is used here

Claude, Anthropic's AI model, writes all the code, tests and documentation in this repository. Natan Gamliel decides what gets built and how it should behave, and does not review every line. Commits by Claude carry a `Co-Authored-By: Claude` line.

## The pattern: one builder, one fresh reviewer

1. **Plan.** Larger features get a short written plan. Small ones go straight to code. Either way, the ticket links its design decisions or says there are none.
2. **Build.** One Claude session does the work on one branch, with one pull request per feature.
3. **Check.** Type checks, linting, tests against a real local database, browser tests, and a look at the running app.
4. **Review.** A separate Claude agent that has not seen the build conversation reads the diff. It reports only bugs, security problems and missed requirements, not style. The builder fixes what is real and notes the result on the pull request.
5. **Merge.** Claude merges once CI and the review pass. GitHub blocks any change to `main` that skips a pull request or fails CI.

## Why not a team of agents

- [A study of parallel subagents for coding](https://arxiv.org/abs/2611.33893) found they raised test pass rates by about 1 to 5 points, at up to 3.8 times the cost.
- Most work here is sequential and touches the same files, where Anthropic's [guide to agent teams](https://code.claude.com/docs/en/agent-teams.md) favors a single session.
- A reviewer with fresh context is worth its cost, but Anthropic's [best practices](https://code.claude.com/docs/en/best-practices.md) warn that a reviewer told to find problems always will. That is why its brief is narrow.

## What Claude stops for

Checkpoints in `docs/plan.md`, account setup, anything that costs money, and changes to things outside this repository.

## AI levels

The dashboard tracks how much AI is involved in each project and feature: Mine, Learn, Review or Autopilot. [The plan](plan.md#ai-levels) defines them. This repository is on Autopilot.
