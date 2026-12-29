import {
  type ButtonHTMLAttributes,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useBlocker } from "react-router";
import { ErrorToast } from "./ErrorToast";
import { UnreachableNotice } from "./UnreachableNotice";

const BUTTONS = {
  primary: "bg-court text-on-court hover:opacity-90",
  secondary: "border border-line bg-surface hover:border-court",
  quiet: "text-court hover:underline underline-offset-4",
};

export function Button({
  look = "secondary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof BUTTONS }) {
  const padding = look === "quiet" ? "py-1" : "px-3.5 py-2";
  return (
    <button
      type="button"
      {...props}
      className={`rounded-md font-medium disabled:cursor-not-allowed disabled:opacity-50 ${padding} ${BUTTONS[look]} ${className}`}
    />
  );
}

export const inputClass =
  "w-full rounded-md border border-line bg-surface px-3 py-2 placeholder:text-muted focus:border-court";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-sm text-muted">{hint}</span>}
    </label>
  );
}

export function Select<T extends string>({
  options,
  value,
  onChange,
  ...props
}: Omit<ComponentProps<"select">, "onChange" | "value"> & {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <select
      {...props}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={`${inputClass} ${props.className ?? ""}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function returnFocus(opener: Element | null) {
  if (!(opener instanceof HTMLElement)) return;
  if (opener.isConnected) return opener.focus();
  // A feature's card is rebuilt when it changes column, so look for the new one.
  const href = opener.getAttribute("href");
  if (href) document.querySelector<HTMLElement>(`a[href="${CSS.escape(href)}"]`)?.focus();
}

/**
 * A modal dialog. Escape, Close, a click outside and the browser's Back button all close it, but
 * ask first if anything inside is marked data-unsaved.
 */
export function Dialog({
  title,
  onClose,
  side = false,
  children,
}: {
  title: string;
  onClose: () => void;
  side?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      returnFocus(opener);
    };
  }, []);

  const hasUnsaved = () => !!ref.current?.querySelector('[data-unsaved="true"]');
  const mayDiscard = () => !hasUnsaved() || window.confirm("Discard what you typed?");

  // Set once closing is agreed, so leaving the page doesn't ask a second time.
  const closing = useRef(false);
  const blocker = useBlocker(
    // Only Back and Forward. Other navigation comes from finishing what the dialog is for.
    ({ historyAction }) => historyAction === "POP" && !closing.current && !mayDiscard(),
  );
  useEffect(() => {
    if (blocker.state === "blocked") blocker.reset();
  }, [blocker]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (ref.current?.querySelector('[data-unsaved="true"]')) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  function close() {
    if (!mayDiscard()) return;
    closing.current = true;
    onClose();
  }
  function closeIfOutside(e: MouseEvent<HTMLDialogElement>) {
    const box = ref.current!.getBoundingClientRect();
    const inside =
      e.clientX >= box.left &&
      e.clientX <= box.right &&
      e.clientY >= box.top &&
      e.clientY <= box.bottom;
    if (e.target === ref.current && !inside) close();
  }

  const shape = side
    ? "panel ml-auto h-dvh max-h-none w-full max-w-xl"
    : "m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl max-h-[90dvh]";
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        // Handled here because browsers close a dialog on repeated Escapes whatever onCancel says.
        if (e.key !== "Escape") return;
        e.preventDefault();
        close();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onMouseDown={closeIfOutside}
      className={`overflow-y-auto bg-surface text-ink backdrop:bg-court-deep/50 ${shape}`}
    >
      <div className="space-y-6 p-5 sm:p-7">
        <div>
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="text-xl wrap-anywhere">
              {title}
            </h2>
            <Button look="quiet" onClick={close}>
              Close
            </Button>
          </div>
          <UnreachableNotice className="mt-6" />
        </div>
        {children}
      </div>
      <ErrorToast />
    </dialog>
  );
}

/** Text that turns into a box when you choose to edit it. */
export function EditableText({
  label,
  value,
  placeholder,
  onSave,
  multiline = true,
  heading = true,
  display,
}: {
  label: string;
  value: string;
  placeholder: string;
  onSave: (value: string) => Promise<unknown>;
  multiline?: boolean;
  heading?: boolean;
  display?: ReactNode;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  // The text when editing began, to notice if Claude changes it in the meantime.
  const [original, setOriginal] = useState(value);
  const conflict = draft !== null && value !== original && value !== draft;
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await onSave(draft!.trim());
      setDraft(null);
    } catch {
      // The error toast explains it. The text stays so nothing is lost.
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-4">
        {heading ? <h3>{label}</h3> : <span className="text-sm font-medium">{label}</span>}
        {draft === null && (
          <Button
            look="quiet"
            className="text-sm"
            aria-label={`Edit ${label}`}
            onClick={() => {
              setOriginal(value);
              setDraft(value);
            }}
          >
            {value ? "Edit" : "Add"}
          </Button>
        )}
      </div>
      {draft === null ? (
        value ? (
          <div className="max-w-prose whitespace-pre-wrap wrap-anywhere">{display ?? value}</div>
        ) : (
          <p className="text-muted">{placeholder}</p>
        )
      ) : (
        <form
          className="space-y-2"
          data-unsaved={draft !== original}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {multiline ? (
            <textarea
              aria-label={label}
              autoFocus
              rows={5}
              value={draft}
              readOnly={saving}
              onChange={(e) => setDraft(e.target.value)}
              className={inputClass}
            />
          ) : (
            <input
              aria-label={label}
              autoFocus
              value={draft}
              readOnly={saving}
              onChange={(e) => setDraft(e.target.value)}
              className={inputClass}
            />
          )}
          {conflict && (
            <div role="status" className="space-y-1 rounded-md bg-page p-3">
              <p className="font-medium">This changed while you were editing. It now says:</p>
              <p className="whitespace-pre-wrap wrap-anywhere">{value || "Nothing"}</p>
            </div>
          )}
          <div className="flex gap-2">
            <Button look="primary" type="submit" disabled={saving}>
              {conflict ? "Replace with mine" : "Save"}
            </Button>
            <Button onClick={() => setDraft(null)}>Cancel</Button>
          </div>
        </form>
      )}
    </section>
  );
}

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-court underline underline-offset-4 wrap-anywhere"
    >
      {children}
    </a>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-10">
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-prose text-muted">{children}</div>}
    </div>
  );
}

/** Shows a loading or error state until the data is there. */
export function Loaded<T>({
  query,
  children,
}: {
  query: { data: T | undefined; error: Error | null };
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) return <Empty title="This didn't load">{query.error.message}</Empty>;
  return <p className="text-muted">Loading</p>;
}

function describeTime(at: string, timeOnly: boolean) {
  const date = new Date(at);
  const today = new Date();
  if (timeOnly || date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  const year = date.getFullYear() === today.getFullYear() ? undefined : "numeric";
  return date.toLocaleDateString([], { month: "short", day: "numeric", year });
}

export function When({ at, timeOnly = false }: { at: string; timeOnly?: boolean }) {
  return (
    <time dateTime={at} title={new Date(at).toLocaleString()} className="whitespace-nowrap">
      {describeTime(at, timeOnly)}
    </time>
  );
}
