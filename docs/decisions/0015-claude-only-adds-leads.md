# 15. Claude adds leads and changes nothing else about applications

Accepted, 2026-12-30

## Context

A scheduled task finds job leads each weekday and should put them in the dashboard. Until now Claude had no access to applications. AI levels belong to projects, so they say nothing about applications.

## Decision

Claude gets two actions: checking which jobs are already here, and adding a new lead. It asks about certain companies and links, and gets back what is needed to recognize a job, without the notes.

A lead needs a link, so the database can refuse a job it has seen ([decision 11](0011-one-application-per-link.md)). It also needs an active job search ([decision 14](0014-one-active-job-search.md)), so ending a search stops the leads too.

Everything else is refused: moving, editing, closing or archiving an application, and any change to a job search.

## Alternatives

- **An AI level for applications:** consistent with projects, but there is one kind of work here, not four.
- **Letting Claude update applications too:** it could note replies later, but nothing needs that yet, and a mistake could hide a job that needs an answer.
- **Listing every job at once:** simpler to use, but a few hundred jobs are more than a tool can answer in one go, and the oldest would be cut off.
- **Accepting leads without an active search:** nothing gets missed, but leads would pile up while nobody is looking.

## Consequences

The scheduled task adds nothing until a job search has been started. Any Claude session with the dashboard's connection can find out which jobs were applied to and how they ended.
