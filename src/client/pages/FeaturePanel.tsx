import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import type { FeatureDetail } from "../../shared/model";
import { courtHelp, courtOf, passesPlanning, yourMove } from "../../shared/rules";
import {
  useAddChecklistItem,
  useAddNote,
  useFeature,
  useLinkDecision,
  useProject,
  useRemoveChecklistItem,
  useRespond,
  useUpdateChecklistItem,
  useUpdateFeature,
} from "../api";
import { CourtMark } from "../components/Court";
import { Hint } from "../components/Hint";
import {
  Button,
  Dialog,
  EditableText,
  ExternalLink,
  Field,
  inputClass,
  Loaded,
  Select,
  When,
} from "../components/ui";
import { priorityOptions, sizeOptions, stateOptions } from "../options";
import { inheritableLevels } from "./FeatureForm";

/** One feature, opened over the page it was chosen from. */
export function FeaturePanel() {
  const { featureId } = useParams();
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const query = useFeature(Number(featureId));
  const f = query.data;
  return (
    <Dialog
      side
      key={featureId}
      title={f ? `${f.number} ${f.title}` : "Feature"}
      onClose={() => {
        // Going back, when there's a list to go back to, keeps the browser's history tidy.
        if (state?.fromList) void navigate(-1);
        else void navigate({ pathname: "..", search }, { replace: true, preventScrollReset: true });
      }}
    >
      <Loaded query={query}>{(feature) => <Feature feature={feature} />}</Loaded>
    </Dialog>
  );
}

function Feature({ feature: f }: { feature: FeatureDetail }) {
  const update = useUpdateFeature(f.id);
  const save = update.mutateAsync;
  // Menus show the new choice right away instead of jumping back until it's saved.
  const shown = { ...f, ...(update.isPending ? update.variables : {}) };
  return (
    <>
      <YourMove feature={f} />
      <div className="grid grid-cols-2 gap-4">
        <Field label="State">
          <Select
            options={stateOptions}
            value={shown.state}
            onChange={(state) => update.mutate({ state })}
          />
        </Field>
        <Field label="AI level">
          <Select
            options={inheritableLevels(f.projectAiLevel)}
            value={shown.aiLevel ?? ""}
            onChange={(v) => update.mutate({ aiLevel: v || null })}
          />
        </Field>
        <Field label="Priority">
          <Select
            options={priorityOptions}
            value={shown.priority}
            onChange={(priority) => update.mutate({ priority })}
          />
        </Field>
        <Field label="Size">
          <Select
            options={sizeOptions}
            value={shown.size}
            onChange={(size) => update.mutate({ size })}
          />
        </Field>
      </div>
      <EditableText
        label="Description"
        value={f.description}
        placeholder="What is this, and why does it matter?"
        onSave={(description) => save({ description })}
      />
      <EditableText
        label="Done when"
        value={f.doneWhen}
        placeholder="How will you know it's finished?"
        onSave={(doneWhen) => save({ doneWhen })}
      />
      <Checklist feature={f} />
      <Decisions feature={f} />
      <EditableText
        label="Pull request"
        value={f.prUrl}
        placeholder={f.branch ? `Not opened yet. The branch is ${f.branch}.` : "Not opened yet."}
        multiline={false}
        onSave={(prUrl) => save({ prUrl })}
        display={
          <>
            <ExternalLink href={f.prUrl}>
              {f.prUrl.replace(/^https?:\/\/(www\.)?/, "")}
            </ExternalLink>
            {f.branch && <span className="block text-sm text-muted">Branch {f.branch}</span>}
          </>
        }
      />
      <Notes feature={f} />
      <section className="space-y-2">
        <h3>History</h3>
        <ol className="space-y-1.5 text-sm">
          {f.history.map((e) => (
            <li key={e.id} className="flex justify-between gap-4">
              <span className="wrap-anywhere">
                <span className="font-medium">{e.actor === "you" ? "You" : "Claude"}</span> {e.text}
              </span>
              <span className="text-muted">
                <When at={e.createdAt} />
              </span>
            </li>
          ))}
        </ol>
      </section>
      <div className="flex flex-wrap gap-4 border-t border-line pt-4">
        <EditTitle feature={f} />
        <Button look="quiet" onClick={() => update.mutate({ archived: !f.archivedAt })}>
          {f.archivedAt ? "Restore this feature" : "Archive this feature"}
        </Button>
      </div>
    </>
  );
}

/** Whose court it's in and, when it's yours, the buttons to hand it back. */
function YourMove({ feature: f }: { feature: FeatureDetail }) {
  const respond = useRespond(f.id);
  const addNote = useAddNote(f.id);
  const [note, setNote] = useState("");
  const court = courtOf(f);
  const move = yourMove(f);
  const answer = (value: "approve" | "send_back") =>
    respond.mutate({ answer: value, note, seen: f.updatedAt }, { onSuccess: () => setNote("") });
  const needsNote = (value: "approve" | "send_back") =>
    respond.isPending || (!!move?.noteFor.includes(value) && !note.trim());

  return (
    <section className="space-y-3 rounded-xl bg-page p-4" aria-label="Whose court">
      <div className="relative flex items-center gap-3">
        <CourtMark court={court} className="w-12" />
        <p className="text-lg font-semibold">
          {move?.text ??
            (f.archivedAt ? "Archived" : court === "claude" ? "In Claude's court" : "Done")}
        </p>
        <Hint label="How to change this">{courtHelp(f)}</Hint>
      </div>
      {f.ask && <p className="whitespace-pre-wrap wrap-anywhere">{f.ask}</p>}
      {/* Stays while there's something in it, even if the feature moves on in the meantime. */}
      {(move?.approve || note) && (
        <>
          <textarea
            aria-label="Note for Claude"
            placeholder={
              move?.noteFor.includes("approve")
                ? "Your answer"
                : move?.noteFor.length
                  ? "Note for Claude (needed to send it back)"
                  : "Note for Claude (optional)"
            }
            rows={2}
            data-unsaved={!!note.trim()}
            readOnly={respond.isPending || addNote.isPending}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={inputClass}
          />
          <div className="flex flex-wrap gap-2">
            {move?.approve ? (
              <Button
                look="primary"
                disabled={needsNote("approve")}
                onClick={() => answer("approve")}
              >
                {move.approve}
              </Button>
            ) : (
              <Button
                disabled={addNote.isPending || !note.trim()}
                onClick={() => addNote.mutate(note, { onSuccess: () => setNote("") })}
              >
                Save as a note
              </Button>
            )}
            {move?.sendBack && (
              <Button disabled={needsNote("send_back")} onClick={() => answer("send_back")}>
                {move.sendBack}
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function Checklist({ feature: f }: { feature: FeatureDetail }) {
  const add = useAddChecklistItem(f.id);
  const update = useUpdateChecklistItem();
  const remove = useRemoveChecklistItem();
  const pending = update.isPending ? update.variables : null;
  return (
    <section className="space-y-2">
      <h3>Checklist</h3>
      <ul className="space-y-1">
        {f.checklist.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-3">
            <label className="flex items-start gap-2.5 py-0.5">
              <input
                type="checkbox"
                checked={pending?.id === item.id ? !!pending.done : item.done}
                onChange={(e) => update.mutate({ id: item.id, done: e.target.checked })}
                className="mt-1 size-4 shrink-0 accent-court"
              />
              <span className={`wrap-anywhere ${item.done ? "text-muted line-through" : ""}`}>
                {item.text}
              </span>
            </label>
            <Button
              look="quiet"
              className="text-sm"
              aria-label={`Remove ${item.text}`}
              onClick={() => remove.mutate(item.id)}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <AddBox label="Checklist item" button="Add" onAdd={add.mutateAsync} />
    </section>
  );
}

function Decisions({ feature: f }: { feature: FeatureDetail }) {
  const update = useUpdateFeature(f.id);
  const link = useLinkDecision(f.id);
  const project = useProject(f.projectId);
  const others = (project.data?.decisions ?? []).filter(
    (d) => !f.decisions.some((linked) => linked.id === d.id),
  );
  const missing = f.decisions.length === 0 && !f.noDecisions;
  return (
    <section className="space-y-2">
      <h3>Design decisions</h3>
      {f.decisions.length > 0 && (
        <ul className="space-y-1">
          {f.decisions.map((d) => (
            <li key={d.id}>
              {d.number}. {d.url ? <ExternalLink href={d.url}>{d.title}</ExternalLink> : d.title}
              {d.status === "superseded" && <span className="text-muted"> (superseded)</span>}
            </li>
          ))}
        </ul>
      )}
      {f.decisions.length === 0 && (
        <label className="flex items-start gap-2.5">
          <input
            type="checkbox"
            checked={update.isPending ? !!update.variables.noDecisions : f.noDecisions}
            onChange={(e) => update.mutate({ noDecisions: e.target.checked })}
            className="mt-1 size-4 shrink-0 accent-court"
          />
          No significant decisions
        </label>
      )}
      {missing && passesPlanning("planning", f.state) && (
        <p className="text-alert">This got past planning without its decisions being recorded.</p>
      )}
      {others.length > 0 && (
        <Select
          aria-label="Link a decision"
          options={[
            { value: "", label: "Link a decision" },
            ...others.map((d) => ({ value: String(d.number), label: `${d.number}. ${d.title}` })),
          ]}
          value=""
          onChange={(v) => v && link.mutate(Number(v))}
        />
      )}
    </section>
  );
}

function Notes({ feature: f }: { feature: FeatureDetail }) {
  const add = useAddNote(f.id);
  return (
    <section className="space-y-3">
      <h3>Notes</h3>
      <AddBox label="Note" button="Add note" multiline onAdd={add.mutateAsync} />
      <ul className="space-y-3">
        {f.notes.map((n) => (
          <li key={n.id} className="border-l-4 border-line pl-3">
            <p className="text-sm text-muted">
              <span className="font-medium text-ink">{n.author === "you" ? "You" : "Claude"}</span>{" "}
              <When at={n.createdAt} />
            </p>
            <p className="max-w-prose whitespace-pre-wrap wrap-anywhere">{n.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AddBox({
  label,
  button,
  multiline = false,
  onAdd,
}: {
  label: string;
  button: string;
  multiline?: boolean;
  onAdd: (text: string) => Promise<unknown>;
}) {
  const [text, setText] = useState("");

  function submit() {
    // Clears right away, so the next one can be typed while this saves.
    setText("");
    onAdd(text).catch(() => {
      // The error toast explains it. Put the text back so nothing is lost.
      setText((typed) => (typed ? `${text} ${typed}` : text));
    });
  }

  const shared = {
    "aria-label": label,
    placeholder: label,
    "data-unsaved": !!text.trim(),
    value: text,
    onChange: (e: { target: { value: string } }) => setText(e.target.value),
    className: inputClass,
  };
  return (
    <form
      className="flex items-start gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {multiline ? <textarea rows={2} {...shared} /> : <input {...shared} />}
      <Button type="submit" className="shrink-0" disabled={!text.trim()}>
        {button}
      </Button>
    </form>
  );
}

function EditTitle({ feature: f }: { feature: FeatureDetail }) {
  const update = useUpdateFeature(f.id);
  const [title, setTitle] = useState<string | null>(null);
  if (title === null) {
    return (
      <Button look="quiet" onClick={() => setTitle(f.title)}>
        Rename this feature
      </Button>
    );
  }
  return (
    <form
      className="flex w-full gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        update.mutate({ title }, { onSuccess: () => setTitle(null) });
      }}
    >
      <input
        aria-label="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        data-unsaved={title !== f.title}
        required
        className={inputClass}
      />
      <Button look="primary" type="submit" disabled={update.isPending}>
        Rename
      </Button>
    </form>
  );
}
