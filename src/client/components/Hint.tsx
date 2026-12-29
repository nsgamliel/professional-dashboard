import { type ReactNode, useId, useState } from "react";

/**
 * A small "?" that explains something on hover, focus or tap. The explanation opens below the
 * nearest positioned element around it.
 */
export function Hint({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !open) return;
          // Closes only the hint, not the dialog it's in.
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
        }}
        className="grid size-6 place-items-center rounded-full border border-muted text-sm font-semibold text-muted hover:border-court hover:text-court"
      >
        ?
      </button>
      {open && (
        // The padding bridges the gap, so the pointer can move onto the text.
        <span className="absolute inset-x-0 top-full z-10 pt-2">
          <span
            role="tooltip"
            id={id}
            className="block rounded-md bg-ink px-3 py-2 text-sm text-page"
          >
            {children}
          </span>
        </span>
      )}
    </span>
  );
}
