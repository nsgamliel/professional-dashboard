import type { ReactNode } from "react";
import { Link, Outlet } from "react-router";
import { dayAfter, groupItems } from "../../shared/hitList";
import type { ListItem } from "../../shared/model";
import { useFeatures, useHitList, useUpdateListItem } from "../api";
import { ActivityList } from "../components/ActivityList";
import { AddItem } from "../components/AddItem";
import { DayList } from "../components/DayList";
import { FeatureToAdd } from "../components/FeatureToAdd";
import { ListRow } from "../components/ListRow";
import { Tabs } from "../components/Tabs";
import { Button, Empty, Loaded, When } from "../components/ui";
import { yourCourt } from "../filters";
import { longDate, useToday } from "../today";

export function HomeLayout() {
  const today = useToday();
  const list = useHitList(today).data;
  const tomorrow = list ? groupItems(list, today).tomorrow.length : 0;
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-3xl">{longDate(today)}</h1>
      <Tabs
        label="Home"
        tabs={[
          { to: "/home/today", label: "Today" },
          { to: "/home/tomorrow", label: `Tomorrow ${tomorrow}` },
        ]}
      />
      <Outlet />
    </div>
  );
}

export function Today() {
  const today = useToday();
  return (
    <>
      <Loaded query={useHitList(today)}>
        {(list) => {
          const { today: items, leftovers, stillOpen } = groupItems(list, today);
          return (
            <div className="space-y-8">
              <Progress items={items} stillOpen={stillOpen.length} />
              {leftovers.length > 0 && (
                <Waiting title="Left from last time" items={leftovers} today={today} canWait />
              )}
              {items.length > 0 ? (
                <DayList day={today} items={items} />
              ) : (
                <Empty title="Nothing on today's list yet">
                  Add what you want to get done today.
                </Empty>
              )}
              <AddItem day={today} items={list.items} />
              {stillOpen.length > 0 && (
                <Waiting id="still-open" title="Still open" items={stillOpen} today={today} />
              )}
            </div>
          );
        }}
      </Loaded>
      <InYourCourt today={today} />
      <section aria-label="Recent project activity" className="space-y-4 pt-4">
        <h2 className="text-xl">Recent project activity</h2>
        <ActivityList latest={8} />
        <Link to="/projects/activity" className="text-court underline-offset-4 hover:underline">
          See all activity
        </Link>
      </section>
      <Outlet />
    </>
  );
}

function InYourCourt({ today }: { today: string }) {
  const list = useHitList(today);
  return (
    <section aria-label="In your court" className="space-y-3 pt-4">
      <h2 className="text-xl">In your court</h2>
      <Loaded query={useFeatures()}>
        {(all) => {
          const { waiting, checking, rest } = yourCourt(all);
          const yours = [...waiting, ...checking, ...rest];
          return yours.length === 0 ? (
            <p className="text-muted">Nothing is waiting on you.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {yours.map((f) => (
                <li key={f.id}>
                  <FeatureToAdd feature={f} list={list.data} day={today} today={today} />
                </li>
              ))}
            </ul>
          );
        }}
      </Loaded>
    </section>
  );
}

export function Tomorrow() {
  const today = useToday();
  const tomorrow = dayAfter(today);
  return (
    <>
      <Loaded query={useHitList(today)}>
        {(list) => {
          const items = groupItems(list, today).tomorrow;
          return (
            <div className="space-y-8">
              {items.length > 0 ? (
                <DayList day={tomorrow} items={items} />
              ) : (
                <Empty title="Nothing on tomorrow's list yet">
                  What you add here becomes today's list on {longDate(tomorrow)}.
                </Empty>
              )}
              <AddItem day={tomorrow} items={list.items} />
            </div>
          );
        }}
      </Loaded>
      <Outlet />
    </>
  );
}

function Progress({ items, stillOpen }: { items: ListItem[]; stillOpen: number }) {
  const done = items.filter((i) => i.doneAt).length;
  const finished = items.length > 0 && done === items.length;
  if (items.length === 0 && stillOpen === 0) return null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <p role="status" className={finished ? "text-lg font-semibold text-green" : ""}>
          {finished ? "Done for the day" : items.length > 0 && `${done} of ${items.length} done`}
        </p>
        {stillOpen > 0 && (
          <a href="#still-open" className="text-court underline-offset-4 hover:underline">
            {stillOpen} still open
          </a>
        )}
      </div>
      {items.length > 0 && (
        <div className="h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div
            className="h-full rounded-full bg-green transition-[width] motion-reduce:transition-none"
            style={{ width: `${(done / items.length) * 100}%` }}
          />
        </div>
      )}
    </div>
  );
}

/** Unfinished items that aren't on a list. They stay until they're finished or deleted. */
function Waiting({
  id,
  title,
  items,
  today,
  canWait = false,
}: {
  id?: string;
  title: ReactNode;
  items: ListItem[];
  today: string;
  /** Whether they can be moved on to "Still open". */
  canWait?: boolean;
}) {
  const update = useUpdateListItem();
  return (
    <section id={id} className="scroll-mt-16 space-y-2">
      <h2>{title}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {items.map((item) => (
          <li key={item.id}>
            <ListRow
              item={item}
              note={
                <span className="block">
                  Since <When at={item.createdAt} />
                </span>
              }
              actions={
                <>
                  <Button
                    className="text-sm"
                    aria-label={`Add ${item.text} to today`}
                    onClick={() => update.mutate({ id: item.id, day: today })}
                  >
                    Add to today
                  </Button>
                  {canWait && (
                    <Button
                      look="quiet"
                      className="text-sm"
                      aria-label={`Leave ${item.text} for later`}
                      onClick={() => update.mutate({ id: item.id, later: true })}
                    >
                      Later
                    </Button>
                  )}
                </>
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
