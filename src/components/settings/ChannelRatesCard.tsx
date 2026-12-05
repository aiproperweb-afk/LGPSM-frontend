"use client";

import React, { useState } from "react";
import { formatMoney } from "@/utils/money";
import { MAX_RATE, RATE_FIELDS, ratesProblem, type ChannelRates } from "@/utils/channelRates";

interface Props {
  title: string;
  /** the prices in force */
  rates: ChannelRates;
  saving?: boolean;
  onSave: (rates: ChannelRates) => void;
}

/** Super Admin only: the price per guest for each way of inviting */
export default function ChannelRatesCard({ title, rates, saving = false, onSave }: Props) {
  const [edited, setEdited] = useState<Partial<Record<keyof ChannelRates, string>>>({});
  const text = (key: keyof ChannelRates) => edited[key] ?? String(rates[key]);
  const next = Object.fromEntries(RATE_FIELDS.map(({ key }) => [key, text(key).trim() === "" ? NaN : Number(text(key))])) as unknown as ChannelRates;
  const problem = ratesProblem(next);
  const changed = RATE_FIELDS.some(({ key }) => next[key] !== rates[key]);

  return (
    <form className="bg-white rounded-lg border border-[#E0E0E0] p-6 space-y-4" onSubmit={(e) => { e.preventDefault(); if (!problem && !saving) { onSave(next); setEdited({}); } }}>
      <div>
        <h2 className="text-xl font-medium text-[#15191C]">{title}</h2>
        <p className="text-xs text-[#4B4F52] mt-0.5">Price per guest for each way of inviting, before GST.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {RATE_FIELDS.map(({ key, label }) => (
          <label key={key} className="block rounded-md bg-[#F7F7F7] p-4">
            <span className="block text-sm font-medium text-[#4B4F52]">{label}</span>
            <span className="mt-2 flex items-center gap-1.5">
              <span className="text-xl font-semibold text-[#1F65FF]">₹</span>
              <input type="number" inputMode="decimal" min={0} max={MAX_RATE} step="0.01" value={text(key)} aria-label={`${label} price per guest in rupees`}
                onChange={(e) => setEdited((v) => ({ ...v, [key]: e.target.value }))}
                className="w-full min-w-0 h-10 px-2 border border-[#E0E0E0] rounded-md text-base font-semibold text-[#15191C] bg-white focus:outline-none focus:border-[#1F65FF]" />
            </span>
            <span className="mt-1 block text-xs text-[#6B6B6B]">Now {formatMoney(rates[key])}</span>
          </label>
        ))}
      </div>
      {problem && <p role="alert" className="text-sm text-[#D92D20]">{problem}</p>}
      <div className="flex justify-end">
        <button type="submit" disabled={saving || !!problem || !changed} className="px-5 py-2.5 bg-[#1F65FF] text-white text-sm font-semibold rounded-md hover:bg-[#1A56DB] disabled:opacity-50 disabled:cursor-not-allowed">
          {saving ? "Saving..." : "Save prices"}
        </button>
      </div>
    </form>
  );
}
