import { Link } from "react-router";
import type { ActivityEvent } from "../../shared/model";
import { useActivity } from "../api";
import { Empty, Loaded, When } from "./ui";

/** The surrounding page needs a `features/:featureId` route. */
export function ActivityList({ projectId, latest }: { projectId?: number; latest?: number }) {
  // Under a heading of its own on the home page.
  const Heading = latest ? "h3" : "h2";
  return (
    <Loaded query={useActivity(projectId)}>
      {(events) =>
        events.length === 0 ? (
          <Empty title="Nothing has happened yet">
            Changes by you and Claude will show up here.
          </Empty>
        ) : (
          <div className="max-w-3xl space-y-6">
            {byDay(events.slice(0, latest)).map(([day, list]) => (
              <section key={day} className="space-y-2">
                <Heading>{day}</Heading>
                <ol className="space-y-2">
                  {list.map((e) => (
                    <li key={e.id} className="flex justify-between gap-6">
                      <span className="wrap-anywhere">
                        <span className="font-medium">{e.actor === "you" ? "You" : "Claude"}</span>{" "}
                        {e.text}
                        <span className="block text-sm text-muted">
                          {projectId === undefined && e.projectName}
                          {projectId === undefined && e.featureId && ": "}
                          {e.featureId && (
                            <Link
                              to={`features/${e.featureId}`}
                              state={{ fromList: true }}
                              preventScrollReset
                              className="text-court underline-offset-4 hover:underline"
                            >
                              {e.featureTitle}
                            </Link>
                          )}
                        </span>
                      </span>
                      <span className="text-sm text-muted">
                        <When at={e.createdAt} timeOnly />
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
            {!latest && events.length === ACTIVITY_LIMIT && (
              <p className="text-muted">Showing the latest {ACTIVITY_LIMIT} changes.</p>
            )}
          </div>
        )
      }
    </Loaded>
  );
}

const ACTIVITY_LIMIT = 100;

function byDay(events: ActivityEvent[]) {
  const days = new Map<string, ActivityEvent[]>();
  for (const e of events) {
    const day = new Date(e.createdAt).toLocaleDateString([], {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
    days.set(day, [...(days.get(day) ?? []), e]);
  }
  return [...days];
}
