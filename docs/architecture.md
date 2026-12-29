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
- `src/shared/rules.ts`: the AI levels, meaning whose court a feature is in and what Claude may do
- `src/shared/hitList.ts`: when a day starts, and which part of the home page an item belongs in
- `src/server/service.ts`: every read and change; the only code that touches the database
- `src/server/api.ts`: the API for the page, where every change is recorded as yours
- `src/server/mcp.ts`: Claude's connection, where every change is recorded as Claude's
- `src/client/`: the page

## Example: Claude finishes a feature at the Review level

1. Claude moves the feature to "checking". The rules allow this, so the service saves the move and its history entry together.
2. Every few seconds, the page asks for the number of the newest history entry. It has gone up, so the page loads its data again. The rules say a feature being checked at this level is in your court, so it appears there with Approve and Send back.
3. You press Approve. The service records it as yours and marks the feature done.

If Claude had tried to mark it done itself, the service would have refused and told Claude why.

## Noticing changes

Every change adds a numbered entry to the history, so the newest number works as a version for all the data. Checking it reads one row. The service must never change anything without adding an entry, or open pages won't notice. A test in `test/service.test.ts` goes through every kind of change to make sure.

## Leftovers

A hit list item remembers the day of the last list it was on, and nothing moves it overnight. The page works out where it belongs by comparing that day with today:

- Today or later: on that list.
- The last day that ended with something on its list: "Left from last time".
- Anything older, or left for later: "Still open".

Every unfinished item is in exactly one of these, so none can go missing. The browser says what day it is, because the server doesn't know your time zone.

## Safety

- There is no login yet, so the server only answers on this computer and refuses changes sent from other websites.
- Claude's connection needs a token, which is created on first run and kept in `.dev.vars`, outside version control.
- Any program running as you on this computer could still use the page's API as if it were you. The AI levels guard against Claude's mistakes through its own connection, not against a program that ignores it.
