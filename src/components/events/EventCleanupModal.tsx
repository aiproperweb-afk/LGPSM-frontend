"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { eventService } from "@/services/eventService";
import { copyText } from "@/utils/copyText";

interface EventCleanupModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventId: string;
  eventTitle?: string;
  onCleanupSuccess?: () => void;
  /** "delete" removes the event itself too ("Delete Event" on a past event); "cleanup" keeps the event record (admin) */
  mode?: "cleanup" | "delete";
}

// what goes with the event, and what stays, for each of the two ways of deleting
const GOES = {
  delete: ["Invitees", "Invitations and RSVP answers", "Sessions", "Check-in records", "Staff assignments", "Uploaded image"],
  cleanup: ["Invitees", "Invitations and RSVP answers", "Sessions", "Check-in records", "Staff assignments"],
};
const STAYS = {
  delete: "The activity log of who did what is kept. The event disappears from every list and report.",
  cleanup: "The event record, its activity log and all user accounts are kept.",
};

const Icon = ({ d, className }: { d: string; className: string }) => (
  <svg aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d={d} /></svg>
);
const TRASH = "M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m5 5v6m4-6v6";

// mounted only while open, so a title typed before never carries over to the next time
export default function EventCleanupModal(props: EventCleanupModalProps) {
  // on the page itself, so that no surrounding layout can move or shrink the overlay
  return props.isOpen ? createPortal(<CleanupDialog {...props} />, document.body) : null;
}

function CleanupDialog({
  onClose,
  eventId,
  eventTitle,
  onCleanupSuccess,
  mode = "cleanup",
}: EventCleanupModalProps) {
  const [clearing, setClearing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [typed, setTyped] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const canDelete = !!eventTitle && typed.trim() === eventTitle.trim();

  // Escape keeps the data, except while it is being deleted
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !clearing) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clearing, onClose]);

  const copyTitle = async () => {
    if (!eventTitle) return;
    if (!(await copyText(eventTitle))) { setErrorMessage("The title could not be copied. Please type it."); return; }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleClearData = async () => {
    setErrorMessage(null);
    setClearing(true);
    try {
      const res = mode === "delete" ? await eventService.deleteEventPermanently(eventId, typed) : await eventService.cleanupEventData(eventId, typed);
      if (res.success) {
        setClearing(false);
        if (onCleanupSuccess) {
          onCleanupSuccess();
        } else {
          onClose();
        }
      } else {
        setErrorMessage(res.message || res.error || "Failed to clear event operational data.");
        setClearing(false);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "An error occurred during cleanup.");
      setClearing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1020]/60 backdrop-blur-sm animate-overlay">
      <div role="alertdialog" aria-modal="true" aria-labelledby="cleanup-title" aria-describedby="cleanup-what" className="flex w-full max-w-[480px] max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-2xl bg-white text-left shadow-[0_24px_70px_rgba(11,16,32,0.35)] animate-modal">
        <div className="flex items-start gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#FEE4E2] text-[#D92D20] ring-8 ring-[#FEF3F2]">
            <Icon d={TRASH} className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 id="cleanup-title" className="text-lg font-semibold leading-6 text-[#101828]">{mode === "delete" ? "Delete this event permanently?" : "Delete this event's data permanently?"}</h3>
            <p className="mt-1 break-words text-sm font-medium text-[#475467]">{eventTitle || "Event"}</p>
          </div>
          <button type="button" onClick={onClose} disabled={clearing} aria-label="Close" className="-mr-1 -mt-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#98A2B3] transition-colors hover:bg-[#F2F4F7] hover:text-[#344054] disabled:opacity-40">
            <Icon d="M18 6 6 18M6 6l12 12" className="size-5" />
          </button>
        </div>

        <div className="min-h-0 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          <div id="cleanup-what" className="rounded-xl border border-[#FECDCA] bg-[#FFFBFA] p-4">
            <p className="text-sm font-semibold text-[#B42318]">This cannot be undone.</p>
            {mode === "cleanup" && <p className="mt-1 text-[13px] leading-5 text-[#7A271A]">This is different from closing an event. Closing keeps everything; this removes it for good.</p>}
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#667085]">What will be deleted</p>
            <ul className="mt-2 grid gap-x-4 gap-y-1.5 text-[13px] text-[#344054] sm:grid-cols-2">
              {GOES[mode].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Icon d="M18 6 6 18M6 6l12 12" className="size-3.5 shrink-0 text-[#D92D20]" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-3 flex gap-2 border-t border-[#FEE4E2] pt-3 text-[13px] leading-5 text-[#475467]">
              <Icon d="M20 6 9 17l-5-5" className="mt-0.5 size-3.5 shrink-0 text-[#079455]" />
              {STAYS[mode]}
            </p>
          </div>

          {/* not a wrapping label: a button inside one would take the label's click away from the box */}
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-[#344054]">
              <label htmlFor="confirm-event-title">Type the event title to confirm:</label>
              {eventTitle ? (
                <button type="button" onClick={copyTitle} aria-label={copied ? "Event title copied" : "Copy the event title"} title={copied ? "Copied" : "Copy to clipboard"} className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-[#F9FAFB] px-2 py-1 font-semibold text-[#101828] transition-colors hover:border-[#D0D5DD] hover:bg-[#F2F4F7]">
                  <span className="min-w-0 break-all text-left">{eventTitle}</span>
                  {copied
                    ? <Icon d="M20 6 9 17l-5-5" className="size-3.5 shrink-0 text-[#079455]" />
                    : <Icon d="M11 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" className="size-3.5 shrink-0 text-[#667085]" />}
                </button>
              ) : null}
              <span role="status" className="sr-only">{copied ? "Event title copied" : ""}</span>
            </div>
            <div className="relative mt-2">
              <input
                id="confirm-event-title"
                type="text"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && canDelete && !clearing) void handleClearData(); }}
                disabled={clearing}
                autoComplete="off"
                placeholder="Event title"
                className={`w-full rounded-lg border px-3.5 py-2.5 pr-10 text-sm text-[#101828] outline-none transition-shadow placeholder:text-[#98A2B3] ${canDelete ? "border-[#D92D20] ring-4 ring-[#FEE4E2]" : "border-[#D0D5DD] focus:border-[#98A2B3] focus:ring-4 focus:ring-[#F2F4F7]"}`}
              />
              {canDelete && <Icon d="M20 6 9 17l-5-5" className="absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[#D92D20]" />}
            </div>
          </div>

          {errorMessage && (
            <div role="alert" className="flex items-center gap-2 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] p-3 text-[13px] font-medium text-[#B42318]">
              <Icon d="M12 8v4m0 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z" className="size-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#EAECF0] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button type="button" autoFocus onClick={onClose} disabled={clearing} className="cursor-pointer rounded-lg border border-[#D0D5DD] bg-white px-5 py-2.5 text-sm font-semibold text-[#344054] transition-colors hover:bg-[#F9FAFB] disabled:opacity-50">
            Keep data
          </button>
          <button type="button" onClick={handleClearData} disabled={clearing || !canDelete} className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#D92D20] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B42318] disabled:cursor-not-allowed disabled:bg-[#F2F4F7] disabled:text-[#98A2B3]">
            {clearing
              ? <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              : <Icon d={TRASH} className="size-4" />}
            <span>{clearing ? "Deleting…" : "Delete permanently"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
