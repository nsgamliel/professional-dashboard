import { type ReactNode, useState } from "react";
import { Link, Outlet } from "react-router";
import { applicationName, groupApplications, isClosed, needsYou } from "../../shared/applications";
import { type ApplicationSummary, LABELS } from "../../shared/model";
import { useFinishedApplications, useOpenApplications } from "../api";
import { CourtMark } from "../components/Court";
import { Tabs } from "../components/Tabs";
import { Button, Empty, Loaded, When } from "../components/ui";
import { ApplicationForm } from "./ApplicationForm";

export function ApplicationsLayout() {
  const yours = (useOpenApplications().data ?? []).filter(needsYou).length;
  const [adding, setAdding] = useState(false);
  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">Applications</h1>
        <Button look="primary" onClick={() => setAdding(true)}>
          New application
        </Button>
      </div>
      <Tabs
        label="Views"
        tabs={[
          {
            to: "/applications/open",
            label: (
              <>
                Open
                {yours > 0 && (
                  <>
                    <CourtMark court="you" className="w-7" /> {yours}{" "}
                    {yours === 1 ? "needs" : "need"} you
                  </>
                )}
              </>
            ),
          },
          { to: "/applications/closed", label: "Closed" },
        ]}
      />
      <Outlet />
      {adding && <ApplicationForm onClose={() => setAdding(false)} />}
    </div>
  );
}

export function OpenApplications() {
  return (
    <>
      <Loaded query={useOpenApplications()}>
        {(open) => {
          const groups = groupApplications(open);
          return open.length === 0 ? (
            <Empty title="No open applications">
              Add a job you're interested in or have applied to, and keep track of it here.
            </Empty>
          ) : (
            <div className="space-y-8">
              <Group title="Needs you" applications={groups.needsYou} />
              <Group title="In progress" applications={groups.inProgress} />
              <Group title="Applied" applications={groups.applied} />
              <Group title="New leads" applications={groups.leads} />
            </div>
          );
        }}
      </Loaded>
      <Outlet />
    </>
  );
}

export function ClosedApplications() {
  return (
    <>
      <Loaded query={useFinishedApplications()}>
        {(finished) => {
          const archived = finished.filter((a) => a.archivedAt);
          const closed = finished.filter((a) => !a.archivedAt);
          return (
            <div className="space-y-8">
              {closed.length > 0 ? (
                <ApplicationList applications={closed} />
              ) : (
                <Empty title="Nothing closed yet">
                  Applications that end, for whatever reason, are kept here.
                </Empty>
              )}
              {archived.length > 0 && (
                <details className="space-y-3">
                  <summary className="cursor-pointer text-muted">
                    {archived.length} archived
                  </summary>
                  <ApplicationList applications={archived} />
                </details>
              )}
            </div>
          );
        }}
      </Loaded>
      <Outlet />
    </>
  );
}

function Group({ title, applications }: { title: string; applications: ApplicationSummary[] }) {
  if (applications.length === 0) return null;
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="text-lg">
        {title} <span className="font-normal text-muted">{applications.length}</span>
      </h2>
      <ApplicationList applications={applications} />
    </section>
  );
}

function ApplicationList({ applications }: { applications: ApplicationSummary[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {applications.map((a) => (
        <li key={a.id}>
          <Link
            to={String(a.id)}
            state={{ fromList: true }}
            preventScrollReset
            className="grid gap-x-8 gap-y-1.5 px-5 py-3.5 outline-offset-[-3px] hover:bg-page md:grid-cols-[1fr_1fr_9rem] md:items-center"
          >
            <span className="min-w-0">
              <span className="block font-medium wrap-anywhere">{applicationName(a)}</span>
              <span className="block text-sm text-muted wrap-anywhere">
                {[a.location, a.salary].filter(Boolean).join(", ")}
              </span>
            </span>
            <span className="min-w-0 text-sm">
              {a.latestNote && (
                <>
                  <span className="line-clamp-2 wrap-anywhere">{a.latestNote}</span>
                  <span className="text-muted">
                    <When at={a.latestNoteAt!} />
                  </span>
                </>
              )}
            </span>
            <Status application={a} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Status({ application: a }: { application: ApplicationSummary }) {
  let status: ReactNode = <span className="text-muted">{LABELS[a.state]}</span>;
  if (needsYou(a)) {
    status = (
      <>
        <CourtMark court="you" /> <span className="font-semibold">Needs you</span>
      </>
    );
  } else if (isClosed(a.state)) {
    status = (
      <span className={a.state === "accepted" ? "font-semibold text-green" : "text-muted"}>
        {LABELS[a.state]}
      </span>
    );
  }
  return <span className="flex items-center gap-2 text-sm">{status}</span>;
}
