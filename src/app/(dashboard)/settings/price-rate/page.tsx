"use client";

import PageHeader from "@/components/common/PageHeader";
import PopupMessage from "@/components/common/PopupMessage";
import React, { useCallback, useEffect, useState } from "react";
import ChannelRatesCard from "@/components/settings/ChannelRatesCard";
import { RATE_FIELDS, type ChannelRates } from "@/utils/channelRates";
import GstCard from "@/components/settings/GstCard";
import PriceHistoryTable from "@/components/settings/PriceHistoryTable";
import { PriceHistoryRecord } from "@/types/priceRate";
import { platformSettingsService, PricingSettings } from "@/services/platformSettingsService";

const toHistory = (history: PricingSettings["history"]): PriceHistoryRecord[] =>
  history.map((change, index) => ({
    id: change._id,
    dateTime: new Date(change.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
    previousRate: change.previousRate,
    newRate: change.newRate,
    changeType: change.previousRate !== null && change.newRate < change.previousRate ? "Decrease" : "Increase",
    // newest first: only the latest change is the rate in force
    status: index === 0 ? "Active" : "Suspended",
  }));

export default function PriceRateSettingsPage() {
  const [pricing, setPricing] = useState<PricingSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await platformSettingsService.getPricing();
    if (res.success && res.data) { setPricing(res.data); setError(null); }
    else setError(res.message || "The current rate could not be loaded.");
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const handleSaveRates = async (rates: ChannelRates) => {
    if (saving) return;
    setSaving(true);
    const res = await platformSettingsService.updateRates(rates);
    if (res.success && res.data) { setPricing(res.data); setError(null); setNotice(`Saved: ${RATE_FIELDS.map((f) => `${f.label} ₹${rates[f.key]}`).join(", ")}. They apply to new events and to events with nothing sent yet; events already sent keep their prices.`); }
    else setError(res.message || "The prices could not be saved, so they are unchanged.");
    setSaving(false);
  };

  const handleSaveGst = async (gst: number) => {
    if (saving) return;
    setSaving(true);
    const res = await platformSettingsService.updateGst(gst);
    if (res.success && res.data) { setPricing(res.data); setError(null); setNotice(`GST is now ${gst}%. It applies to bills made from now on.`); }
    else setError(res.message || "GST could not be saved, so it is unchanged.");
    setSaving(false);
  };

  return (
    <div className="w-full min-h-full bg-white">
      {/* Header */}
      <PageHeader title="Price Rate Settings" />

      {/* Page Content */}
      <div className="px-4 sm:px-6 pt-7 w-full space-y-6 pb-24">
        <p className="text-xs text-[#4B4F52]">
          New prices apply to new events and to existing events with nothing sent or paid yet; the others keep the prices they started with. A
          guest who has had one channel and then gets the other pays the difference up to the Email + WhatsApp price. Sending again on a
          channel already received costs nothing.
        </p>
        <PopupMessage message={error} onClose={() => setError(null)} />
        <PopupMessage message={notice} type="success" title="Prices updated" onClose={() => setNotice(null)} />
        {pricing && <ChannelRatesCard key={JSON.stringify(pricing.channelRates)} title="Prices per guest" rates={pricing.channelRates} saving={saving} onSave={handleSaveRates} />}
        {pricing && <GstCard key={pricing.gstPercent} current={pricing.gstPercent} saving={saving} onSave={handleSaveGst} />}
        <h2 className="text-sm font-medium text-[#4B4F52]">Changes to the WhatsApp price</h2>
        <PriceHistoryTable history={pricing ? toHistory(pricing.history) : []} />
      </div>
    </div>
  );
}
