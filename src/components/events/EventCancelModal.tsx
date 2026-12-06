"use client";

import React, { useEffect, useState } from "react";
import PopupMessage from "@/components/common/PopupMessage";
import ModalClose from "@/components/common/ModalClose";
import { CancelEventResult, CancellationPreview, eventService } from "@/services/eventService";
import { previewLines } from "@/utils/cancellationSummary";

interface EventCancelModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventId: string;
  eventTitle?: string;
  onCancelled: (result: CancelEventResult) => void;
}

const REASON_MAX = 500;

/** Cancelling is permanent: the dialog says exactly what changes, who will be told, and asks for an explicit confirmation. */
export default function EventCancelModal({ isOpen, onClose, eventId, eventTitle, onCancelled }: EventCancelModalProps) {
  const [preview, setPreview] = useState<CancellationPreview | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAgreed(false);
    let live = true;
    eventService.getCancellationPreview(eventId)
      .then((res) => { if (!live) return; if (res.success && res.data) setPreview(res.data); else setPreviewFailed(true); })
      .catch(() => { if (live) setPreviewFailed(true); });
    return () => { live = false; };
  }, [isOpen, eventId]);

  // money has been spent once any invitation went out or any card was downloaded; when the numbers could not be loaded, play safe and ask
  const moneySpent = previewFailed || (!!preview && (preview.invitedGuests > 0 || (preview.cardsDownloaded ?? 0) > 0));

  if (!isOpen) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await eventService.cancelEvent(eventId, reason);
      if (res.success && res.data) onCancelled(res.data);
      else setError(res.message || "Could not cancel the event.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel the event.");
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="cancel-event-title">
      <div className="bg-white rounded-lg shadow-2xl max-w-lg w-full p-6 space-y-4 my-auto relative">
        <ModalClose onClick={onClose} disabled={busy} />
        <h3 id="cancel-event-title" className="pr-8 text-base font-medium text-gray-900">Cancel this event?</h3>
        <p className="text-sm text-[#4B4F52] break-words">You are about to cancel “{eventTitle || "this event"}”. <strong className="font-medium text-gray-900">You cannot undo this.</strong></p>

        {moneySpent && (
          <div className="rounded-md bg-[#FFF4E5] p-3 text-sm text-[#4B4F52] space-y-1.5" role="note">
            <p className="font-medium text-gray-900">You have already spent money on this event</p>
            <p>
              {[
                preview!.invitedGuests > 0 ? `Invitations were sent to ${preview!.invitedGuests} ${preview!.invitedGuests === 1 ? "guest" : "guests"}` : "",
                (preview!.cardsDownloaded ?? 0) > 0 ? `${preview!.cardsDownloaded} ${preview!.cardsDownloaded === 1 ? "card was" : "cards were"} downloaded` : "",
              ].filter(Boolean).join(" and ")}. You paid for these.
            </p>
            <p>Is the event only moving to another date? After invitations are sent or cards are downloaded, this event can no longer be changed. To hold it on a new date you would cancel this one and create a new event.</p>
          </div>
        )}

        <p className="text-sm font-medium text-gray-900">If you cancel:</p>
        <ul className="text-sm text-[#4B4F52] list-disc pl-5 space-y-1.5">
          <li>The event is closed for good. It cannot be opened again. To hold it anyway, you will have to create a new event and invite your guests again.</li>
          <li>Every guest pass (QR code) stops working straight away.</li>
          <li>You cannot send any more invitations. Guests cannot reply or change their answers.</li>
          <li>What was already recorded (who came, replies, reports) is kept so you can still look at it.</li>
        </ul>

        <div className="rounded-md border border-[#E0E0E0] bg-[#FAFAFA] p-3 text-sm text-[#4B4F52] space-y-1">
          <p className="font-medium text-gray-900">Who will be told</p>
          {preview ? previewLines(preview).map((line) => <p key={line}>{line}</p>) : previewFailed ? <p>We could not load the list of guests. Everyone who was sent an invitation will still be told.</p> : <p>Checking…</p>}
        </div>

        <label className="block text-sm">
          <span className="block text-gray-900 font-medium mb-1">Reason <span className="font-normal text-[#6B6B6B]">(optional, guests who were invited will see it)</span></span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value.slice(0, REASON_MAX))}
            rows={3}
            disabled={busy}
            className="w-full px-3 py-2 border border-[#E0E0E0] rounded-md text-sm focus:outline-none focus:border-black resize-none"
            placeholder="For example: the venue is no longer available"
          />
          <span className="block text-right text-xs text-[#6B6B6B]">{reason.length}/{REASON_MAX}</span>
        </label>

        {moneySpent && (
          <label className="flex items-start gap-2.5 text-sm text-gray-900 cursor-pointer">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} disabled={busy} className="mt-0.5 size-4 shrink-0 accent-[#E11D48] cursor-pointer" />
            <span>I agree. I understand that guest passes will stop working and this event cannot be used again. I know I can still ask for a refund, and if it is approved the administrator will return the money within 72 hours.</span>
          </label>
        )}
        {moneySpent && <p className="text-xs text-[#6B6B6B]">To ask for a refund, contact us from the Contact page after cancelling. Please keep the event name handy.</p>}

        <PopupMessage message={error} />
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-900 rounded-md text-sm font-medium cursor-pointer disabled:opacity-50">Keep the event</button>
          <button type="button" onClick={submit} disabled={busy || (moneySpent && !agreed) || (!preview && !previewFailed)} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-sm font-medium cursor-pointer disabled:opacity-50">{busy ? "Cancelling…" : "Cancel the event"}</button>
        </div>
      </div>
    </div>
  );
}
