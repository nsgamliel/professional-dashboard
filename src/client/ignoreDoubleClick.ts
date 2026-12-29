import type { MouseEvent } from "react";

/**
 * For lists whose rows leave when you act on them. The next row moves up under the pointer, so the
 * second half of a double-click would act on that one too.
 */
export function ignoreDoubleClick(e: MouseEvent) {
  if (e.detail < 2 || !(e.target as Element).closest("button, label, [type=checkbox]")) return;
  e.preventDefault();
  e.stopPropagation();
}
