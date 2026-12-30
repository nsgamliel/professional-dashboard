import { useState } from "react";
import { useNavigate } from "react-router";
import { isClosed } from "../../shared/applications";
import type { ApplicationInput } from "../../shared/model";
import { useCreateApplication } from "../api";
import { Button, Dialog, Field, inputClass, Select } from "../components/ui";
import { applicationStateOptions } from "../options";

const TEXT_FIELDS = [
  { name: "company", label: "Company" },
  { name: "role", label: "Role" },
  { name: "location", label: "Location" },
  { name: "salary", label: "Salary" },
  { name: "url", label: "Link" },
] as const;

export function ApplicationForm({ onClose }: { onClose: () => void }) {
  const create = useCreateApplication();
  const navigate = useNavigate();
  const [form, setForm] = useState<Required<ApplicationInput>>({
    company: "",
    role: "",
    location: "",
    salary: "",
    url: "",
    state: "lead",
  });
  const identified = [form.company, form.role, form.url].some((s) => s.trim());

  return (
    <Dialog title="New application" onClose={onClose}>
      <form
        className="space-y-4"
        data-unsaved={TEXT_FIELDS.some(({ name }) => form[name].trim())}
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate(form, {
            onSuccess: ({ id, state }) => {
              onClose();
              void navigate(`/applications/${isClosed(state) ? "closed" : "open"}/${id}`);
            },
          });
        }}
      >
        {TEXT_FIELDS.map(({ name, label }) => (
          <Field key={name} label={label}>
            <input
              value={form[name]}
              maxLength={name === "url" ? 2000 : 200}
              inputMode={name === "url" ? "url" : undefined}
              placeholder={name === "url" ? "https://" : undefined}
              onChange={(e) => setForm({ ...form, [name]: e.target.value })}
              className={inputClass}
            />
          </Field>
        ))}
        <Field label="State">
          <Select
            options={applicationStateOptions}
            value={form.state}
            onChange={(state) => setForm({ ...form, state })}
          />
        </Field>
        <Button look="primary" type="submit" disabled={create.isPending || !identified}>
          Add application
        </Button>
        {!identified && (
          <p className="text-sm text-muted">Add at least a company, a role or a link.</p>
        )}
      </form>
    </Dialog>
  );
}
