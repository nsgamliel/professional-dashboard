import { useState } from "react";
import type { HistoryEvent, Note } from "../../shared/model";
import { Button, inputClass, When } from "./ui";

/** Dated notes, newest first, with a box to add one. */
export function Notes({
  notes,
  onAdd,
}: {
  notes: Pick<Note, "id" | "author" | "body" | "createdAt">[];
  onAdd: (body: string) => Promise<unknown>;
}) {
  return (
    <section className="space-y-3">
      <h3>Notes</h3>
      <AddBox label="Note" button="Add note" multiline onAdd={onAdd} />
      <ul className="space-y-3">
        {notes.map((n) => (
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

export function History({ events }: { events: HistoryEvent[] }) {
  return (
    <section className="space-y-2">
      <h3>History</h3>
      <ol className="space-y-1.5 text-sm">
        {events.map((e) => (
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
  );
}

export function AddBox({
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
