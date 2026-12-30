# Plan

What the dashboard does and the order it gets built. Progress is tracked in the dashboard itself.

## Build order

1. **Projects**, running locally. The other sections show as "coming soon".
2. **Checkpoint.** Natan confirms projects is good enough to track the rest. Nothing else is built until then.
3. **Home page**, with Today, connected to projects.
4. **Move to Cloudflare**, with the login, automatic deploys and Claude's connection from the cloud.
5. **Applications.**
6. **LeetCode.**
7. **Networking.**

Each later section adds its own part to the home page as it is built.

## Projects

- A **project** has a goal, a status (active, paused, done), a default AI level, a repo link and a decision log.
- A **feature** is one ticket, with an optional checklist. It has a state, priority, size, AI level (inherited unless overridden), what "done" means, dated notes marked as yours or Claude's, links to its pull request and decisions, and a history of every change.
- States: idea, planning, ready, building, checking, done.
- Views: all projects, one project's board, everything in your court, and "pick something to work on".

### AI levels

The state and the AI level together decide whose court a feature is in.

| State    | Mine | Learn                              | Review                             | Autopilot |
| -------- | ---- | ---------------------------------- | ---------------------------------- | --------- |
| Idea     | You  | You                                | You                                | Claude    |
| Planning | You  | Claude drafts, then you approve it | Claude drafts, then you approve it | Claude    |
| Ready    | You  | Claude                             | Claude                             | Claude    |
| Building | You  | Claude                             | Claude                             | Claude    |
| Checking | You  | You read until it makes sense      | You approve                        | Claude    |

- At any level, a question from Claude puts the feature in your court.
- **Mine:** Claude can only suggest tickets and add notes.
- **Learn and Review:** Claude manages tickets, but new ones wait for you to accept them.
- **Autopilot:** Claude creates, splits, prioritizes and closes tickets.
- Only you can change an AI level.

### Decisions

One short record per significant decision, kept in the project's repo. Every feature's plan links its decisions or says there are none. Decisions written long after the fact are labeled as reconstructed.

## Home page

- **Today** is a hit list you fill yourself, for today or tomorrow. Items can be linked to something in the dashboard or typed in freely.
- Items are grouped into Projects, Applications, LeetCode, Networking and Other, and can be dragged into a new order or another category.
- Finishing your part of a linked feature checks its item off. Checking an item never changes the feature.
- A **Plan** view goes through everything unfinished first, then suggests what is in your court and your other open features. Nothing joins the list unless you add it.
- When everything on today's list is checked off, you are done for the day. A new day starts at 4 a.m.
- An unfinished item stays until you finish or delete it:
  - "Left from last time", at the top, has what's left from your last list.
  - "Still open", at the bottom, has everything older and anything you chose to leave for later, longest-waiting first.
- Claude can't change the hit list.
- Below Today: what is in your court, ready to add to the list, the job search summary (only while a search is active), and recent project activity.

## Applications

- Paste a link to add one. Company, role, location and salary fill in where the job board publishes them, and can always be typed or corrected.
- States: new lead, applied, in progress, closed (rejected, not interested, withdrew or accepted).
- Dated notes, newest first, in any state. Open applications are grouped by state, with the ones that need you at the top.
- In-progress applications have a "needs me" switch. It turns on when an application moves to in progress, which usually means someone replied. New leads never count as needing you.
- A job link can be added once, even after its application is closed or archived. Applications are archived, never deleted.
- Applications belong to a **job search**, which is active or inactive. One is active at a time.
- The scheduled job-leads task adds what it finds.

## LeetCode

- Paste a problem link to add it. Only the problem's name is taken from the link, so endings such as `/description` are ignored.
- The NeetCode solution link is filled in only when NeetCode lists a solution for that problem.
- Dated notes, newest first, and a review schedule set by how each attempt went. The schedule is configurable and can be paused.

## Networking

- Contacts with contact details, how you met, who introduced you, last contacted, what you owe them, things to ask, and dated conversations.
- A contact can link to any number of applications across job searches.
