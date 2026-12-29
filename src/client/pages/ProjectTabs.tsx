import { useState } from "react";
import { Link, Outlet } from "react-router";
import type { DecisionInput, DecisionWithFeatures } from "../../shared/model";
import { useRecordDecision } from "../api";
import { ActivityList } from "../components/ActivityList";
import { Button, Dialog, Empty, ExternalLink, Field, inputClass, Select } from "../components/ui";
import { useCurrentProject } from "./ProjectPage";

export function ProjectHistory() {
  return (
    <>
      <ActivityList projectId={useCurrentProject().id} />
      <Outlet />
    </>
  );
}

export function Decisions() {
  const { id, decisions } = useCurrentProject();
  const [adding, setAdding] = useState(false);
  return (
    <div className="max-w-3xl space-y-6">
      {decisions.length === 0 ? (
        <Empty title="No decisions recorded">
          Record the choices that would be costly to change or that someone might question later.
        </Empty>
      ) : (
        <ol className="space-y-5">
          {decisions.map((d) => (
            <DecisionItem key={d.id} decision={d} all={decisions} />
          ))}
        </ol>
      )}
      <Button onClick={() => setAdding(true)}>Record a decision</Button>
      {adding && (
        <DecisionForm projectId={id} decisions={decisions} onClose={() => setAdding(false)} />
      )}
      <Outlet />
    </div>
  );
}

function DecisionItem({
  decision: d,
  all,
}: {
  decision: DecisionWithFeatures;
  all: DecisionWithFeatures[];
}) {
  const replacement = all.find((other) => other.id === d.supersededById);
  return (
    <li className="grid grid-cols-[2rem_1fr] gap-x-2">
      <span className="text-muted">{d.number}</span>
      <div className="space-y-1">
        <h2 className={replacement ? "text-muted line-through" : ""}>
          {d.url ? <ExternalLink href={d.url}>{d.title}</ExternalLink> : d.title}
        </h2>
        {replacement && (
          <p>
            Superseded by {replacement.number}, {replacement.title}
          </p>
        )}
        {d.summary && <p className="max-w-prose whitespace-pre-wrap wrap-anywhere">{d.summary}</p>}
        <p className="text-sm text-muted">
          Decided {plainDate(d.decidedOn)}
          {d.reconstructed && ", written down later"}
        </p>
        {d.features.length > 0 && (
          <ul className="flex flex-wrap gap-x-4 text-sm">
            {d.features.map((f) => (
              <li key={f.id}>
                <Link
                  to={`features/${f.id}`}
                  state={{ fromList: true }}
                  preventScrollReset
                  className="text-court underline-offset-4 hover:underline"
                >
                  {f.number} {f.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/** Dates without a time are read as local, or they'd show the day before in the US. */
const plainDate = (day: string) =>
  new Date(`${day}T00:00`).toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

const today = () => new Date().toLocaleDateString("en-CA");

function DecisionForm({
  projectId,
  decisions,
  onClose,
}: {
  projectId: number;
  decisions: DecisionWithFeatures[];
  onClose: () => void;
}) {
  const record = useRecordDecision(projectId);
  const [form, setForm] = useState<DecisionInput>(() => ({
    title: "",
    summary: "",
    url: "",
    decidedOn: today(),
    reconstructed: false,
  }));
  const set = (patch: Partial<DecisionInput>) => setForm({ ...form, ...patch });
  return (
    <Dialog title="Record a decision" onClose={onClose}>
      <form
        className="space-y-4"
        data-unsaved={!!(form.title || form.summary || form.url)}
        onSubmit={(e) => {
          e.preventDefault();
          record.mutate(form, { onSuccess: onClose });
        }}
      >
        <Field label="Decision">
          <input
            required
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Why, and what else was considered">
          <textarea
            rows={4}
            value={form.summary}
            onChange={(e) => set({ summary: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Link to the full record">
          <input
            type="url"
            value={form.url}
            onChange={(e) => set({ url: e.target.value })}
            className={inputClass}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Decided on">
            <input
              type="date"
              required
              value={form.decidedOn}
              onChange={(e) => set({ decidedOn: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="Replaces">
            <Select
              options={[
                { value: "", label: "Nothing" },
                ...decisions
                  .filter((d) => d.status !== "superseded")
                  .map((d) => ({ value: String(d.number), label: `${d.number}. ${d.title}` })),
              ]}
              value={form.supersedes ? String(form.supersedes) : ""}
              onChange={(v) => set({ supersedes: v ? Number(v) : undefined })}
            />
          </Field>
        </div>
        <label className="flex items-start gap-2.5">
          <input
            type="checkbox"
            checked={form.reconstructed}
            onChange={(e) => set({ reconstructed: e.target.checked })}
            className="mt-1 size-4 accent-court"
          />
          Written down long after it was decided
        </label>
        <Button look="primary" type="submit" disabled={record.isPending}>
          Record decision
        </Button>
      </form>
    </Dialog>
  );
}
