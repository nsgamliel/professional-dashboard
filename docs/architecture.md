# How it works

One Cloudflare Worker serves the page, the API behind it, and Claude's connection. All of them use one database.

```mermaid
flowchart LR
  You[You, in the browser] -->|/api| API
  Claude -->|/mcp| MCP
  API --> Service[Service: rules and history]
  MCP --> Service
  Service --> DB[(D1 database)]
```

- `src/shared/model.ts`: the shapes of the data and what counts as valid input
- `src/shared/rules.ts`: whose court a feature is in, and what Claude may do with features and applications
- `src/shared/applications.ts`: which applications need you, and when two links are the same job
- `src/shared/hitList.ts`: when a day starts, and which part of the home page an item belongs in
- `src/server/service.ts`: every read and change to the dashboard's data
- `src/server/jobLink.ts`: reads job links on other websites, within limits
- `src/server/api.ts`: the API for the page, where every change is recorded as yours
- `src/server/mcp.ts`: Claude's connection, where every change is recorded as Claude's
- `src/client/`: the page

## Example: Claude finishes a feature at the Review level

1. Claude moves the feature to "checking". The rules allow this, so the service saves the move and its history entry together.
2. Every few seconds, the page asks for the number of the newest history entry. It has gone up, so the page loads its data again. The rules say a feature being checked at this level is in your court, so it appears there with Approve and Send back.
3. You press Approve. The service records it as yours and marks the feature done.

If Claude had tried to mark it done itself, the service would have refused and told Claude why.

## Noticing changes

Every change adds a numbered entry to the history, so the newest number works as a version for all the data. Checking it reads one row. The service must never change anything without adding an entry, or open pages won't notice. Tests in `test/service.test.ts`, `test/applications.test.ts` and `test/jobSearches.test.ts` go through every kind of change to make sure.

## Leftovers

A hit list item remembers the day of the last list it was on, and nothing moves it overnight. The page works out where it belongs by comparing that day with today:

- Today or later: on that list.
- The last day that ended with something on its list: "Left from last time".
- Anything older, or left for later: "Still open".

Every unfinished item is in exactly one of these, so none can go missing. The browser says what day it is, because the server doesn't know your time zone.

## Signing in

The live site has a login. The copy on your computer has none, because it only answers on that computer.

1. A visitor without a session gets a page with one button, whatever address they asked for.
2. The button goes to GitHub with two random secrets: one GitHub sends back, and a hash of one that stays in the browser.
3. GitHub returns to `/auth/callback` with a short-lived code. The server checks that the sign-in started in this browser, then trades the code for the account's ID.
4. If the ID is yours, the server creates a session: a random secret in a cookie, and only its hash in the database.

- `src/server/index.ts`: the list of open addresses, and the check in front of everything else
- `src/server/login.ts`: the steps above, and signing out
- `src/server/sessions.ts`: the only other code that touches the database. Signing in isn't part of the history.

## Safety

- Everything on the live site needs the login, except the two sign-in addresses and Claude's connection. A new address is protected unless someone adds it to that list.
- If any login setting is missing, the live site refuses everyone. The setting that turns the login off is ignored anywhere but on this computer.
- Changes sent from other websites are refused, and the live page can only run its own scripts.
- Looking up a job link makes the server visit an address someone pasted. It only visits public websites, stops after 1 MB or 8 seconds, and passes on four short details ([decision 13](decisions/0013-read-job-links-on-the-server.md)).
- Claude's connection needs a token, which doesn't open the page's API. The local one is created on first run and kept in `.dev.vars`. The live one is made by `npm run live:token` and kept in Cloudflare and in `.live-token`. Both files are outside version control.
- A program running as you on this computer could read `.live-token` and act as Claude, or use the Cloudflare sign-in to change the live database directly. The AI levels guard against Claude's mistakes through its own connection, not against a program that ignores it.
