import { useIsUnreachable } from "../api";

/** Warns before you type something that can't be saved. Also shown in dialogs, which cover the page. */
export function UnreachableNotice({ className }: { className: string }) {
  const unreachable = useIsUnreachable();
  return (
    <div role="status">
      {unreachable && (
        <p className={`rounded-lg border border-alert px-4 py-3 ${className}`}>
          <span className="font-semibold">Can't reach the dashboard.</span> Changes won't save until
          it's running again.
        </p>
      )}
    </div>
  );
}
