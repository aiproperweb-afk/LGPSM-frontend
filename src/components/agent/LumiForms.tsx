"use client";

// The forms Lumi puts in front of the person: the questions it still needs answered, a decision to make, and how the work is going.
import React from "react";
import type { AgentQuestion, AgentStep } from "@/services/agentService";
import { readyToSend, stepWords } from "@/utils/agentChat";

const inputTypeOf = (q: AgentQuestion) => ({ date: "date", time: "time", number: "number", phone: "tel", text: "text", choice: "text" }[q.type]);

const field = "h-12 w-full rounded-xl border border-[#DDE1EC] bg-white px-4 text-[15px] text-[#15191C] placeholder-[#9AA0AE] transition-shadow focus:border-[#6D5EF0] focus:outline-none focus:ring-4 focus:ring-[#6D5EF0]/15 disabled:opacity-60";
const card = "overflow-hidden rounded-3xl border border-[#E3E5F0] bg-white shadow-[0_18px_44px_rgba(31,28,100,0.09)] sm:ml-11";
const strip = <div aria-hidden className="h-1 w-full bg-gradient-to-r from-[#FF4D6D] via-[#8B5CF6] to-[#3A86FF]" />;
const solid = "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#6D28D9] px-6 py-3 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(79,70,229,0.28)] transition-all hover:-translate-y-px hover:shadow-[0_12px_26px_rgba(79,70,229,0.34)] cursor-pointer disabled:translate-y-0 disabled:cursor-not-allowed disabled:bg-none disabled:bg-[#E7E9F2] disabled:text-[#9AA3B2] disabled:shadow-none";
const plain = "inline-flex items-center justify-center gap-2 rounded-xl border bg-white px-6 py-3 text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50";

const Tick = ({ className = "size-3.5" }: { className?: string }) => (
  <svg aria-hidden className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
);

/** One question: options to pick, and a box (or a date or time picker) to answer in when something else may be given */
function QuestionField({ q, number, value, onChange, disabled }: { q: AgentQuestion; number: number; value: string; onChange: (v: string) => void; disabled: boolean }) {
  const picked = q.options.some((o) => o.value === value);
  const answered = value.trim() !== "";
  return (
    <fieldset className="flex gap-3.5" disabled={disabled}>
      <span aria-hidden className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${answered ? "bg-emerald-600 text-white" : "bg-[#EEF0FF] text-[#4F46E5]"}`}>{answered ? <Tick /> : number}</span>
      <div className="min-w-0 flex-1 space-y-3">
        <legend className="contents">
          <span className="mb-3 block pt-0.5 text-[15px] font-bold leading-6 text-[#000B2C]">{q.text}{q.required ? <span className="text-rose-500"> *</span> : <span className="ml-2 text-xs font-normal italic text-[#8A8F9E]">optional</span>}</span>
        </legend>
        {q.options.length > 0 && (
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={q.header}>
            {q.options.map((o) => {
              const on = value === o.value;
              return (
                <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)} className={`inline-flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-left text-sm transition-all cursor-pointer ${on ? "border-[#6D5EF0] bg-[#F1EFFF] font-semibold text-[#3B2FB5] ring-2 ring-[#6D5EF0]/20" : "border-[#DDE1EC] bg-white text-[#15191C] hover:border-[#B9B3F5] hover:bg-[#FAF9FF]"}`}>
                  <span aria-hidden className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${on ? "border-[#6D5EF0] bg-[#6D5EF0] text-white" : "border-[#C6CAD8]"}`}>{on && <Tick className="size-2.5" />}</span>
                  {o.label}
                </button>
              );
            })}
          </div>
        )}
        {(q.allow_custom || q.options.length === 0) && (
          <input
            aria-label={`${q.header}: type your own answer`}
            type={inputTypeOf(q)}
            inputMode={q.type === "number" ? "numeric" : q.type === "phone" ? "tel" : undefined}
            value={picked ? "" : value}
            placeholder={q.options.length ? "Or type your own" : q.type === "phone" ? "10-digit number" : "Type your answer"}
            onChange={(e) => onChange(e.target.value)}
            className={field}
          />
        )}
      </div>
    </fieldset>
  );
}

/** The round of questions: what is saved already, how far along it is, and the answers still needed */
export function QuestionsCard({ title, questions, answers, collected, remaining, busy, onAnswer, onSubmit }: {
  title: string;
  questions: AgentQuestion[];
  answers: Record<string, string>;
  collected: [string, string][];
  /** how many details are still missing */
  remaining: number;
  busy: boolean;
  onAnswer: (id: string, value: string) => void;
  onSubmit: () => void;
}) {
  const total = collected.length + remaining;
  const percent = total > 0 ? Math.round((collected.length / total) * 100) : 0;
  const filled = questions.filter((q) => (answers[q.id] ?? "").trim() !== "").length;
  return (
    <form className={card} onSubmit={(e) => { e.preventDefault(); if (readyToSend(questions, answers)) onSubmit(); }}>
      {strip}
      <div className="space-y-3 border-b border-[#EDEEF5] px-5 py-4 sm:px-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="lumi-display text-base font-bold text-[#000B2C]">{title}</h3>
          {total > 0 && <p className="text-[13px] text-[#6B7080]"><strong className="font-bold text-[#4F46E5]">{percent}%</strong> complete · <em className="italic">{remaining} left</em></p>}
        </div>
        {total > 0 && (
          <div role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEDF6]">
            <div className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#3A86FF] transition-all duration-500 ease-out" style={{ width: `${Math.max(percent, 4)}%` }} />
          </div>
        )}
        {collected.length > 0 && (
          <dl className="grid gap-x-6 gap-y-2 rounded-2xl bg-[#F8F8FD] px-4 py-3 sm:grid-cols-2" aria-label="Saved so far">
            {collected.map(([k, v]) => (
              <div key={k} className="flex min-w-0 items-start gap-2 text-[13px] leading-5">
                <span className="mt-0.5 text-emerald-600"><Tick /></span>
                <dt className="shrink-0 font-bold text-[#000B2C]">{k}:</dt>
                <dd className="min-w-0 break-words italic text-[#3F3A8C]">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="space-y-7 px-5 py-6 sm:px-7">
        {questions.map((q, i) => <QuestionField key={q.id} q={q} number={i + 1} value={answers[q.id] ?? ""} onChange={(v) => onAnswer(q.id, v)} disabled={busy} />)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EDEEF5] bg-[#FCFCFF] px-5 py-4 sm:px-7">
        <p className="text-[13px] text-[#6B7080]"><strong className="font-bold text-[#000B2C]">{filled} of {questions.length}</strong> answered · <em className="italic">you can also attach a file below</em></p>
        <button type="submit" disabled={busy || !readyToSend(questions, answers)} className={solid}>
          Continue
          <svg aria-hidden className="size-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M5 12h14m-6-6l6 6-6 6" /></svg>
        </button>
      </div>
    </form>
  );
}

// which choice goes ahead (drawn solid), and which turns the work down (drawn in red)
const GOES_AHEAD = /^(approve|try again|yes)\b/i;
const TURNS_DOWN = /^(reject|discard|delete|stop)\b/i;

export function DecisionCard({ question, busy, onChoose }: { question: AgentQuestion; busy: boolean; onChoose: (option: { value: string; label: string }) => void }) {
  return (
    <div className={card}>
      {strip}
      <div className="space-y-5 px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex items-start gap-3.5">
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[#EEF0FF] text-[#4F46E5]">
            <svg className="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m5 2a8 8 0 11-16 0 8 8 0 0116 0z" /></svg>
          </span>
          <div className="min-w-0">
            <p className="text-xs italic text-[#8A8F9E]">Your decision</p>
            <p className="text-[15px] font-bold leading-6 text-[#000B2C]">{question.text}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          {question.options.map((o) => (
            <button key={o.value} type="button" disabled={busy} onClick={() => onChoose(o)} className={GOES_AHEAD.test(o.label) ? solid : `${plain} ${TURNS_DOWN.test(o.label) ? "border-rose-200 text-rose-700 hover:bg-rose-50" : "border-[#DDE1EC] text-[#15191C] hover:bg-[#F7F7FC]"}`}>{o.label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

const TONE: Record<AgentStep["status"], string> = { done: "bg-emerald-100 text-emerald-700", failed: "bg-rose-100 text-rose-700", unknown: "bg-amber-100 text-amber-800", pending: "bg-[#EEF0FF] text-[#4F46E5]" };
const GLYPH: Record<AgentStep["status"], string> = { done: "✓", failed: "✕", unknown: "?", pending: "…" };

/** What has been created so far, step by step */
export function StepsCard({ steps }: { steps: AgentStep[] }) {
  const done = steps.filter((s) => s.status === "done").length;
  return (
    <div className={card}>
      <div className="flex items-baseline justify-between gap-3 border-b border-[#EDEEF5] px-5 py-3.5 sm:px-7">
        <h3 className="lumi-display text-sm font-bold text-[#000B2C]">Progress</h3>
        <p className="text-[13px] italic text-[#6B7080]">{done} of {steps.length} done</p>
      </div>
      <ul aria-label="Progress" className="divide-y divide-[#F0F1F7]">
        {steps.map((s) => (
          <li key={s.key} className="flex items-center gap-3 px-5 py-3 text-sm sm:px-7">
            <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${TONE[s.status]}`}>{GLYPH[s.status]}</span>
            <span className="min-w-0 flex-1 break-words text-[#15191C]">{s.label}</span>
            <span className="text-xs italic text-[#6B7080]">{stepWords(s.status)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
