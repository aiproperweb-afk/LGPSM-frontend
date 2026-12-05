// Wording and small decisions for the "Invitee Lists" modal, kept apart from the component so they can be tested.
// The server decides whether a list is Locked; nothing here recomputes it.

export const canManageInviteeLists = (role?: string | null): boolean => role === "ORGANIZER" || role === "ADMIN";

export const howAdded = (set: { source: string; mode: string }): string =>
  set.source === "MANUAL" ? "Added by hand / earlier uploads" : set.mode === "REPLACE" ? "Replaced list" : "Added to list";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Why the list is Open or Locked, in words the organizer can act on. */
export function stateExplanation(set: { locked: boolean; lockReasons: { sentGuests: number; answeredRsvp: number; checkedIn: number } | null; failed: number; unknown: number; replaceableGuests: number }): string {
  if (set.locked && set.lockReasons) {
    const parts = [
      set.lockReasons.sentGuests ? plural(set.lockReasons.sentGuests, "invitation sent", "invitations sent") : "",
      set.lockReasons.answeredRsvp ? plural(set.lockReasons.answeredRsvp, "RSVP answered", "RSVPs answered") : "",
      set.lockReasons.checkedIn ? plural(set.lockReasons.checkedIn, "guest checked in", "guests checked in") : "",
    ].filter(Boolean);
    return `Locked: ${parts.join(", ")}. It can be renamed, and deleted after the event is over.`;
  }
  const notes = [
    set.failed ? `${plural(set.failed, "guest has a failed send", "guests have failed sends")} (kept, can be retried)` : "",
    set.unknown ? `${plural(set.unknown, "guest has an unresolved delivery", "guests have unresolved deliveries")} (kept; they may have received it)` : "",
  ].filter(Boolean);
  const base = "Open: no invitation has been sent successfully from this list, nobody has answered and nobody has checked in.";
  const replace = set.replaceableGuests ? ` A Replace can remove ${plural(set.replaceableGuests, "guest who was never invited", "guests who were never invited")}.` : "";
  return base + (notes.length ? ` ${notes.join("; ")}.` : "") + replace;
}

export const DELIVERY_LABEL: Record<string, string> = { NOT_SENT: "Not sent", SENT: "Sent", FAILED: "Sending failed", UNKNOWN: "Outcome unknown" };

// ---- Replace / Append preview ----

export interface PreviewLike {
  totalRows: number; validNew: number; duplicateRows: number; matchedExistingGuests: number; existingActive: number;
  lockedGuestsKept: number; lockedInvitedKept?: number; lockedNotInvitedKept?: number; failedKept: number; unknownKept: number; wouldSetAside: number; removedFromSession?: number; rejectedRows: number;
  errors: { row: number; error: string }[];
}

const guests = (n: number) => `${n} ${n === 1 ? "guest" : "guests"}`;

/** One line on what a choice would do */
export function answerLine(p: PreviewLike, mode: "REPLACE" | "APPEND"): string {
  const skipped = p.rejectedRows;
  const removed = p.wouldSetAside + (p.removedFromSession ?? 0);
  return [
    `${p.validNew} new`,
    p.matchedExistingGuests ? `${p.matchedExistingGuests} already on the event` : "",
    mode === "REPLACE" && removed ? `${removed} removed` : "no one removed",
    skipped ? `${skipped} ${skipped === 1 ? "row" : "rows"} skipped` : "",
  ].filter(Boolean).join(" · ");
}

/** The preview is a forecast: the real import checks again. When the two differ, say so plainly. */
export function previewDiscrepancy(p: PreviewLike | null | undefined, actual: { imported: number; archived?: number }): string | null {
  if (!p) return null;
  const diffs: string[] = [];
  if (actual.imported !== p.validNew) diffs.push(`${guests(actual.imported)} added (previewed ${p.validNew})`);
  if ((actual.archived ?? 0) !== p.wouldSetAside) diffs.push(`${guests(actual.archived ?? 0)} removed (previewed ${p.wouldSetAside})`);
  return diffs.length ? `The list changed while you were deciding, so the result differs from the preview: ${diffs.join("; ")}. Guests who were invited in the meantime are always kept.` : null;
}

/** True when the file holds nobody new and every guest in it has already been invited: the same list uploaded again after it was sent */
export function alreadyUploadedAndSent(p: Pick<PreviewLike, "validNew" | "matchedExistingGuests"> & { alreadyInvited?: number } | null | undefined): boolean {
  return !!p && p.validNew === 0 && p.matchedExistingGuests > 0 && (p.alreadyInvited ?? 0) >= p.matchedExistingGuests;
}

/** A list is named after the file it came from; show that name without the spreadsheet extension */
export const listDisplayName = (name: string): string => name.replace(/\.(xlsx|xls|csv)$/i, "").trim() || name;
