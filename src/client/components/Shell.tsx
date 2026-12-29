import { NavLink, Outlet } from "react-router";
import { useProblem, useWatchForChanges } from "../api";
import { SignOut } from "./SignOut";
import { Toast } from "./Toast";
import { ThemeSwitch } from "./ThemeSwitch";
import { UnreachableNotice } from "./UnreachableNotice";

const SECTIONS = [
  { to: "/home", label: "Home", ready: true },
  { to: "/projects", label: "Projects", ready: true },
  { to: "/applications", label: "Applications", ready: false },
  { to: "/leetcode", label: "LeetCode", ready: false },
  { to: "/networking", label: "Networking", ready: false },
];

export function Shell() {
  useWatchForChanges();
  // Hidden rather than removed, so half-typed text is still there after signing in again.
  const hidden = useProblem() === "signed out" ? "invisible" : "";
  return (
    <div className="min-h-dvh sm:grid sm:grid-cols-[13rem_1fr]">
      <nav
        aria-label="Sections"
        className="bg-court-deep text-white max-sm:sticky max-sm:top-0 max-sm:z-10 max-sm:overflow-x-auto flex sm:flex-col sm:justify-between sm:sticky sm:top-0 sm:h-dvh sm:px-3 sm:py-6"
      >
        <ul className="flex max-sm:px-2 sm:flex-col sm:gap-1">
          {SECTIONS.map((s) => (
            <li key={s.to}>
              <NavLink
                to={s.to}
                className={({ isActive }) =>
                  `block whitespace-nowrap px-3 py-3 outline-offset-[-3px] focus-visible:outline-white sm:rounded-md sm:py-2 ${
                    isActive
                      ? "font-semibold max-sm:shadow-[inset_0_-3px_var(--ball)] sm:bg-white/15 sm:shadow-[inset_3px_0_var(--ball)]"
                      : "hover:bg-white/10"
                  } ${s.ready ? "" : "text-white/70"}`
                }
              >
                {s.label}
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="flex items-center sm:flex-col sm:items-stretch sm:gap-1">
          <ThemeSwitch />
          <SignOut />
        </div>
      </nav>
      <div className="min-w-0">
        <UnreachableNotice className="top-0 max-sm:top-11" />
        <main className={`px-4 py-6 sm:px-8 sm:py-8 ${hidden}`}>
          <Outlet />
        </main>
      </div>
      <Toast />
    </div>
  );
}
