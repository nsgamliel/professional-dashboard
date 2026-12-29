import { Link, useLocation } from "react-router";
import { dayAfter } from "../../shared/hitList";
import type { FeatureSummary, HitList } from "../../shared/model";
import { useAddListItem, useUpdateListItem } from "../api";
import { CourtLine } from "./Court";
import { Button } from "./ui";

/** A feature with a button that puts it on a day's list, or says which list it's already on. */
export function FeatureToAdd({
  feature: f,
  list,
  day,
  today,
}: {
  feature: FeatureSummary;
  /** Not loaded yet when missing. */
  list: HitList | undefined;
  day: string;
  today: string;
}) {
  // Keeps the day being planned, which is in the address.
  const { search } = useLocation();
  const add = useAddListItem();
  const update = useUpdateListItem();
  const item = list?.items.find((i) => i.featureId === f.id && !i.doneAt);
  const on = item && !item.later && item.day >= today ? item.day : null;
  const name = day === today ? "today" : "tomorrow";

  function put() {
    // Already waiting on the page as a leftover, so that one moves instead of being added twice.
    if (item) update.mutate({ id: item.id, day });
    else add.mutate({ day, category: "projects", text: f.title, featureId: f.id });
  }

  return (
    <div className="flex items-center gap-x-6 gap-y-2 px-4 py-3 max-sm:flex-col max-sm:items-start">
      <div className="min-w-0 grow space-y-1">
        <Link
          to={{ pathname: `features/${f.id}`, search }}
          state={{ fromList: true }}
          preventScrollReset
          className="block font-medium wrap-anywhere underline-offset-4 hover:underline"
        >
          {f.title}
        </Link>
        <span className="block text-sm text-muted">
          {f.projectName} {f.number}
        </span>
        <CourtLine feature={f} />
      </div>
      {on === day || (on && on >= dayAfter(today) && day !== today) ? (
        <span className="shrink-0 text-sm text-muted">On {name}'s list</span>
      ) : (
        <Button
          className="shrink-0 text-sm"
          disabled={!list || add.isPending || update.isPending}
          aria-label={`${on ? "Move" : "Add"} ${f.title} to ${name}`}
          onClick={put}
        >
          {on ? `Move to ${name}` : `Add to ${name}`}
        </Button>
      )}
    </div>
  );
}
