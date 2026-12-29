import { useSyncExternalStore } from "react";

let message: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: string | null) {
  message = next;
  clearTimeout(timer);
  if (next) timer = setTimeout(() => set(null), 8000);
  for (const listener of listeners) listener();
}

export const showError = (text: string) => set(text);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Says why the last change didn't go through. Rendered inside dialogs too, which cover the page. */
export function ErrorToast() {
  const text = useSyncExternalStore(subscribe, () => message);
  if (!text) return null;
  return (
    <div
      role="alert"
      className="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-md items-start gap-3 rounded-lg bg-alert px-4 py-3 text-surface sm:bottom-6"
    >
      <p className="grow">{text}</p>
      <button type="button" onClick={() => set(null)} className="font-semibold underline">
        Dismiss
      </button>
    </div>
  );
}
