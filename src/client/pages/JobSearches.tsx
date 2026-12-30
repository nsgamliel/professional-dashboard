import { useState } from "react";
import { Link } from "react-router";
import type { JobSearch, JobSearchSummary } from "../../shared/model";
import { useJobSearches, useStartJobSearch, useUpdateJobSearch } from "../api";
import { Button, Dialog, Empty, Field, inputClass, Loaded } from "../components/ui";

/** Every job search, with the active one first. */
export function JobSearches() {
  const [form, setForm] = useState<"new" | JobSearch | null>(null);
  const start = useStartJobSearch();
  const update = useUpdateJobSearch();
  return (
    <Loaded query={useJobSearches()}>
      {(searches) => {
        const active = searches.find((s) => s.active);
        return (
          <div className="space-y-6">
            {searches.length === 0 ? (
              <Empty title="No job searches yet">
                Start one to see it on the home page. Applications you add while it's active join
                it.
              </Empty>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                {searches.map((s) => (
                  <Row
                    key={s.id}
                    search={s}
                    disabled={update.isPending}
                    onRename={() => setForm(s)}
                    onChange={() => update.mutate({ id: s.id, active: !s.active })}
                  />
                ))}
              </ul>
            )}
            <Button onClick={() => setForm("new")}>Start a job search</Button>
            {form && (
              <SearchForm
                search={form === "new" ? undefined : form}
                ending={form === "new" ? active : undefined}
                onClose={() => setForm(null)}
                onSave={(name) =>
                  form === "new"
                    ? start.mutateAsync({ name })
                    : update.mutateAsync({ id: form.id, name })
                }
              />
            )}
          </div>
        );
      }}
    </Loaded>
  );
}

function Row({
  search: s,
  disabled,
  onRename,
  onChange,
}: {
  search: JobSearchSummary;
  disabled: boolean;
  onRename: () => void;
  onChange: () => void;
}) {
  return (
    <li
      aria-label={s.name}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3.5"
    >
      <div className="min-w-0">
        <p className="font-medium wrap-anywhere">{s.name}</p>
        <p className="text-sm text-muted">
          {s.active ? <span className="font-semibold text-green">Active</span> : "Ended"},{" "}
          <Link
            to={`/applications/open?search=${s.id}`}
            className="text-court underline-offset-4 hover:underline"
          >
            {s.applications} {s.applications === 1 ? "application" : "applications"}
          </Link>
        </p>
      </div>
      <div className="flex gap-4">
        <Button look="quiet" aria-label={`Rename ${s.name}`} onClick={onRename}>
          Rename
        </Button>
        <Button
          look="quiet"
          disabled={disabled}
          aria-label={s.active ? `End ${s.name}` : `Make ${s.name} active`}
          onClick={onChange}
        >
          {s.active ? "End" : "Make active"}
        </Button>
      </div>
    </li>
  );
}

function SearchForm({
  search,
  ending,
  onSave,
  onClose,
}: {
  search?: JobSearch;
  /** The active search that starting this one ends. */
  ending?: JobSearch;
  onSave: (name: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const before = search?.name ?? "";
  const [name, setName] = useState(before);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog title={search ? "Rename job search" : "Start a job search"} onClose={onClose}>
      <form
        className="space-y-4"
        data-unsaved={name !== before}
        onSubmit={(e) => {
          e.preventDefault();
          setSaving(true);
          // The error toast explains a failure. The name stays so nothing is lost.
          onSave(name).then(onClose, () => setSaving(false));
        }}
      >
        <Field label="Name">
          <input
            required
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </Field>
        {ending && (
          <p className="text-muted">
            This ends {ending.name}. Its applications stay, and you can make it active again.
          </p>
        )}
        <Button look="primary" type="submit" disabled={saving || !name.trim()}>
          {search ? "Save" : "Start"}
        </Button>
      </form>
    </Dialog>
  );
}
