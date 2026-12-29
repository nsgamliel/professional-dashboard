import { useEffect, useState } from "react";
import { dayOf } from "../shared/hitList";

/** The current day on the hit list. Changes by itself when a page is left open overnight. */
export function useToday(): string {
  const [today, setToday] = useState(() => dayOf(new Date()));
  useEffect(() => {
    const check = () => setToday(dayOf(new Date()));
    const timer = setInterval(check, 30_000);
    // Timers can stop while the page is hidden.
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}

export function longDate(day: string) {
  // Noon, so no time zone can turn it into the day before or after.
  return new Date(`${day}T12:00:00`).toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}
