import { useState } from "react";
import type { Project, ProjectInput } from "../../shared/model";
import { Button, Dialog, Field, inputClass, Select } from "../components/ui";
import { levelOptions, statusOptions } from "../options";

export function ProjectForm({
  project,
  onSave,
  onClose,
}: {
  project?: Project;
  onSave: (input: ProjectInput) => Promise<unknown>;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    name: project?.name ?? "",
    goal: project?.goal ?? "",
    status: project?.status ?? ("active" as const),
    aiLevel: project?.aiLevel ?? ("review" as const),
    repoUrl: project?.repoUrl ?? "",
  });
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  return (
    <Dialog title={project ? "Edit project" : "New project"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setSaving(true);
          onSave(form)
            .then(onClose)
            .catch(() => setSaving(false));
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
