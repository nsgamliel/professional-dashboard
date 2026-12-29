import { type ReactNode, useState } from "react";
import { Link, useLocation } from "react-router";
import { dayAfter } from "../../shared/hitList";
import type { ListItem, ListItemPatch } from "../../shared/model";
import { courtOf, yourMove } from "../../shared/rules";
import { useFeatures, useUpdateListItem } from "../api";
import { categoryOptions } from "../options";
import { useToday } from "../today";
import { showUndo } from "./Toast";
import { Button, Field, inputClass, Select } from "./ui";

/** The error message already explains a change that failed. */
const shownAlready = () => {};

/** One thing on the hit list. The surrounding page needs a `features/:featureId` route. */
export function ListRow({
  item,
  handle,
  note,
  actions,
}: {
  item: ListItem;
  handle?: ReactNode;
  note?: ReactNode;
  /** For items that aren't on a list any more. They disappear when checked, so that can be undone. */
  actions?: ReactNode;
}) {
  const update = useUpdateListItem();
  const [editing, setEditing] = useState(false);
  // Shown right away, and until the change has been saved and loaded again.
  const [checking, setChecking] = useState<boolean | null>(null);
  const done = checking ?? !!item.doneAt;

  function check(next: boolean) {
    setChecking(next);
    const saved = update.mutateAsync({ id: item.id, done: next }).finally(() => setChecking(null));
    if (actions) offerUndo(saved, `Checked off "${item.text}"`, { done: false });
    else saved.catch(shownAlready);
  }

  /** The row is gone by the time this runs, so it can't rely on the component still being there. */
  function offerUndo(saved: Promise<unknown>, text: string, undo: ListItemPatch) {
    saved
      .then(() => showUndo(text, () => update.mutate({ id: item.id, ...undo })))
      .catch(shownAlready);
  }

  if (editing) {
    return (
      <EditItem
        item={item}
        onClose={() => setEditing(false)}
        onDelete={() => {
          const saved = update.mutateAsync({ id: item.id, deleted: true });
          offerUndo(saved, `Deleted "${item.text}"`, { deleted: false });
        }}
      />
    );
  }
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      {handle}
      <div
        className={`flex min-w-0 grow items-start gap-x-6 gap-y-2 ${actions ? "max-sm:flex-col" : ""}`}
      >
        <div className="min-w-0 grow">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={done}
              onChange={(e) => check(e.target.checked)}
              className="mt-1 size-4 shrink-0 accent-green"
            />
            <span className={`wrap-anywhere ${done ? "text-muted line-through" : ""}`}>
              {item.text}
            </span>
          </label>
          <div className="pl-7 text-sm text-muted">
            {note}
            <LinkedFeature item={item} />
          </div>
        </div>
        <div className={`flex shrink-0 items-center gap-4 ${actions ? "max-sm:pl-7" : ""}`}>
          {actions}
          <Button
            look="quiet"
            className="text-sm"
            aria-label={`Edit ${item.text}`}
            onClick={() => setEditing(true)}
          >
            Edit
          </Button>
        </div>
      </div>
    </div>
  );
}

function LinkedFeature({ item }: { item: ListItem }) {
  // Keeps the day being planned, which is in the address.
  const { search } = useLocation();
  const feature = (useFeatures().data ?? []).find((f) => f.id === item.featureId);
  if (!feature) return null;
  const move = yourMove(feature);
  const needs = move?.text ?? (courtOf(feature) === "claude" ? "In Claude's court" : "Done");
  return (
    <span className="block">
      <Link
        to={{ pathname: `features/${feature.id}`, search }}
        state={{ fromList: true }}
        preventScrollReset
        className="font-medium text-court underline-offset-4 hover:underline"
      >
        {feature.projectName} {feature.number}
      </Link>
      <span className="block">{needs}</span>
    </span>
  );
}

function EditItem({
  item,
  onClose,
  onDelete,
}: {
  item: ListItem;
  onClose: () => void;
  onDelete: () => void;
}) {
  const update = useUpdateListItem();
  const today = useToday();
  const [text, setText] = useState(item.text);
  const [category, setCategory] = useState(item.category);
  const tomorrow = dayAfter(today);
  const onList = !item.later && item.day >= today;
  const now = onList ? (item.day === today ? today : tomorrow) : "";
  const [day, setDay] = useState(now);

  return (
    <form
      className="space-y-4 bg-page p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const moved = day !== now && day !== "";
        update.mutate(
          { id: item.id, text, category, ...(moved && { day }) },
          { onSuccess: onClose },
        );
      }}
    >
      <Field label="What">
        <input
          autoFocus
          required
          maxLength={200}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={inputClass}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category">
          <Select options={categoryOptions} value={category} onChange={setCategory} />
        </Field>
        <Field label="List">
          <Select
            options={[
              ...(onList ? [] : [{ value: "", label: "Not on a list" }]),
              { value: today, label: "Today" },
              { value: tomorrow, label: "Tomorrow" },
            ]}
            value={day}
            onChange={setDay}
          />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button look="primary" type="submit" disabled={update.isPending || !text.trim()}>
          Save
        </Button>
        <Button onClick={onClose}>Cancel</Button>
        <Button look="quiet" className="ml-auto" onClick={onDelete}>
          Delete
        </Button>
      </div>
    </form>
  );
}
