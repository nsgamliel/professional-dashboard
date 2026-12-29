import { useState } from "react";
import type { Category, FeatureSummary, ListItem } from "../../shared/model";
import { useAddListItem, useFeatures } from "../api";
import { isOpen } from "../filters";
import { categoryOptions } from "../options";
import { byPriority } from "../sorting";
import { Button, inputClass, Select } from "./ui";

/** Adds something typed in, or an open feature whose name matches what's typed. */
export function AddItem({ day, items }: { day: string; items: ListItem[] }) {
  const add = useAddListItem();
  const [text, setText] = useState("");
  const [category, setCategory] = useState<Category>("other");
  const listed = new Set(items.filter((i) => !i.doneAt).map((i) => i.featureId));
  const typed = text.trim().toLowerCase();
  const matches = (useFeatures().data ?? [])
    .filter((f) => isOpen(f) && !listed.has(f.id) && f.title.toLowerCase().includes(typed))
    .sort(byPriority)
    .slice(0, 5);

  function save(input: Parameters<typeof add.mutateAsync>[0]) {
    // Clears right away, so the next one can be typed while this saves.
    setText("");
    add.mutateAsync(input).catch(() => {
      // The error message explains it. Put the text back so nothing is lost.
      setText((later) => later || text);
    });
  }
  const link = (f: FeatureSummary) =>
    save({ day, category: "projects", text: f.title, featureId: f.id });

  return (
    <div className="space-y-3">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed) save({ day, category, text });
        }}
      >
        <input
          aria-label="Add to the list"
          placeholder="Add something, or search for a feature"
          maxLength={200}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={`${inputClass} min-w-0 grow basis-64 sm:w-auto`}
        />
        <Select
          aria-label="Category"
          options={categoryOptions}
          value={category}
          onChange={setCategory}
          className="w-auto! max-sm:grow"
        />
        <Button look="primary" type="submit" disabled={!typed}>
          Add
        </Button>
      </form>
      {typed && matches.length > 0 && (
        <section aria-label="Matching features" className="space-y-2">
          <p className="text-sm text-muted">Or add a feature:</p>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {matches.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => link(f)}
                  className="block w-full px-4 py-2.5 text-left outline-offset-[-3px] wrap-anywhere hover:bg-page"
                >
                  {f.title}{" "}
                  <span className="text-sm text-muted">
                    {f.projectName} {f.number}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
