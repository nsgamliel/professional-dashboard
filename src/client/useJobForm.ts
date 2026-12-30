import { useEffect, useRef, useState } from "react";
import { forBlanks, withoutFilled } from "../shared/applications";
import { type ApplicationInput, type JobDetails, NO_DETAILS } from "../shared/model";
import { lookUpJob } from "./api";

type Form = Required<ApplicationInput>;

/** The new application form, which fills in its blanks from the link. */
export function useJobForm() {
  const [form, setForm] = useState<Form>({ ...NO_DETAILS, url: "", state: "lead" });
  // The same as the form, but never behind it, since a lookup can finish at any moment.
  const latest = useRef(form);
  function change(next: Partial<Form>) {
    latest.current = { ...latest.current, ...next };
    setForm(latest.current);
  }

  const [status, setStatus] = useState<"looking" | "found" | "nothing" | null>(null);
  /** The last link looked up, and what it filled in. */
  const lookup = useRef({ url: "", filled: NO_DETAILS, done: Promise.resolve() });

  /** Looks up the link, once, and fills in the blanks. Resolves when that's finished. */
  function lookUp(): Promise<void> {
    const url = latest.current.url.trim();
    if (url === lookup.current.url) return lookup.current.done;
    change(withoutFilled(latest.current, lookup.current.filled));
    const mine = { url, filled: NO_DETAILS, done: Promise.resolve() };
    lookup.current = mine;
    if (!/^https?:\/\/\S+$/i.test(url)) {
      setStatus(null);
      return mine.done;
    }
    setStatus("looking");
    mine.done = lookUpJob(url)
      .catch((): JobDetails => NO_DETAILS)
      .then((found) => {
        // The link may have been changed in the meantime.
        if (lookup.current !== mine) return;
        mine.filled = forBlanks(latest.current, found);
        change(filledOnly(mine.filled));
        setStatus(Object.values(found).some(Boolean) ? "found" : "nothing");
      });
    return mine.done;
  }

  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  /** Everything typed and found, or null if the form was closed while waiting for the lookup. */
  async function finished(): Promise<Form | null> {
    await lookUp();
    return open.current ? latest.current : null;
  }

  return { form, change, status, lookUp, finished };
}

const filledOnly = (filled: JobDetails) =>
  Object.fromEntries(Object.entries(filled).filter(([, value]) => value)) as Partial<JobDetails>;
