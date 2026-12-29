import { Link, useLocation } from "react-router";
import { type FeatureSummary, LABELS } from "../../shared/model";
import { levelOf } from "../../shared/rules";
import { CourtLine } from "./Court";

/** Features from several projects. The surrounding page needs a `features/:featureId` route. */
export function FeatureList({ features }: { features: FeatureSummary[] }) {
  // Keeps any filters in the address, so closing a feature returns to the same list.
  const { search } = useLocation();
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {features.map((f) => (
        <li key={f.id}>
          <Link
            to={{ pathname: `features/${f.id}`, search }}
            state={{ fromList: true }}
            preventScrollReset
            className="grid gap-x-8 gap-y-1.5 px-5 py-3.5 outline-offset-[-3px] hover:bg-page md:grid-cols-[1fr_17rem] md:items-center"
          >
            <span className="min-w-0">
              <span className="block font-medium wrap-anywhere">{f.title}</span>
              <span className="block text-sm text-muted">
                {f.projectName}, {LABELS[f.state].toLowerCase()}, {LABELS[f.size].toLowerCase()}{" "}
                size, {LABELS[f.priority].toLowerCase()} priority, {LABELS[levelOf(f)]}
              </span>
              {f.ask && <span className="mt-1 line-clamp-2">{f.ask}</span>}
            </span>
            <CourtLine feature={f} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
