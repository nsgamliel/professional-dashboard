import { useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  type FeatureSummary,
  LABELS,
  type Project,
  PROJECT_STATUSES,
  type State,
  STATES,
} from "../../shared/model";
import { courtOf } from "../../shared/rules";
import { useCreateProject, useFeatures, useProjects } from "../api";
import { CourtMark } from "../components/Court";
import { Button, Empty, Loaded } from "../components/ui";
import { ProjectForm } from "./ProjectForm";

export function ProjectsPage() {
  const projects = useProjects();
  const features = useFeatures();
  const create = useCreateProject();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">Projects</h1>
        <Button look="primary" onClick={() => setAdding(true)}>
          New project
        </Button>
      </div>
      <Loaded query={projects}>
        {(all) =>
          all.length === 0 ? (
            <Empty title="No projects yet">
              Add one to start tracking its features and who's working on them.
            </Empty>
          ) : (
            PROJECT_STATUSES.map((status) => {
              const group = all.filter((p) => p.status === status);
              return (
                group.length > 0 && (
                  <section key={status} className="space-y-3">
                    {status !== "active" && <h2 className="text-lg">{LABELS[status]}</h2>}
                    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                      {group.map((p) => (
                        <ProjectRow
                          key={p.id}
                          project={p}
                          features={features.data?.filter((f) => f.projectId === p.id)}
                        />
                      ))}
                    </ul>
                  </section>
                )
              );
            })
          )
        }
      </Loaded>
      {adding && (
        <ProjectForm
          onClose={() => setAdding(false)}
          onSave={async (input) => navigate(`/projects/${(await create.mutateAsync(input)).id}`)}
        />
      )}
    </div>
  );
}

function ProjectRow({
  project,
  features: loaded,
}: {
  project: Project;
  /** Undefined until they load. */
  features: FeatureSummary[] | undefined;
}) {
  const features = loaded ?? [];
  const yours = features.filter((f) => courtOf(f) === "you").length;
  const counts = STATES.map((state) => ({
    state,
    count: features.filter((f) => f.state === state).length,
  })).filter((c) => c.count > 0);

  return (
    <li>
      <Link
        to={`/projects/${project.id}`}
        className="grid gap-x-8 gap-y-3 px-5 py-4 outline-offset-[-3px] hover:bg-page lg:grid-cols-[1fr_18rem_10rem] lg:items-center"
      >
        <span className="min-w-0">
          <span className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-lg font-semibold">{project.name}</span>
            <span className="text-sm text-muted">{LABELS[project.aiLevel]}</span>
          </span>
          {project.goal && <span className="line-clamp-2 text-muted">{project.goal}</span>}
        </span>
        <span className="space-y-1.5">
          <Progress counts={counts} total={features.length} />
          <span className="block text-sm text-muted">
            {!loaded
              ? "Features haven't loaded"
              : counts.length === 0
                ? "No features yet"
                : counts.map((c) => `${c.count} ${LABELS[c.state].toLowerCase()}`).join(", ")}
          </span>
        </span>
        <span className="flex items-center gap-2 text-sm">
          {yours > 0 && (
            <>
              <CourtMark court="you" />
              <span className="font-semibold">{yours} in your court</span>
            </>
          )}
        </span>
      </Link>
    </li>
  );
}

const SHADES: Record<State, string> = {
  idea: "opacity-15 bg-court",
  planning: "opacity-30 bg-court",
  ready: "opacity-50 bg-court",
  building: "opacity-75 bg-court",
  checking: "bg-court",
  done: "bg-green",
};

/** Fills from the left with what's finished. The counts below say the same in words. */
function Progress({ counts, total }: { counts: { state: State; count: number }[]; total: number }) {
  return (
    <span className="flex h-2 gap-px overflow-hidden rounded-full bg-sunk" aria-hidden="true">
      {counts.toReversed().map((c) => (
        <span
          key={c.state}
          className={SHADES[c.state]}
          style={{ width: `${(c.count / total) * 100}%` }}
        />
      ))}
    </span>
  );
}
