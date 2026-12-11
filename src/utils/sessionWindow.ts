// (self-contained so it can be tested on its own) the same "26 Sep 2026, 10:30 AM" wording the rest of the app uses
const parseIso = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
};
const formatDateTime = (value: string | null | undefined, fallback = ""): string => {
  const date = parseIso(value);
  if (!date) return fallback;
  const h = date.getHours();
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][date.getMonth()];
  return `${String(date.getDate()).padStart(2, "0")} ${month} ${date.getFullYear()}, ${String(h % 12 || 12).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

/**
 * A session has to happen while its event does: it cannot open before the event begins, nor close after the event ends.
 * Returns a plain-language sentence for the first thing wrong, or null when the time is fine. `field` is the time being set.
 */
export function sessionTimeProblem(opts: { field: "start" | "end"; value: string; start?: string | null; end?: string | null; eventStart?: string | null; eventEnd?: string | null }): string | null {
  const when = parseIso(opts.value);
  const evStart = parseIso(opts.eventStart);
  const evEnd = parseIso(opts.eventEnd);
  if (!when) return null;
  const eventStartText = formatDateTime(opts.eventStart, "");
  const eventEndText = formatDateTime(opts.eventEnd, "");
  const word = opts.field === "start" ? "start" : "end";
  if (evStart && when < evStart) {
    return `The session cannot ${word} before the event begins. The event starts on ${eventStartText}, so please choose a ${word} time on or after that.`;
  }
  if (evEnd && when > evEnd) {
    return `The session cannot ${word} after the event ends. The event ends on ${eventEndText}, so please choose a ${word} time on or before that.`;
  }
  if (opts.field === "end") {
    const start = parseIso(opts.start);
    if (start && when <= start) return `The session end must be after its start (${formatDateTime(opts.start, "")}). Please choose a later end time.`;
  }
  return null;
}

/** Sessions that fall outside their event's dates, for when the event's own dates change afterwards */
export function sessionsOutsideEvent<T extends { name: string; start: string; end: string }>(sessions: T[], eventStart?: string | null, eventEnd?: string | null): T[] {
  const evStart = parseIso(eventStart);
  const evEnd = parseIso(eventEnd);
  return sessions.filter((s) => {
    const a = parseIso(s.start);
    const b = parseIso(s.end);
    return (!!evStart && ((a && a < evStart) || (b && b < evStart))) || (!!evEnd && ((a && a > evEnd) || (b && b > evEnd)));
  });
}

/**
 * Sessions of one event may run at the same time, but the organizer is warned (one ending exactly as the next begins is not an overlap).
 * Returns the first pair that overlaps, as the sentence to show, or null.
 */
export function sessionOverlapProblem<T extends { key?: string; name: string; start: string; end: string }>(sessions: T[], onlyInvolving?: string): string | null {
  for (let i = 0; i < sessions.length; i++) {
    for (let j = i + 1; j < sessions.length; j++) {
      const a = sessions[i];
      const b = sessions[j];
      if (onlyInvolving && a.key !== onlyInvolving && b.key !== onlyInvolving) continue;
      const as = parseIso(a.start); const ae = parseIso(a.end); const bs = parseIso(b.start); const be = parseIso(b.end);
      if (!as || !ae || !bs || !be) continue;
      if (as < be && bs < ae) {
        const nameOf = (x: T) => `"${x.name.trim() || "Untitled session"}"`;
        return `${nameOf(a)} (${formatDateTime(a.start)} to ${formatDateTime(a.end)}) overlaps with ${nameOf(b)} (${formatDateTime(b.start)} to ${formatDateTime(b.end)}). Guests of both would be expected in two places at once. Keep these times only if that is intended.`;
      }
    }
  }
  return null;
}
