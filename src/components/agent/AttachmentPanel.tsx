"use client";

// What to do with a file attached in the Event Assistant. The file goes straight to the platform, with the person's own sign-in: guest lists
// and pictures are never sent to the assistant or to its AI model.
import React, { useEffect, useState } from "react";
import Link from "next/link";
import CustomDropdown from "@/components/common/CustomDropdown";
import { eventService } from "@/services/eventService";
import { inviteeService, type ImportPreview } from "@/services/inviteeService";
import { mediaService } from "@/services/mediaService";
import { templateService } from "@/services/templateService";
import { eventChoices, type EventChoice } from "@/utils/agentChat";

export type CardUse = "DIGITAL" | "BOTH";
export interface HeldCard { templateId: string; invitationType: CardUse; fileName: string }
export const cardUseWords = (use: CardUse): string => (use === "BOTH" ? "Print and Digital both" : "Digital only");

/** The value of the target list that means "the event this chat is about to create" */
const NEW_EVENT = "new";

const primary = "px-4 py-2 bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold rounded-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
const secondary = "px-4 py-2 border border-[#D0D5DD] bg-white text-sm font-semibold rounded-md cursor-pointer hover:bg-gray-50 disabled:opacity-50";

/** Puts an uploaded design on an event as its card */
export async function putCardOn(eventId: string, card: HeldCard): Promise<{ ok: boolean; message: string }> {
  const res = await eventService.updateEvent(eventId, { templateId: card.templateId, invitationType: card.invitationType });
  return res.success
    ? { ok: true, message: `Done. ${card.fileName} is now this event's card (${cardUseWords(card.invitationType)}).` }
    : { ok: false, message: `The card was not changed. ${res.message || "Please try again from the event's page."} Your upload is saved in Templates.` };
}

interface Props {
  file: File;
  kind: "guests" | "image";
  /** an event is being created in this chat */
  creating: boolean;
  defaultEventId?: string | null;
  /** what was done, to show in the chat */
  onDone: (said: string, answer: string) => void;
  /** a card to put on the event once the chat has created it */
  onHold: (card: HeldCard) => void;
  onCancel: () => void;
}

export default function AttachmentPanel({ file, kind, creating, defaultEventId, onDone, onHold, onCancel }: Props) {
  const [events, setEvents] = useState<EventChoice[] | null>(null);
  const [target, setTarget] = useState(creating && kind === "image" ? NEW_EVENT : defaultEventId || "");
  const [use, setUse] = useState<CardUse | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [hasSessions, setHasSessions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picture, setPicture] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void eventService.getEvents().then((res) => {
      if (!live) return;
      setEvents(res.success ? eventChoices(res.data) : []);
      if (!res.success) setError(res.message || "Your events could not be read.");
    });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (kind !== "image") return;
    const url = URL.createObjectURL(file);
    queueMicrotask(() => setPicture(url));
    return () => URL.revokeObjectURL(url);
  }, [file, kind]);

  const title = events?.find((e) => e.value === target)?.title ?? "";
  const choose = (value: string) => { setTarget(value); setPreview(null); setHasSessions(false); setError(null); };

  // the platform reads the file and says what it would add; nothing is written yet
  const check = async () => {
    setBusy(true);
    setError(null);
    const counts = await eventService.getEventCounts(target);
    if (!counts.success || !counts.data) { setBusy(false); setError(counts.message || "The event could not be read."); return; }
    if (counts.data.sessions > 0) { setBusy(false); setHasSessions(true); return; }
    const res = await inviteeService.importExcel(target, file, undefined, "APPEND", { dryRun: true });
    setBusy(false);
    if (!res.success || !res.data?.preview) { setError(res.message || "This file could not be read."); return; }
    setPreview(res.data.preview);
  };

  const addGuests = async () => {
    setBusy(true);
    setError(null);
    const res = await inviteeService.importExcel(target, file, undefined, "APPEND");
    setBusy(false);
    if (!res.success || !res.data) { setError(res.message || "The guest list could not be imported."); return; }
    const d = res.data;
    const parts = [`${d.imported} guest(s) added`];
    if (d.duplicateCount) parts.push(`${d.duplicateCount} duplicate row(s) skipped`);
    if (d.rejected) parts.push(`${d.rejected} row(s) rejected`);
    onDone(`Add the guests in ${file.name} to ${title}`, `${parts.join(", ")}. No invitations were sent.`);
  };

  const applyImage = async () => {
    if (!use) return;
    setBusy(true);
    setError(null);
    const stored = await mediaService.uploadImage(file, "TEMPLATE");
    const made = stored.success && stored.data ? await templateService.uploadOwnTemplate({ imageKey: stored.data.key }) : null;
    if (!made?.success || !made.data) { setBusy(false); setError(made?.message || stored.message || "The picture could not be uploaded."); return; }
    const card: HeldCard = { templateId: String(made.data._id || (made.data as { id?: string }).id), invitationType: use, fileName: file.name };
    if (target === NEW_EVENT) { setBusy(false); onHold(card); return; }
    const result = await putCardOn(target, card);
    setBusy(false);
    if (!result.ok) { setError(result.message); return; }
    onDone(`Use ${file.name} as the card of ${title} (${cardUseWords(use)})`, result.message);
  };

  return (
    <div role="group" aria-label={`Attached file ${file.name}`} className="mb-3 rounded-xl border border-brand-primary/30 bg-[#F4F7FF] p-4 space-y-3 text-left max-h-[50vh] overflow-y-auto">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the file just picked */}
        {picture && <img src={picture} alt="" className="size-14 shrink-0 rounded-md border border-[#E0E0E0] object-cover bg-white" />}
        <p className="min-w-0 flex-1 break-words text-sm font-semibold text-[#15191C]">{file.name}</p>
        <button type="button" onClick={onCancel} disabled={busy} className="text-xs font-semibold text-[#6B6B6B] hover:text-[#15191C] cursor-pointer disabled:opacity-50">Remove</button>
      </div>

      {kind === "image" && (
        <fieldset className="space-y-2" disabled={busy}>
          <legend className="text-sm text-[#15191C]">How will this card be used?</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How the card is used">
            {(["DIGITAL", "BOTH"] as const).map((value) => (
              <button key={value} type="button" role="radio" aria-checked={use === value} onClick={() => setUse(value)} className={use === value ? primary : secondary}>{cardUseWords(value)}</button>
            ))}
          </div>
          {use === "BOTH" && <p className="text-xs text-[#6B6B6B]">Each printed card gets that guest&apos;s entry QR code near the bottom of your picture, so keep that area clear.</p>}
        </fieldset>
      )}

      <div className="space-y-1">
        <p className="text-sm text-[#15191C]">{kind === "guests" ? "Add these guests to" : "Use it for"}</p>
        {/* the box sits at the foot of the screen, so the list opens upwards, outside the panel's own scrolling */}
        <CustomDropdown
          ariaLabel={kind === "guests" ? "Event to add the guests to" : "Event to use the card for"}
          value={target}
          onChange={choose}
          options={[...(kind === "image" ? [{ value: NEW_EVENT, label: "The event I create in this chat" }] : []), ...(events ?? [])]}
          placeholder={events ? "Choose an event" : "Reading your events…"}
          emptyMessage={events ? "You have no open events" : "Reading your events…"}
          disabled={busy}
          portal
          portalPlacement="top"
        />
      </div>

      {hasSessions && <p className="text-sm text-amber-900">This event has sessions. <Link href={`/events/${target}/invitees`} className="underline font-medium">Upload the file on its Guests page</Link>, where you can choose the session.</p>}
      {preview && (
        <p className="text-sm text-[#15191C]">
          {preview.validNew} new guest(s) will be added to {title}.
          {preview.matchedExistingGuests > 0 && ` ${preview.matchedExistingGuests} are already on the list.`}
          {preview.duplicateRows > 0 && ` ${preview.duplicateRows} repeated row(s) will be skipped.`}
          {preview.rejectedRows > 0 && ` ${preview.rejectedRows} row(s) have errors and will not be added${preview.errors[0] ? ` (row ${preview.errors[0].row}: ${preview.errors[0].error})` : ""}.`}
        </p>
      )}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}

      {kind === "image" ? (
        <button type="button" onClick={() => void applyImage()} disabled={busy || !use || !target} className={primary}>{busy ? "Uploading…" : "Use this card"}</button>
      ) : preview ? (
        <button type="button" onClick={() => void addGuests()} disabled={busy || preview.validNew === 0} className={primary}>{busy ? "Adding…" : `Add ${preview.validNew} guest(s)`}</button>
      ) : (
        <button type="button" onClick={() => void check()} disabled={busy || !target || hasSessions} className={primary}>{busy ? "Checking…" : "Check the file"}</button>
      )}
    </div>
  );
}
