import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { isClosed } from "../../shared/applications";
import { useCreateApplication } from "../api";
import { Button, Dialog, Field, inputClass, Select } from "../components/ui";
import { applicationStateOptions } from "../options";
import { useClosePanel } from "../useClosePanel";
import { useJobForm } from "../useJobForm";

const TEXT_FIELDS = [
  { name: "company", label: "Company" },
  { name: "role", label: "Role" },
  { name: "location", label: "Location" },
  { name: "salary", label: "Salary" },
] as const;

const LOOKUP_STATUS = {
  looking: "Looking up this job",
  found: "Filled in from the link. Correct anything that's wrong.",
  nothing: "This link didn't give any details. Type what you know.",
};

/** Has its own address, so the browser's Back button closes it from either tab. */
export function ApplicationForm() {
  const close = useClosePanel();
  const { state: from } = useLocation();
  const create = useCreateApplication();
  const navigate = useNavigate();
  const { form, change, status, lookUp, finished } = useJobForm();
  const [adding, setAdding] = useState(false);
  const typed = [form.url, ...TEXT_FIELDS.map(({ name }) => form[name])];
  const identified = [form.company, form.role, form.url].some((s) => s.trim());

  async function add() {
    setAdding(true);
    try {
      const application = await finished();
      if (!application) return;
      const { id, state } = await create.mutateAsync(application);
      void navigate(`/applications/${isClosed(state) ? "closed" : "open"}/${id}`, {
        replace: true,
        state: from,
      });
    } catch {
      // The error toast explains it. What was typed stays.
    } finally {
      setAdding(false);
    }
  }

  return (
    <Dialog title="New application" onClose={close}>
      <form
        data-unsaved={typed.some((s) => s.trim())}
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <fieldset disabled={adding} className="space-y-4">
          <div className="space-y-1">
            <Field label="Link">
              <input
                value={form.url}
                maxLength={2000}
                inputMode="url"
                placeholder="https://"
                onChange={(e) => {
                  change({ url: e.target.value });
                  const { inputType } = e.nativeEvent as InputEvent;
                  if (inputType === "insertFromPaste") void lookUp();
                }}
                onBlur={() => void lookUp()}
                className={inputClass}
              />
            </Field>
            <p role="status" className="min-h-5 text-sm text-muted">
              {status ? LOOKUP_STATUS[status] : "Paste a link to fill in the rest."}
            </p>
          </div>
          {TEXT_FIELDS.map(({ name, label }) => (
            <Field key={name} label={label}>
              <input
                value={form[name]}
                maxLength={200}
                onChange={(e) => change({ [name]: e.target.value })}
                className={inputClass}
              />
            </Field>
          ))}
          <Field label="State">
            <Select
              options={applicationStateOptions}
              value={form.state}
              onChange={(state) => change({ state })}
            />
          </Field>
          <Button look="primary" type="submit" disabled={!identified}>
            {adding ? "Adding" : "Add application"}
          </Button>
          {!identified && (
            <p className="text-sm text-muted">Add at least a company, a role or a link.</p>
          )}
        </fieldset>
      </form>
    </Dialog>
  );
}
