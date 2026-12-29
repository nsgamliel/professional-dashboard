import {
  type Announcements,
  closestCenter,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  pointerWithin,
  type UniqueIdentifier,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type ReactNode, useRef, useState } from "react";
import { CATEGORIES, type Category, LABELS, type ListItem } from "../../shared/model";
import { useReorderList } from "../api";
import { ListRow } from "./ListRow";

type Order = Record<Category, number[]>;

const isCategory = (id: UniqueIdentifier): id is Category =>
  (CATEGORIES as readonly UniqueIdentifier[]).includes(id);

/** What the pointer is on, or the nearest thing when it isn't on anything or there is no pointer. */
const underPointer: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length > 0 ? hits : closestCenter(args);
};

/** A day's items by category, which can be dragged into a new order or another category. */
export function DayList({ day, items }: { day: string; items: ListItem[] }) {
  const reorder = useReorderList();
  const byId = new Map(items.map((item) => [item.id, item]));
  const saved = Object.fromEntries(
    CATEGORIES.map((c) => [c, items.filter((i) => i.category === c).map((i) => i.id)]),
  ) as Order;
  // The order while dragging, and until the new one is saved.
  const [draft, setDraft] = useState<Order | null>(null);
  const [active, setActive] = useState<number | null>(null);
  // Counts drags, so one that finishes saving doesn't reset the next.
  const drags = useRef(0);
  const order = draft ?? saved;
  const shown = CATEGORIES.filter((c) => saved[c].length > 0);
  const empty = CATEGORIES.filter((c) => saved[c].length === 0);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const categoryOf = (id: UniqueIdentifier) =>
    isCategory(id) ? id : CATEGORIES.find((c) => order[c].includes(Number(id)));
  const reset = () => {
    setActive(null);
    setDraft(null);
  };

  function over({ active: dragged, over: target }: DragOverEvent) {
    const from = categoryOf(dragged.id);
    const to = target && categoryOf(target.id);
    if (!from || !to || from === to || !shown.includes(to)) return;
    const id = Number(dragged.id);
    const at = order[to].indexOf(Number(target.id));
    const next = [...order[to]];
    next.splice(at < 0 ? next.length : at, 0, id);
    setDraft({ ...order, [from]: order[from].filter((i) => i !== id), [to]: next });
  }

  function drop({ active: dragged, over: target }: DragEndEvent) {
    const id = Number(dragged.id);
    const from = categoryOf(id);
    const category = target && categoryOf(target.id);
    if (!from || !category) return reset();
    let ids = order[category];
    if (from !== category) ids = [...ids, id];
    else if (!isCategory(target.id))
      ids = arrayMove(ids, ids.indexOf(id), ids.indexOf(Number(target.id)));
    ids = ids.filter((i) => byId.has(i));
    if (ids.join() === saved[category].join()) return reset();

    const without = order[from].filter((i) => i !== id);
    setDraft({ ...order, [from]: without, [category]: ids });
    setActive(null);
    const drag = drags.current;
    reorder
      .mutateAsync({ day, category, ids })
      // The error message explains it, and the item goes back.
      .catch(() => {})
      .finally(() => {
        if (drags.current === drag) setDraft(null);
      });
  }

  const nameOf = (id: UniqueIdentifier) =>
    isCategory(id) ? LABELS[id] : `"${byId.get(Number(id))?.text ?? "an item"}"`;
  const announcements: Announcements = {
    onDragStart: ({ active: a }) => `Picked up ${nameOf(a.id)}.`,
    onDragOver: ({ active: a, over: o }) =>
      o ? `${nameOf(a.id)} is over ${nameOf(o.id)}.` : `${nameOf(a.id)} is not over the list.`,
    onDragEnd: ({ active: a, over: o }) =>
      o ? `Dropped ${nameOf(a.id)} at ${nameOf(o.id)}.` : `Dropped ${nameOf(a.id)}.`,
    onDragCancel: ({ active: a }) => `${nameOf(a.id)} is back where it was.`,
  };
  const dragged = active === null ? undefined : byId.get(active);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={underPointer}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{ announcements }}
      autoScroll={{ threshold: { x: 0, y: 0.1 } }}
      onDragStart={({ active: a }) => {
        drags.current++;
        setActive(Number(a.id));
        setDraft(order);
      }}
      onDragOver={over}
      onDragEnd={drop}
      onDragCancel={reset}
    >
      <div className="space-y-6">
        {shown.map((category) => (
          <section key={category} className="space-y-2" aria-label={LABELS[category]}>
            <h2>{LABELS[category]}</h2>
            <SortableContext items={order[category]} strategy={verticalListSortingStrategy}>
              <DropList category={category} empty={order[category].length === 0}>
                {order[category].map((id) => {
                  const item = byId.get(id);
                  return item && <SortableRow key={id} item={item} />;
                })}
              </DropList>
            </SortableContext>
          </section>
        ))}
        {dragged && empty.length > 0 && (
          <div role="group" aria-label="Other categories" className="flex flex-wrap gap-2">
            {empty.map((category) => (
              <DropZone key={category} category={category} />
            ))}
          </div>
        )}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div className="rounded-lg border border-court bg-surface px-4 py-3 wrap-anywhere">
            {dragged.text}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function DropList({
  category,
  empty,
  children,
}: {
  category: Category;
  empty: boolean;
  children: ReactNode;
}) {
  // Only a target once its last item has been dragged out. Otherwise it competes with its items,
  // and dropping on a list doesn't say where in it.
  const { setNodeRef } = useDroppable({ id: category, disabled: !empty });
  return (
    <ul
      ref={setNodeRef}
      className="min-h-12 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface"
    >
      {children}
    </ul>
  );
}

/** Somewhere to drop an item into a category that has nothing in it yet. */
function DropZone({ category }: { category: Category }) {
  const { setNodeRef, isOver } = useDroppable({ id: category });
  return (
    <div
      ref={setNodeRef}
      className={`rounded-lg border border-dashed px-4 py-3 ${
        isOver ? "border-court bg-surface" : "border-line text-muted"
      }`}
    >
      {LABELS[category]}
    </div>
  );
}

function SortableRow({ item }: { item: ListItem }) {
  const sortable = useSortable({ id: item.id });
  return (
    <li
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Translate.toString(sortable.transform),
        transition: sortable.transition,
      }}
      className={`bg-surface motion-reduce:transition-none! ${sortable.isDragging ? "opacity-40" : ""}`}
    >
      <ListRow
        item={item}
        handle={
          <button
            type="button"
            ref={sortable.setActivatorNodeRef}
            {...sortable.attributes}
            {...sortable.listeners}
            aria-label={`Move ${item.text}`}
            className="-ml-1 mt-0.5 shrink-0 touch-none rounded-sm px-1 py-0.5 text-muted hover:text-ink"
          >
            <svg viewBox="0 0 10 16" className="h-4 w-2.5" fill="currentColor" aria-hidden="true">
              {[3, 8, 13].flatMap((y) =>
                [2, 8].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" />),
              )}
            </svg>
          </button>
        }
      />
    </li>
  );
}
