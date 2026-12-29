import { Outlet, useSearchParams } from "react-router";
import {
  AI_LEVELS,
  type AiLevel,
  type FeatureSummary,
  LABELS,
  SIZES,
  type Size,
} from "../../shared/model";
import { courtOf, levelOf } from "../../shared/rules";
import { useFeatures } from "../api";
import { ActivityList } from "../components/ActivityList";
import { CourtMark } from "../components/Court";
import { FeatureList } from "../components/FeatureList";
import { Tabs } from "../components/Tabs";
import { Empty, Field, Loaded, Select } from "../components/ui";
import { byPriority, byPriorityThenSize } from "../sorting";

const isOpen = (f: FeatureSummary) => f.projectStatus === "active" && f.state !== "done";
const isYours = (f: FeatureSummary) => isOpen(f) && courtOf(f) === "you";

export function ProjectsLayout() {
  const yours = (useFeatures().data ?? []).filter(isYours).length;
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Projects</h1>
      <Tabs
        label="Views"
        tabs={[
          { to: "/projects", label: "All projects", end: true },
          {
            to: "/projects/court",
            label: (
              <>
                In your court {yours > 0 && <CourtMark court="you" className="w-7" />} {yours}
              </>
            ),
          },
          { to: "/projects/pick", label: "Pick something" },
          { to: "/projects/activity", label: "Activity" },
        ]}
      />
      <Outlet />
    </div>
  );
}

export function InYourCourt() {
  return (
    <>
      <Loaded query={useFeatures()}>
        {(all) => {
          const yours = all.filter(isYours).sort(byPriority);
          // Claude is held up by these, so they come first.
          const waiting = yours.filter((f) => f.ask);
          const checking = yours.filter((f) => !f.ask && f.state === "checking");
          const rest = yours.filter((f) => !f.ask && f.state !== "checking");
          return yours.length === 0 ? (
            <Empty title="Nothing is in your court">
              Questions from Claude, plans to approve and work to check will show up here.
            </Empty>
          ) : (
            <div className="space-y-8">
              <Group title="Claude is waiting on you" features={waiting} />
              <Group title="Ready for you to check" features={checking} />
              <Group title="Yours to move" features={rest} />
            </div>
          );
        }}
      </Loaded>
      <Outlet />
    </>
  );
}

function Group({ title, features }: { title: string; features: FeatureSummary[] }) {
  if (features.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg">{title}</h2>
      <FeatureList features={features} />
    </section>
  );
}

const any = (label: string) => ({ value: "", label });

export function PickSomething() {
  const [params, setParams] = useSearchParams();
  const get = (name: string) => params.get(name) ?? "";
  const set = (name: string, value: string) =>
    setParams(
      (old) => {
        if (value) old.set(name, value);
        else old.delete(name);
        return old;
      },
      { replace: true },
    );

  return (
    <>
      <Loaded query={useFeatures()}>
        {(all) => {
          const open = all.filter(isOpen).sort(byPriorityThenSize);
          // Keeps the chosen project in the menu when its last open feature is finished.
          const projects = new Map(
            all
              .filter((f) => isOpen(f) || String(f.projectId) === get("project"))
              .map((f) => [String(f.projectId), f.projectName]),
          );
          const matches = open.filter(
            (f) =>
              (!get("size") || f.size === get("size")) &&
              (!get("project") || String(f.projectId) === get("project")) &&
              (!get("level") || levelOf(f) === get("level")) &&
              (!get("court") || courtOf(f) === get("court")),
          );
          return (
            <div className="space-y-6">
              <div className="grid max-w-4xl grid-cols-2 gap-4 lg:grid-cols-4">
                <Field label="Size">
                  <Select
                    options={[
                      any("Any size"),
                      ...SIZES.map((v: Size) => ({ value: v, label: LABELS[v] })),
                    ]}
                    value={get("size")}
                    onChange={(v) => set("size", v)}
                  />
                </Field>
                <Field label="Project">
                  <Select
                    options={[
                      any("Any project"),
                      ...[...projects].map(([value, label]) => ({ value, label })),
                    ]}
                    value={get("project")}
                    onChange={(v) => set("project", v)}
                  />
                </Field>
                <Field label="AI level">
                  <Select
                    options={[
                      any("Any level"),
                      ...AI_LEVELS.map((v: AiLevel) => ({ value: v, label: LABELS[v] })),
                    ]}
                    value={get("level")}
                    onChange={(v) => set("level", v)}
                  />
                </Field>
                <Field label="Whose court">
                  <Select
                    options={[
                      any("Anyone's"),
                      { value: "you", label: "Yours" },
                      { value: "claude", label: "Claude's" },
                    ]}
                    value={get("court")}
                    onChange={(v) => set("court", v)}
                  />
                </Field>
              </div>
              {matches.length > 0 ? (
                <FeatureList features={matches} />
              ) : open.length > 0 ? (
                <Empty title="Nothing matches">Try fewer filters.</Empty>
              ) : (
                <Empty title="No open features">
                  Add features to an active project and they'll be listed here.
                </Empty>
              )}
            </div>
          );
        }}
      </Loaded>
      <Outlet />
    </>
  );
}

export function Activity() {
  return (
    <>
      <ActivityList />
      <Outlet />
    </>
  );
}
