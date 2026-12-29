import { useState } from "react";

const THEMES = { system: "System theme", light: "Light theme", dark: "Dark theme" };

/** Remembered on this device only. index.html applies it when the page loads. */
export function ThemeSwitch() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? "system");

  function choose(next: string) {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Storage can be turned off. The choice then lasts until the page is reloaded.
    }
  }

  return (
    <select
      aria-label="Color theme"
      value={theme}
      onChange={(e) => choose(e.target.value)}
      className="rounded-md bg-court-deep px-2 py-2 text-white outline-offset-[-3px] hover:bg-white/10 focus-visible:outline-white max-sm:mr-2"
    >
      {Object.entries(THEMES).map(([value, label]) => (
        <option key={value} value={value} className="bg-surface text-ink">
          {label}
        </option>
      ))}
    </select>
  );
}
