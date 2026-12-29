import type { ReactNode } from "react";
import { NavLink } from "react-router";

export function Tabs({
  label,
  tabs,
}: {
  label: string;
  tabs: { to: string; label: ReactNode; end?: boolean }[];
}) {
  return (
    <nav aria-label={label} className="overflow-x-auto border-b border-line">
      <ul className="flex gap-6">
        {tabs.map((tab) => (
          <li key={tab.to}>
            <NavLink
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `flex items-center gap-2 whitespace-nowrap border-b-2 py-2.5 outline-offset-[-2px] ${
                  isActive
                    ? "border-court font-semibold"
                    : "border-transparent text-muted hover:text-ink"
                }`
              }
            >
              {tab.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
