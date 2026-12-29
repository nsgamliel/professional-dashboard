import { useState } from "react";
import { Link, Outlet, useOutletContext, useParams } from "react-router";
import { type FeatureSummary, LABELS, type ProjectDetail, STATES } from "../../shared/model";
import { useProject, useUpdateProject } from "../api";
import { CourtLine } from "../components/Court";
import { Tabs } from "../components/Tabs";
import { Button, ExternalLink, Loaded } from "../components/ui";
import { byPriority } from "../sorting";
import { FeatureForm } from "./FeatureForm";
import { ProjectForm } from "./ProjectForm";

export function ProjectPage() {
  const id = Number(useParams().projectId);
  return <Loaded query={useProject(id)}>{(project) => <Project project={project} />}</Loaded>;
}

function Project({ project }: { project: ProjectDetail }) {
  const update = useUpdateProject(project.id);
  const [dialog, setDialog] = useState<"edit" | "feature" | null>(null);
  const close = () => setDialog(null);

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <Link to="/projects" className="text-court underline-offset-4 hover:underline">
          All projects
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="text-3xl wrap-anywhere">{project.name}</h1>
          <div className="flex gap-2">
            <Button onClick={() => setDialog("edit")}>Edit project</Button>
            <Button look="primary" onClick={() => setDialog("feature")}>
              New feature
            </Button>
          </div>
        </div>
        {project.goal && <p className="max-w-prose text-muted">{project.goal}</p>}
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <Fact name="AI level">{LABELS[project.aiLevel]}</Fact>
          <Fact name="Status">{LABELS[project.status]}</Fact>
          {project.repoUrl && (
            <Fact name="Repo">
              <ExternalLink href={project.repoUrl}>
                {project.repoUrl.replace(/^https?:\/\/(www\.)?/, "")}
              </ExternalLink>
            </Fact>
          )}
        </dl>
      </header>
      <Tabs
        label={project.name}
        tabs={[
          { to: `/projects/${project.id}/board`, label: "Board" },
          {
            to: `/projects/${project.id}/decisions`,
            label: `Decisions ${project.decisions.length}`,
          },
          { to: `/projects/${project.id}/history`, label: "History" },
        ]}
      />
      {dialog === "edit" && (
        <ProjectForm
          project={project}
          onClose={close}
          onSave={(input) => update.mutateAsync(input)}
        />
      )}
      {dialog === "feature" && <FeatureForm project={project} onClose={close} />}
      <Outlet context={project} />
    </div>
  );
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <dt className="text-muted">{name}</dt>
      <dd className="font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}

/** The project already loaded by the page around this one. */
export const useCurrentProject = () => useOutletContext<ProjectDetail>();

export function Board() {
  const { features, archived } = useCurrentProject();
  return (
    <div className="space-y-6">
      <div className="grid gap-x-4 gap-y-6 lg:auto-cols-[minmax(10rem,1fr)] lg:grid-flow-col lg:gap-x-3 lg:overflow-x-auto lg:pb-4">
        {STATES.map((state) => {
          const here = features.filter((f) => f.state === state).sort(byPriority);
          // Newest first once finished, since that's what you'd come back to look at.
          if (state === "done") here.sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));
          return (
            <section
              key={state}
              aria-label={LABELS[state]}
              className={`space-y-2 ${here.length === 0 ? "max-lg:hidden" : ""}`}
            >
              <h2 className="flex items-baseline gap-2 border-b-2 border-court pb-1.5">
                {LABELS[state]} <span className="font-normal text-muted">{here.length}</span>
              </h2>
              <ul className="space-y-2">
                {here.map((f) => (
                  <li key={f.id}>
                    <FeatureCard feature={f} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {archived.length > 0 && (
        <details>
          <summary className="cursor-pointer text-muted">{archived.length} archived</summary>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {archived.map((f) => (
              <li key={f.id}>
                <FeatureCard feature={f} />
              </li>
            ))}
          </ul>
        </details>
      )}
      <Outlet />
    </div>
  );
}

function FeatureCard({ feature: f }: { feature: FeatureSummary }) {
  const details = [
    f.suggested && "Suggested by Claude",
    f.priority === "high" && "High priority",
    f.aiLevel && f.aiLevel !== f.projectAiLevel && LABELS[f.aiLevel],
    f.checklistTotal > 0 && `${f.checklistDone} of ${f.checklistTotal} checked`,
  ].filter(Boolean);
  return (
    <Link
      to={`features/${f.id}`}
      state={{ fromList: true }}
      preventScrollReset
      className="block space-y-2 rounded-md border border-line bg-surface p-3 hover:border-court"
    >
      <span className="block leading-snug font-medium wrap-anywhere">
        <span className="text-muted">{f.number}</span> {f.title}
      </span>
      {f.state !== "done" && <CourtLine feature={f} />}
      {details.length > 0 && <span className="block text-sm text-muted">{details.join(", ")}</span>}
    </Link>
  );
}
