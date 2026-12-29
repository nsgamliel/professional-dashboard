import { useState } from "react";
import type { Project, ProjectInput, ProjectPatch } from "../../shared/model";
import { Button, Dialog, Field, inputClass, Select } from "../components/ui";
import { levelOptions, statusOptions } from "../options";

function changesTo<T extends object>(before: T, after: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(after).filter(([key, value]) => value !== before[key as keyof T]),
  ) as Partial<T>;
}

type Props = { onClose: () => void } & (
  | { project?: undefined; onSave: (input: ProjectInput) => Promise<unknown> }
  | { project: Project; onSave: (patch: ProjectPatch) => Promise<unknown> }
);

export function ProjectForm({ project, onSave, onClose }: Props) {
  const [initial] = useState({
    name: project?.name ?? "",
    goal: project?.goal ?? "",
    status: project?.status ?? ("active" as const),
    aiLevel: project?.aiLevel ?? ("review" as const),
    repoUrl: project?.repoUrl ?? "",
  });
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  return (
    <Dialog title={project ? "Edit project" : "New project"} onClose={onClose}>
      <form
        className="space-y-4"
        data-unsaved={Object.keys(changesTo(initial, form)).length > 0}
        onSubmit={(e) => {
          e.preventDefault();
          setSaving(true);
          // Only what you changed, so newer edits to other fields survive.
          const saved = project ? onSave(changesTo(initial, form)) : onSave(form);
          saved.then(onClose).catch(() => setSaving(false));
        }}
      >
        <Field label="Name">
          <input
            required
            value={form.name}
            onChange={(e) => set({ name: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Goal">
          <textarea
            rows={3}
            value={form.goal}
            onChange={(e) => set({ goal: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field
          label="AI level"
          hint="Every feature uses this unless you change it for that feature."
        >
          <Select
            options={levelOptions}
            value={form.aiLevel}
            onChange={(aiLevel) => set({ aiLevel: aiLevel as typeof form.aiLevel })}
          />
        </Field>
        <Field label="Status">
          <Select
            options={statusOptions}
            value={form.status}
            onChange={(status) => set({ status: status as typeof form.status })}
          />
        </Field>
        <Field label="Repo link">
          <input
            type="url"
            placeholder="https://github.com/…"
            value={form.repoUrl}
            onChange={(e) => set({ repoUrl: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Button look="primary" type="submit" disabled={saving}>
          {project ? "Save changes" : "Create project"}
        </Button>
      </form>
    </Dialog>
  );
}
