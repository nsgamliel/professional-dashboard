import { useState } from "react";
import { Outlet, useSearchParams } from "react-router";
import { dayAfter, groupItems } from "../../shared/hitList";
import type { FeatureSummary, HitList } from "../../shared/model";
import { useFeatures, useHitList } from "../api";
import { AddItem } from "../components/AddItem";
import { DayList } from "../components/DayList";
import { FeatureToAdd } from "../components/FeatureToAdd";
import { Waiting } from "../components/Waiting";
import { Button, Empty, Loaded } from "../components/ui";
import { isOpen, isYours, yourCourt } from "../filters";
import { ignoreDoubleClick } from "../ignoreDoubleClick";
import { byPriorityThenSize } from "../sorting";
import { longDate, useToday } from "../today";

/** Fills a day's list from suggestions. Nothing is added until you add it. */
export function Plan() {
  const today = useToday();
  const tomorrow = dayAfter(today);
  const [params, setParams] = useSearchParams();
  const planned = params.get("day") === "tomorrow" ? "tomorrow" : "today";
  const day = planned === "today" ? today : tomorrow;

  return (
    <>
      <div className="space-y-2">
        <div role="group" aria-label="Day to plan" className="flex gap-2">
          {(["today", "tomorrow"] as const).map((value) => (
            <Button
              key={value}
              look={planned === value ? "primary" : "secondary"}
              aria-pressed={planned === value}
              onClick={() => setParams(value === "today" ? {} : { day: value }, { replace: true })}
            >
              {value === "today" ? "Plan today" : "Plan tomorrow"}
            </Button>
          ))}
        </div>
        <p className="text-muted">{longDate(day)}</p>
      </div>
      <Loaded query={useHitList(today)}>
        {(list) => {
          const groups = groupItems(list, today);
          const items = groups[planned];
          return (
            <div className="space-y-8">
              <section aria-label="The list" className="space-y-4">
                {items.length > 0 ? (
                  <DayList key={day} day={day} items={items} />
                ) : (
                  <Empty title={`Nothing on ${planned}'s list yet`}>
                    Add from the suggestions below, or type something in.
                  </Empty>
                )}
                <AddItem day={day} items={list.items} />
              </section>
              {groups.leftovers.length > 0 && (
                <Waiting
                  title="Left from last time"
                  items={groups.leftovers}
                  day={day}
                  today={today}
                  canWait
                />
              )}
              {groups.stillOpen.length > 0 && (
                <Waiting title="Still open" items={groups.stillOpen} day={day} today={today} />
              )}
              <Suggestions list={list} day={day} today={today} />
            </div>
          );
        }}
      </Loaded>
      <Outlet />
    </>
  );
}

const FIRST = 5;

function Suggestions({ list, day, today }: { list: HitList; day: string; today: string }) {
  const [all, setAll] = useState(false);
  // What's on a list or waiting above doesn't need suggesting again.
  const listed = new Set(list.items.filter((i) => !i.doneAt).map((i) => i.featureId));
  return (
    <Loaded query={useFeatures()}>
      {(features) => {
        const left = features.filter((f) => !listed.has(f.id));
        const { waiting, checking, rest } = yourCourt(left);
        const others = left.filter((f) => isOpen(f) && !isYours(f)).sort(byPriorityThenSize);
        const group = (title: string, some: FeatureSummary[]) =>
          some.length > 0 && (
            <section aria-label={title} className="space-y-2">
              <h2>{title}</h2>
              <ul
                onClickCapture={ignoreDoubleClick}
                className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface"
              >
                {some.map((f) => (
                  <li key={f.id}>
                    <FeatureToAdd feature={f} list={list} day={day} today={today} />
                  </li>
                ))}
              </ul>
            </section>
          );
        return (
          <>
            {group("In your court", [...waiting, ...checking, ...rest])}
            {group("Other open features", all ? others : others.slice(0, FIRST))}
            {others.length > FIRST && (
              <Button look="quiet" onClick={() => setAll(!all)}>
                {all ? "Show fewer" : `Show all ${others.length} open features`}
              </Button>
            )}
          </>
        );
      }}
    </Loaded>
  );
}
