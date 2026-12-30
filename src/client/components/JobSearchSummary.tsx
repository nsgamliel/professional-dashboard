import { Link } from "react-router";
import { applicationName, groupApplications } from "../../shared/applications";
import type { ApplicationSummary, JobSearch } from "../../shared/model";
import { useJobSearches, useOpenApplications } from "../api";
import { CourtMark } from "./Court";
import { Loaded } from "./ui";

/** How the active job search is going. Shows nothing without one. */
export function JobSearchSummary() {
  const active = useJobSearches().data?.find((s) => s.active);
  const applications = useOpenApplications();
  if (!active) return null;
  return (
    <section aria-label="Job search" className="space-y-3 pt-4">
      <h2 className="text-xl wrap-anywhere">{active.name}</h2>
      <Loaded query={applications}>
        {(open) => <Summary search={active} open={open.filter((a) => a.searchId === active.id)} />}
      </Loaded>
    </section>
  );
}

function Summary({ search, open }: { search: JobSearch; open: ApplicationSummary[] }) {
  const { needsYou, inProgress, applied, leads } = groupApplications(open);
  const counts = [
    // The ones that need you are in progress too.
    { label: "in progress", count: needsYou.length + inProgress.length },
    { label: "applied", count: applied.length },
    { label: leads.length === 1 ? "new lead" : "new leads", count: leads.length },
  ];
  return (
    <>
      {needsYou.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {needsYou.map((a) => (
            <li key={a.id}>
              <Link
                to={`/applications/open/${a.id}`}
                className="flex items-center justify-between gap-4 px-5 py-3.5 outline-offset-[-3px] hover:bg-page"
              >
                <span className="min-w-0 font-medium wrap-anywhere">{applicationName(a)}</span>
                <span className="flex shrink-0 items-center gap-2 text-sm font-semibold">
                  <CourtMark court="you" /> Needs you
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p>
        {counts.map(({ label, count }, i) => (
          <span key={label}>
            {i > 0 && ", "}
            <span className="font-semibold">{count}</span> {label}
          </span>
        ))}
      </p>
      <Link
        to={`/applications/open?search=${search.id}`}
        className="text-court underline-offset-4 hover:underline"
      >
        See its applications
      </Link>
    </>
  );
}
