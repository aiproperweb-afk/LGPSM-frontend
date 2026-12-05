"use client";

import React from "react";
import LumiMark from "@/components/agent/LumiMark";

// Starting points on an empty conversation; picking one fills the box, so it can be changed before sending
export const STARTERS = [
  { title: "Create an event", note: "A conference with date, venue and host", message: "A conference called Soil Summit in Pune on 2 March 2031, 10am to 5pm, hosted by Soil Trust, contact 9876543210", icon: "M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zm7 7v5m-2.5-2.5h5", tint: "bg-[#EEF0FF] text-[#4F46E5]" },
  { title: "Plan a celebration", note: "A wedding reception, step by step", message: "I want to create a wedding reception", icon: "M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z", tint: "bg-[#FDEFF5] text-[#DB2777]" },
  { title: "Add sessions", note: "A one day workshop with two sessions", message: "Plan a one day workshop with two sessions", icon: "M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z", tint: "bg-[#E9F8F4] text-[#0F766E]" },
  { title: "Explore EventQRapp", note: "How it works, from invitation to entry", message: "How does EventQRapp work?", icon: "M12 3l2.3 5.7L20 11l-5.7 2.3L12 19l-2.3-5.7L4 11l5.7-2.3L12 3z", tint: "bg-[#FFF5E6] text-[#B45309]" },
];

const CAN_DO = ["Create, edit and cancel events", "Add or remove guests", "Add and assign staff", "Use your Excel list or card picture"];

/** The empty conversation: the mark, one question, the message box and a few places to start */
export default function LumiWelcome({ composer, onPick, error, working = false }: { composer: React.ReactNode; onPick: (message: string) => void; error?: string | null; working?: boolean }) {
  return (
    <div className="relative isolate min-h-full w-full overflow-hidden">
      {/* soft colour drifting behind the heading */}
      <div aria-hidden className="lumi-aurora pointer-events-none absolute left-1/2 top-0 -z-10 h-[460px] w-[820px] -translate-x-1/2" />
      <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col items-center justify-center px-6 py-14 text-center sm:py-20">
        <div className="relative flex size-36 items-center justify-center">
          <span aria-hidden className="lumi-halo absolute inset-0 rounded-full" />
          <LumiMark size={112} working={working} className="lumi-mark-hero relative" />
        </div>
        <h2 className="lumi-display mt-7 text-4xl font-bold text-[#000B2C] sm:text-[52px] sm:leading-[1.1]">Lumi</h2>
        <p className="lumi-display mt-3 text-xl font-medium text-[#2B3150] sm:text-[28px] sm:leading-9">What is on your mind today?</p>
        <p className="mt-4 max-w-xl text-base leading-7 text-[#5A6072]">
          Tell me <em className="italic text-[#3F3A8C]">in your own words</em>. I&apos;ll ask for anything missing, show you the plan, and change things only <strong className="font-bold text-[#000B2C]">after you approve</strong>.
        </p>
        <div className="mt-10 w-full">{composer}</div>
        {error && <p role="alert" className="mt-4 w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

        <div className="mt-12 grid w-full gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
          {STARTERS.map((s) => (
            <button key={s.title} type="button" onClick={() => onPick(s.message)} className="group flex cursor-pointer flex-col gap-3 rounded-2xl border border-[#E6E8F0] bg-white/80 p-5 text-left backdrop-blur transition-all hover:-translate-y-0.5 hover:border-[#C7CBF5] hover:shadow-[0_12px_30px_rgba(15,23,80,0.09)]">
              <span className={`flex size-10 items-center justify-center rounded-xl ${s.tint}`}>
                <svg aria-hidden className="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d={s.icon} /></svg>
              </span>
              <span className="lumi-display text-[15px] font-semibold text-[#000B2C]">{s.title}</span>
              <span className="text-[13px] leading-5 text-[#6B7080]">{s.note}</span>
            </button>
          ))}
        </div>

        <ul className="mt-12 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-[#4B5060]" aria-label="What I can do">
          {CAN_DO.map((item) => (
            <li key={item} className="inline-flex items-center gap-1.5">
              <svg aria-hidden className="size-4 text-[#4F46E5]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
              {item}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-[#8A8F9E]">Passwords, account settings, payments, invoices and sending invitations stay with you.</p>
      </div>
    </div>
  );
}
