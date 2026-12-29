import { useProblem } from "../api";

/**
 * Warns before you type something that can't be saved. Also shown in dialogs, which cover the page.
 * It stays visible when the page around it is hidden because you're signed out.
 */
export function UnreachableNotice({ className }: { className: string }) {
  const problem = useProblem();
  return (
    <div role="status" className={`visible sticky z-5 ${className}`}>
      {problem === "unreachable" && (
        <p className="border-b border-alert bg-surface px-4 py-3">
          <span className="font-semibold">Can't reach the dashboard.</span> Changes won't save until
          it's running again.
        </p>
      )}
      {problem === "signed out" && (
        <p className="border-b border-alert bg-surface px-4 py-3">
          <span className="font-semibold">You're signed out.</span>{" "}
          {/* A new tab, so anything half-typed here is still here afterwards. */}
          <a href="/auth/login" target="_blank" className="font-semibold text-court underline">
            Sign in with GitHub
          </a>{" "}
          in a new tab, then come back here to carry on.
        </p>
      )}
    </div>
  );
}
