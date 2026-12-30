import { useParams } from "react-router";
import { applicationName } from "../../shared/applications";
import type { ApplicationDetail } from "../../shared/model";
import {
  useAddApplicationNote,
  useApplication,
  useJobSearches,
  useUpdateApplication,
} from "../api";
import { CourtMark } from "../components/Court";
import { History, Notes } from "../components/Notes";
import {
  Button,
  Dialog,
  EditableText,
  ExternalLink,
  Field,
  Loaded,
  Select,
} from "../components/ui";
import { applicationStateOptions } from "../options";
import { useClosePanel } from "../useClosePanel";

/** One application, opened over the list it was chosen from. */
export function ApplicationPanel() {
  const { applicationId } = useParams();
  const close = useClosePanel();
  const query = useApplication(Number(applicationId));
  return (
    <Dialog
      side
      key={applicationId}
      title={query.data ? applicationName(query.data) : "Application"}
      onClose={close}
    >
      <Loaded query={query}>{(a) => <Details application={a} />}</Loaded>
    </Dialog>
  );
}

const TEXT_FIELDS = [
  { name: "company", label: "Company" },
  { name: "role", label: "Role" },
  { name: "location", label: "Location" },
  { name: "salary", label: "Salary" },
] as const;

function Details({ application: a }: { application: ApplicationDetail }) {
  const update = useUpdateApplication(a.id);
  const addNote = useAddApplicationNote(a.id);
  const searches = useJobSearches().data ?? [];
  const save = update.mutateAsync;
  // Shows the new choice right away instead of jumping back until it's saved.
  const shown = { ...a, ...(update.isPending ? update.variables : {}) };
  return (
    <>
      {a.archivedAt && <p className="font-medium">Archived</p>}
      <div className="grid items-end gap-4 sm:grid-cols-2">
        <Field label="State">
          <Select
            options={applicationStateOptions}
            value={shown.state}
            onChange={(state) => update.mutate({ state })}
          />
        </Field>
        {a.state === "in_progress" && shown.state === "in_progress" && (
          <label className="flex min-h-10 items-center gap-2.5 font-medium">
            <input
              type="checkbox"
              role="switch"
              checked={shown.needsMe}
              onChange={(e) => update.mutate({ needsMe: e.target.checked })}
              className="size-4 shrink-0 accent-court"
            />
            Needs me
            {shown.needsMe && <CourtMark court="you" />}
          </label>
        )}
      </div>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {TEXT_FIELDS.map(({ name, label }) => (
          <EditableText
            key={name}
            label={label}
            value={a[name]}
            placeholder="Not known"
            multiline={false}
            heading={false}
            onSave={(value) => save({ [name]: value })}
          />
        ))}
      </div>
      <EditableText
        label="Link"
        value={a.url}
        placeholder="No link"
        multiline={false}
        heading={false}
        onSave={(url) => save({ url })}
        display={
          <ExternalLink href={a.url}>{a.url.replace(/^https?:\/\/(www\.)?/i, "")}</ExternalLink>
        }
      />
      {searches.length > 0 && (
        <Field label="Job search">
          <Select
            options={[
              { value: "", label: "None" },
              ...searches.map((s) => ({ value: String(s.id), label: s.name })),
            ]}
            value={String(shown.searchId ?? "")}
            onChange={(id) => update.mutate({ searchId: id ? Number(id) : null })}
          />
        </Field>
      )}
      <Notes notes={a.notes} onAdd={addNote.mutateAsync} />
      <History events={a.history} />
      <div className="border-t border-line pt-4">
        <Button
          look="quiet"
          disabled={update.isPending}
          onClick={() => update.mutate({ archived: !a.archivedAt })}
        >
          {a.archivedAt ? "Restore this application" : "Archive this application"}
        </Button>
      </div>
    </>
  );
}
