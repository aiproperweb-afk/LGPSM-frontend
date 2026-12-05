"use client";

import React from "react";
import ModalClose from "@/components/common/ModalClose";
import type { ImportMode, ImportPreview } from "@/services/inviteeService";
import { alreadyUploadedAndSent, answerLine } from "@/utils/inviteeLists";

interface Props {
  fileName: string;
  rowCount: number;
  /** Lists an invitation has already been dispatched from; null while it is being looked up */
  sentSets: number | null;
  /** The server's forecast for each choice (nothing is written to make it); null while it is being worked out */
  previews: { replace: ImportPreview | null; append: ImportPreview | null } | null;
  previewError?: string | null;
  busy?: boolean;
  /** The session the file is for; null when it is for the whole event */
  sessionName?: string | null;
  /** The event has more than one session */
  severalSessions?: boolean;
  onCancel: () => void;
  onChoose: (mode: ImportMode) => void;
}

export const ALREADY_SENT_MESSAGE = "You have already uploaded this list of invitees and they have already received their invitations, so there is nothing new to import. To invite more people, upload a file with new invitees.";
export const SENT_SETS_NOTICE = "Guests already invited are never removed.";

// Asked when an event already has invitees: replace them with the file (Yes), or keep them and add the file (No). A session's file only ever
// changes that session.
export default function ImportModeDialog({ fileName, rowCount, sentSets, previews, previewError, busy, sessionName, severalSessions, onCancel, onChoose }: Props) {
  // The same list again, after its invitations went out: nothing to import, so no choice is offered
  if (alreadyUploadedAndSent(previews?.append)) {
    return (
      <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="import-mode-title">
        <div className="bg-white rounded-lg max-w-lg w-full p-6 shadow-2xl space-y-4 overflow-y-auto max-h-[calc(100dvh-2rem)] relative">
          <ModalClose onClick={onCancel} />
          <h2 id="import-mode-title" className="pr-8 text-lg font-semibold text-[#15191C]">This list has already been uploaded</h2>
          <p className="text-sm text-[#6B6B6B] break-words">{fileName} · {rowCount} row{rowCount === 1 ? "" : "s"}</p>
          <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{ALREADY_SENT_MESSAGE}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="import-mode-title">
      <div className="bg-white rounded-lg max-w-lg w-full p-6 shadow-2xl space-y-4 overflow-y-auto max-h-[calc(100dvh-2rem)] relative">
        <ModalClose onClick={onCancel} disabled={busy} />
        <div>
          <h2 id="import-mode-title" className="pr-8 text-lg font-semibold text-[#15191C] break-words">{sessionName ? `Replace the invitees of “${sessionName}”?` : "Replace the existing invitees?"}</h2>
          <p className="text-sm text-[#6B6B6B] mt-1 break-words">{fileName} · {rowCount} row{rowCount === 1 ? "" : "s"}</p>
        </div>

        <p className="text-sm text-[#15191C]">
          <b>Yes</b> replaces them with this file. <b>No</b> keeps them and adds this file.
          {sessionName ? " Other sessions are not changed." : severalSessions ? " This file is for all sessions." : ""}
        </p>
        {sentSets !== null && sentSets > 0 && <p role="note" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{SENT_SETS_NOTICE}</p>}

        <div className="grid grid-cols-2 gap-3">
          {(["REPLACE", "APPEND"] as const).map((mode) => {
            const preview = mode === "REPLACE" ? previews?.replace : previews?.append;
            return (
              <div key={mode} className="space-y-1.5">
                <button type="button" disabled={busy} onClick={() => onChoose(mode)} className={`w-full rounded-md px-4 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60 ${mode === "REPLACE" ? "bg-[#1F65FF] hover:bg-[#1A56DB] text-white" : "border border-[#D0D5DD] bg-white hover:bg-gray-50 text-[#15191C]"}`}>{mode === "REPLACE" ? "Yes" : "No"}</button>
                <p className="text-xs text-[#6B6B6B] text-center" data-testid={`forecast-${mode}`}>{preview ? answerLine(preview, mode) : !previews && !previewError ? "Checking…" : ""}</p>
              </div>
            );
          })}
        </div>

        {previewError && <p role="status" className="text-xs text-[#6B6B6B]">{previewError}</p>}
        {previews?.replace && previews.replace.errors.length > 0 && (
          <details className="text-xs text-[#4B4F52]">
            <summary className="cursor-pointer font-medium">Rows with problems ({previews.replace.errors.length})</summary>
            <ul className="mt-1 space-y-0.5 list-disc pl-4">{previews.replace.errors.slice(0, 5).map((e) => <li key={`${e.row}-${e.error}`}>Row {e.row}: {e.error}</li>)}</ul>
          </details>
        )}

      </div>
    </div>
  );
}

