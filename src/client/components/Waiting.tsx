import type { ReactNode } from "react";
import type { ListItem } from "../../shared/model";
import { useUpdateListItem } from "../api";
import { ignoreDoubleClick } from "../ignoreDoubleClick";
import { ListRow } from "./ListRow";
import { Button, When } from "./ui";

/** Unfinished items that aren't on a list. They stay until they're finished or deleted. */
export function Waiting({
  id,
  title,
  items,
  day,
  today,
  canWait = false,
}: {
  id?: string;
  title: ReactNode;
  items: ListItem[];
  /** The day they can be added to. */
  day: string;
  today: string;
  /** Whether they can be moved on to "Still open". */
  canWait?: boolean;
}) {
  const update = useUpdateListItem();
  const name = day === today ? "today" : "tomorrow";
  return (
    <section id={id} className="scroll-mt-16 space-y-2">
      <h2>{title}</h2>
      <ul
        onClickCapture={ignoreDoubleClick}
        className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface"
      >
        {items.map((item) => (
          <li key={item.id}>
            <ListRow
              item={item}
              note={
                <span className="block">
                  Since <When at={item.createdAt} />
                </span>
              }
              actions={
                <>
                  <Button
                    className="text-sm"
                    aria-label={`Add ${item.text} to ${name}`}
                    onClick={() => update.mutate({ id: item.id, day })}
                  >
                    Add to {name}
                  </Button>
                  {canWait && (
                    <Button
                      look="quiet"
                      className="text-sm"
                      aria-label={`Leave ${item.text} for later`}
                      onClick={() => update.mutate({ id: item.id, later: true })}
                    >
                      Later
                    </Button>
                  )}
                </>
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
