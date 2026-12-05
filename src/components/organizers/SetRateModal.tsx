"use client";

import React, { useEffect, useState } from "react";
import Icon from "@/components/icons/Icon";
import ChannelRatesCard from "@/components/settings/ChannelRatesCard";
import { userService, type OrganizerRate } from "@/services/userService";
import { formatMoney } from "@/utils/money";
import { ratesLine, type ChannelRates } from "@/utils/channelRates";

/** Admin: prices per channel for one organizer. Without them, the platform prices (Settings, Price Rate) apply. */
export default function SetRateModal({ organizerId, organizerName, onClose, onSaved }: { organizerId: string; organizerName: string; onClose: () => void; onSaved?: (r: OrganizerRate) => void }) {
  const [rate, setRate] = useState<OrganizerRate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    userService.getOrganizerRate(organizerId).then((r) => {
      if (!live) return;
      if (r.success && r.data) setRate(r.data);
      else setError(r.message || "The prices could not be loaded.");
    });
    return () => { live = false; };
  }, [organizerId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const save = async (next: ChannelRates | null) => {
    setBusy(true); setError(null); setDone(null);
    const r = await userService.setOrganizerRates(organizerId, next);
    setBusy(false);
    if (r.success && r.data) {
      setRate(r.data);
      setDone(next === null ? "This organizer now uses the platform prices." : `${organizerName} is now charged: ${ratesLine(next, formatMoney)}.`);
      onSaved?.(r.data);
    } else setError(r.message || "The prices could not be saved, so they are unchanged.");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="set-rate-title">
      <div className="w-full max-w-[720px] bg-white border border-[#E5E5E5] rounded-lg overflow-y-auto max-h-[calc(100dvh-2rem)]">
        <div className="flex items-end gap-5 px-6 py-5 border-b border-[#E0E0E0]">
          <h2 id="set-rate-title" className="flex-1 min-w-0 text-base font-medium text-[#15191C] break-words">Set Rate for {organizerName}</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="shrink-0 cursor-pointer disabled:opacity-40"><Icon name="events/close" width={16} height={16} /></button>
        </div>
        <div className="px-6 py-5 space-y-4">
          <p className="text-sm text-[#4B4F52]">
            Every organizer is charged the platform prices{rate ? <> (<b>{ratesLine(rate.defaultChannelRates, formatMoney)}</b>)</> : ""} unless you give them their own. Prices set here apply to this organizer&apos;s events with nothing sent yet.
          </p>
          {rate && <ChannelRatesCard key={JSON.stringify(rate.channelRates)} title={rate.customChannelRates ? "Their own prices" : "Currently the platform prices"} rates={rate.channelRates} saving={busy} onSave={save} />}
          {rate?.customChannelRates && (
            <button type="button" onClick={() => save(null)} disabled={busy} className="text-xs text-[#1F65FF] underline cursor-pointer disabled:opacity-50">Remove this organizer&apos;s own prices (use the platform prices)</button>
          )}
          {done && <p role="status" className="text-sm font-medium text-[#15803D]">{done}</p>}
          {error && <p role="alert" className="text-sm text-[#D92D20]">{error}</p>}
        </div>
        <div className="flex items-center justify-end p-4 border-t border-[#E5E5E5]">
          <button type="button" onClick={onClose} disabled={busy} className="px-6 py-[11px] bg-white border border-[#DDD] rounded-lg text-base font-semibold text-black cursor-pointer disabled:opacity-50">Close</button>
        </div>
      </div>
    </div>
  );
}
