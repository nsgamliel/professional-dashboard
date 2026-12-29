import type { FeatureSummary } from "../../shared/model";
import { type Court, courtOf, yourMove } from "../../shared/rules";

/** A small court with the ball on your side (left) or Claude's (right). */
export function CourtMark({ court, className = "w-8" }: { court: Court; className?: string }) {
  const done = court === "nobody";
  return (
    <svg viewBox="0 0 32 18" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="32" height="18" rx="3" fill={done ? "#2c7355" : "#1c5a94"} />
      <path d="M16 0v18M3 4.5h26M3 13.5h26" stroke="#fff" strokeOpacity=".45" />
      <path d="M16 0v18" stroke="#fff" strokeWidth="1.5" />
      {!done && (
        <circle cx={court === "you" ? 8 : 24} cy="9" r="4" fill="#dcea4a" stroke="#12263a" />
      )}
    </svg>
  );
}

/** Whose court a feature is in, and what's needed if it's yours. */
export function CourtLine({ feature }: { feature: FeatureSummary }) {
  const court = courtOf(feature);
  const move = yourMove(feature);
  return (
    <span className="flex items-center gap-2 text-sm">
      <CourtMark court={court} />
      {move ? (
        <span className="font-semibold">{move.text}</span>
      ) : (
        <span className="text-muted">
          {feature.archivedAt ? "Archived" : court === "claude" ? "Claude's court" : "Done"}
        </span>
      )}
    </span>
  );
}

/** Just who has it, for tickets on a board. */
export function CourtName({ feature }: { feature: FeatureSummary }) {
  const court = courtOf(feature);
  return (
    <span className="flex items-center gap-2 text-sm">
      <CourtMark court={court} />
      <span className={court === "you" ? "font-semibold" : "text-muted"}>
        {court === "you" ? "You" : court === "claude" ? "Claude" : "Archived"}
      </span>
    </span>
  );
}
