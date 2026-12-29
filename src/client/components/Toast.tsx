import { useSyncExternalStore } from "react";

interface Message {
  text: string;
  /** Without this, the message is an error. */
  undo?: () => void;
}

let message: Message | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: Message | null) {
  message = next;
  clearTimeout(timer);
  if (next) timer = setTimeout(() => set(null), 8000);
  for (const listener of listeners) listener();
}

export const showError = (text: string) => set({ text });
export const showUndo = (text: string, undo: () => void) => set({ text, undo });

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Says why the last change didn't go through, or offers to undo it. Rendered inside dialogs too,
 * which cover the page.
 */
export function Toast() {
  const current = useSyncExternalStore(subscribe, () => message);
  if (!current) return null;
  const { text, undo } = current;
  return (
    <div
      role={undo ? "status" : "alert"}
      className={`fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-md items-start gap-3 rounded-lg px-4 py-3 sm:bottom-6 ${
        undo ? "bg-ink text-page" : "bg-alert text-surface"
      }`}
    >
      <p className="grow wrap-anywhere">{text}</p>
      <button
        type="button"
        onClick={() => {
          set(null);
          undo?.();
        }}
        className="font-semibold underline"
      >
        {undo ? "Undo" : "Dismiss"}
      </button>
    </div>
  );
}
