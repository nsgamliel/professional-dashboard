/** Which day it is on the hit list, and where each item belongs on that day. */
import type { HitList, ListItem } from "./model";

/** A new day starts at 4 a.m., so working past midnight doesn't turn tonight's list into leftovers. */
const DAY_STARTS_AT = 4;

export function dayOf(time: Date): string {
  const early = time.getHours() < DAY_STARTS_AT ? 1 : 0;
  return asDay(Date.UTC(time.getFullYear(), time.getMonth(), time.getDate() - early));
}

export function dayAfter(day: string): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return asDay(Date.UTC(year, month - 1, date + 1));
}

const asDay = (utc: number) => new Date(utc).toISOString().slice(0, 10);

export interface Groups {
  today: ListItem[];
  tomorrow: ListItem[];
  /** Unfinished, from the last day that had a list. */
  leftovers: ListItem[];
  /** Unfinished and older, or left for later. The longest-waiting come first. */
  stillOpen: ListItem[];
}

/** Every unfinished item lands in exactly one group, so none can go missing. */
export function groupItems({ items, lastDay }: HitList, today: string): Groups {
  const groups: Groups = { today: [], tomorrow: [], leftovers: [], stillOpen: [] };
  for (const item of items) {
    if (item.later || item.day < today) {
      if (item.doneAt) continue;
      (!item.later && item.day === lastDay ? groups.leftovers : groups.stillOpen).push(item);
    } else if (item.day === today) groups.today.push(item);
    else groups.tomorrow.push(item);
  }
  groups.stillOpen.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
  return groups;
}
