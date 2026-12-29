import { useState } from "react";
import { useNavigate } from "react-router";
import type { AiLevel, FeatureInput, ProjectDetail } from "../../shared/model";
import { LABELS } from "../../shared/model";
import { useCreateFeature } from "../api";
import { Button, Dialog, Field, inputClass, Select } from "../components/ui";
import { levelOptions, priorityOptions, sizeOptions, stateOptions } from "../options";

export function FeatureForm({ project, onClose }: { project: ProjectDetail; onClose: () => void }) {
  const create = useCreateFeature(project.id);
  const navigate = useNavigate();
  const [form, setForm] = useState<Required<Omit<FeatureInput, "checklist">>>({
    title: "",
    description: "",
    doneWhen: "",
    state: "idea",
    aiLevel: null,
    priority: "medium",
    size: "medium",
  });
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  return (
    <Dialog title="New feature" onClose={onClose}>
      <form
        className="space-y-4"
        data-unsaved={!!(form.title || form.description || form.doneWhen)}
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate(form, {
            onSuccess: (f) => {
              onClose();
              void navigate(`/projects/${project.id}/features/${f.id}`);
            },
          });
        }}
      >
        <Field label="Title">
          <input
            required
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Description">
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Done when">
          <textarea
            rows={2}
            value={form.doneWhen}
            onChange={(e) => set({ doneWhen: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="AI level">
          <Select
            options={inheritableLevels(project.aiLevel)}
            value={form.aiLevel ?? ""}
            onChange={(v) => set({ aiLevel: v || null })}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="State">
            <Select
              options={stateOptions}
              value={form.state!}
              onChange={(state) => set({ state })}
            />
          </Field>
          <Field label="Priority">
            <Select
              options={priorityOptions}
              value={form.priority!}
              onChange={(priority) => set({ priority })}
            />
          </Field>
          <Field label="Size">
            <Select options={sizeOptions} value={form.size!} onChange={(size) => set({ size })} />
          </Field>
        </div>
        <Button look="primary" type="submit" disabled={create.isPending}>
          Add feature
        </Button>
      </form>
    </Dialog>
  );
}

export function inheritableLevels(projectLevel: AiLevel) {
  return [
    { value: "" as const, label: `Same as the project (${LABELS[projectLevel]})` },
    ...levelOptions,
  ];
}
