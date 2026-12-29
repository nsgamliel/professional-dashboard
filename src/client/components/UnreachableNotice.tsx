import { useIsUnreachable } from "../api";

/** Warns before you type something that can't be saved. Also shown in dialogs, which cover the page. */
export function UnreachableNotice({ className }: { className: string }) {
  const unreachable = useIsUnreachable();
  return (
    <div role="status" className={`sticky z-5 ${className}`}>
      {unreachable && (
        <p className="border-b border-alert bg-surface px-4 py-3">
          <span className="font-semibold">Can't reach the dashboard.</span> Changes won't save until
          it's running again.
        </p>
      )}
    </div>
  );
}
