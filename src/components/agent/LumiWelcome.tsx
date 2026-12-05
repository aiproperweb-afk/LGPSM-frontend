"use client";

import React from "react";
import LumiMark from "@/components/agent/LumiMark";

// Starting points on an empty conversation; picking one fills the box, so it can be changed before sending
export const STARTERS = [
  { title: "Create an event", note: "A conference with date, venue and host", message: "A conference called Soil Summit in Pune on 2 March 2031, 10am to 5pm, hosted by Soil Trust, contact 9876543210", icon: ["M8 2v4", "M16 2v4", "M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8", "M3 10h18", "M16 19h6", "M19 16v6"], color: "text-[#4F46E5]" },
  { title: "Plan a celebration", note: "A wedding reception, step by step", message: "I want to create a wedding reception", icon: ["M5.8 11.3 2 22l10.7-3.79", "M4 3h.01", "M22 8h.01", "M15 2h.01", "M22 20h.01", "m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10", "m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11-.11.7-.72 1.22-1.43 1.22H17", "m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7", "M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z"], color: "text-[#DB2777]" },
  { title: "Add sessions", note: "A one day workshop with two sessions", message: "Plan a one day workshop with two sessions", icon: ["M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5", "M16 2v4", "M8 2v4", "M3 10h5", "M17.5 17.5 16 16.3V14", "M16 22a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z"], color: "text-[#0F766E]" },
  { title: "Explore EventQRapp", note: "How it works, from invitation to entry", message: "How does EventQRapp work?", icon: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z", "m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"], color: "text-[#B45309]" },
];

const CAN_DO = ["Create, edit and cancel events", "Add or remove guests", "Add and assign staff", "Use your Excel list or card picture"];

/** The empty conversation: the mark, one question, the message box and a few places to start */
export default function LumiWelcome({ composer, onPick, error, working = false }: { composer: React.ReactNode; onPick: (message: string) => void; error?: string | null; working?: boolean }) {
  return (
    // sized from the room it is given (see .lumi-welcome); it scrolls only on a screen too small for even the essentials
    <div className="lumi-welcome relative isolate h-full w-full overflow-hidden">
      {/* soft colour drifting behind the heading */}
      <div aria-hidden className="lumi-aurora pointer-events-none -z-10"><span /><span /><span /><span /></div>
      <div className="h-full overflow-y-auto overflow-x-hidden">
      <div className="lumi-stage mx-auto flex min-h-full w-full max-w-4xl flex-col items-center justify-center text-center">
        <div className="lumi-hero relative flex shrink-0 items-center justify-center">
          <span aria-hidden className="lumi-hero-light lumi-halo" />
          <span aria-hidden className="lumi-hero-light lumi-bloom" />
          <LumiMark size={124} working={working} className="lumi-mark-hero relative" />
        </div>
        <h2 className="lumi-display lumi-title font-bold text-[#000B2C]">Lumi</h2>
        <p className="lumi-display lumi-question font-medium text-[#2B3150]">What is on your mind today?</p>
        <p className="lumi-intro max-w-xl text-[#5A6072]">
          Tell me <em className="italic text-[#3F3A8C]">in your own words</em>. I&apos;ll ask for anything missing, show you the plan, and change things only <strong className="font-bold text-[#000B2C]">after you approve</strong>.
        </p>
        <div className="lumi-composer w-full">{composer}</div>
        {error && <p role="alert" className="mt-4 w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

        <div className="lumi-starters grid w-full shrink-0 text-left sm:grid-cols-2 lg:grid-cols-4">
          {STARTERS.map((s) => (
            <button key={s.title} type="button" onClick={() => onPick(s.message)} className="lumi-starter group flex min-w-0 cursor-pointer flex-col rounded-2xl border border-[#E6E8F0] bg-white/80 text-left backdrop-blur transition-all hover:-translate-y-0.5 hover:border-[#C7CBF5] hover:shadow-[0_12px_30px_rgba(15,23,80,0.09)]">
              <svg aria-hidden className={`lumi-starter-icon size-7 transition-transform group-hover:scale-110 ${s.color}`} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                {s.icon.map((d) => <path key={d} d={d} />)}
              </svg>
              <span className="lumi-display min-w-0 text-[14px] font-semibold leading-5 text-[#000B2C] sm:text-[15px]">{s.title}</span>
              <span className="lumi-starter-note text-[13px] leading-5 text-[#6B7080]">{s.note}</span>
            </button>
          ))}
        </div>

        <div className="lumi-can w-full">
        <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-[#4B5060]" aria-label="What I can do">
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
      </div>
    </div>
  );
}
