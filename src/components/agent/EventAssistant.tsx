"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { agentService, type AgentQuestion, type AgentReply } from "@/services/agentService";
import { answersFor, bubbleText, eventPath, finished, isDecision, panelFor, readyToSend, stepMark, stepWords, threadKey } from "@/utils/agentChat";
import { useAuth } from "@/context/AuthContext";

type Bubble = { role: "user" | "assistant"; text: string };

// Starting points shown on an empty conversation; picking one fills the box so it can be changed before sending
const EXAMPLES = [
  "A conference called Soil Summit in Pune on 2 March 2031, 10am to 5pm, hosted by Soil Trust, contact 9876543210",
  "I want to create a wedding reception",
  "Plan a one day workshop with two sessions",
];

const optionClass = (on: boolean) =>
  `px-3.5 py-2 rounded-md border text-sm text-left cursor-pointer transition-colors ${on ? "border-brand-primary bg-[#E5ECFF] text-brand-primary font-semibold" : "border-[#E0E0E0] bg-white text-[#15191C] hover:bg-gray-50"}`;
const inputClass = "w-full h-[44px] px-3.5 text-sm bg-[#FAFAFA] border border-[#E0E0E0] rounded-md focus:outline-none focus:border-black";
const primary = "px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold rounded-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

/** The assistant's mark beside what it says */
function AssistantMark({ className = "size-8" }: { className?: string }) {
  return (
    <span aria-hidden className={`${className} shrink-0 rounded-full bg-[#E5ECFF] text-brand-primary flex items-center justify-center`}>
      <svg className="size-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.9 9.9 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
    </span>
  );
}

const inputTypeOf = (q: AgentQuestion) => ({ date: "date", time: "time", number: "number", phone: "tel", text: "text", choice: "text" }[q.type]);

/** One question: options to pick, and a box (or a date or time picker) to answer in when something else may be given */
function QuestionField({ q, value, onChange, disabled }: { q: AgentQuestion; value: string; onChange: (v: string) => void; disabled: boolean }) {
  const picked = q.options.some((o) => o.value === value);
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-sm font-medium text-[#15191C]">{q.text}{q.required && <span className="text-red-500"> *</span>}</legend>
      {q.options.length > 0 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={q.header}>
          {q.options.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={optionClass(value === o.value)}>{o.label}</button>
          ))}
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
          className={inputClass}
        />
      )}
    </fieldset>
  );
}

export default function EventAssistant() {
  const { user } = useAuth();
  const userId = user?._id || "";
  const [threadId, setThreadId] = useState<string | null>(null);
  const [reply, setReply] = useState<AgentReply | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [text, setText] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const remember = (id: string | null) => {
    try { if (id) localStorage.setItem(threadKey(userId), id); else localStorage.removeItem(threadKey(userId)); } catch { /* storage may be blocked: the conversation just is not offered again */ }
  };

  // Coming back to an unfinished conversation (a reload, another day, a dropped connection) shows where it stood
  const restore = useCallback(async () => {
    let id: string | null = null;
    try { id = localStorage.getItem(threadKey(userId)); } catch { /* none */ }
    if (!id) { setRestoring(false); return; }
    const res = await agentService.read(id);
    if (res.ok && !finished(res.reply)) {
      setThreadId(id);
      setReply(res.reply);
      setBubbles((res.reply.history ?? []).filter((m) => m.role === "user" || m.role === "assistant").map((m) => ({ role: m.role as "user" | "assistant", text: m.content })));
      setError(null);
    } else if (!res.ok && res.status !== 0) {
      remember(null);
    } else if (!res.ok) {
      setThreadId(id);
      setError(res.message);
    }
    setRestoring(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => { if (userId) void restore(); }, [userId, restore]);
  useEffect(() => { if (bubbles.length) endRef.current?.scrollIntoView({ block: "end" }); }, [bubbles, reply, busy]);

  const take = (res: Awaited<ReturnType<typeof agentService.start>>, said: string) => {
    if (!res.ok) { setError(res.message); return false; }
    setError(null);
    setThreadId(res.reply.thread_id);
    setReply(res.reply);
    setAnswers({});
    setBubbles((b) => [...b, { role: "user", text: said }, { role: "assistant", text: bubbleText(res.reply) }]);
    remember(finished(res.reply) ? null : res.reply.thread_id);
    return true;
  };

  const say = async (message: string) => {
    const clean = message.trim();
    if (!clean || busy) return;
    setBusy("Working on it…");
    const res = threadId ? await agentService.send(threadId, { message: clean }) : await agentService.start(clean);
    setBusy(null);
    if (take(res, clean)) setText("");
  };

  const answer = async (questions: AgentQuestion[], given: Record<string, string>, busyText = "Working on it…") => {
    if (!threadId || busy) return;
    const sent = answersFor(questions, given);
    const said = questions.filter((q) => sent[q.id]).map((q) => `${q.header}: ${q.options.find((o) => o.value === sent[q.id])?.label ?? sent[q.id]}`).join("\n");
    setBusy(busyText);
    const res = await agentService.send(threadId, { answers: sent });
    setBusy(null);
    take(res, said);
  };

  const startOver = () => { remember(null); setThreadId(null); setReply(null); setBubbles([]); setAnswers({}); setError(null); setText(""); };

  const panel = panelFor(reply);
  const questions = reply?.questions ?? [];
  const decision = questions.length === 1 && isDecision(questions[0]) ? questions[0] : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full px-4 sm:px-6 py-4 sm:py-6">
      <section aria-label="Event assistant chat" className="flex-1 min-h-0 flex flex-col w-full max-w-4xl mx-auto bg-white border border-[#E0E0E0] rounded-lg overflow-clip">
        <div className="flex items-center gap-3 border-b border-[#E5E5E5] px-4 sm:px-5 py-3">
          <AssistantMark className="size-9" />
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold text-[#15191C]">Create an event by chat</h2>
            <p className="text-xs text-[#6B6B6B] truncate">Nothing is created until you approve the plan</p>
          </div>
          {threadId && panel !== "done" && (
            <button type="button" onClick={startOver} disabled={!!busy} className="px-3.5 py-2 border border-[#E0E0E0] rounded-md text-xs font-semibold text-[#15191C] hover:bg-gray-50 cursor-pointer whitespace-nowrap disabled:opacity-50">New chat</button>
          )}
        </div>

      <div className="flex-1 min-h-0 overflow-y-auto bg-[#F8F9FA] px-4 sm:px-5 py-5 space-y-4" aria-live="polite">
        {restoring ? (
          <p role="status" className="text-sm text-[#6B6B6B]">Looking for your conversation…</p>
        ) : bubbles.length === 0 ? (
          <div className="flex flex-col items-center text-center gap-3 py-6 text-sm">
            <AssistantMark className="size-14" />
            <p className="text-xl font-medium text-[#15191C]">Tell me about the event you want to create</p>
            <p className="max-w-lg text-[#4B4F52]">I will ask for whatever is missing, show you the plan, and create the event only after you approve it. I only create new events: for guests, invitations, payments or changes to an event, I will point you to the right screen.</p>
            <div className="w-full max-w-lg space-y-2 pt-2">
              {EXAMPLES.map((example) => (
                <button key={example} type="button" onClick={() => { setText(example); inputRef.current?.focus(); }} className="w-full text-left px-4 py-3 bg-white border border-[#E0E0E0] rounded-md text-[#15191C] hover:border-brand-primary hover:text-brand-primary transition-colors cursor-pointer">{example}</button>
              ))}
            </div>
          </div>
        ) : (
          bubbles.map((b, i) => (
            <div key={i} className={`flex items-start gap-2.5 ${b.role === "user" ? "justify-end" : "justify-start"}`}>
              {b.role === "assistant" && <AssistantMark />}
              <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-4 py-2.5 text-sm ${b.role === "user" ? "bg-brand-primary text-white" : "bg-white border border-[#E0E0E0] text-[#15191C]"}`}>{b.text}</p>
            </div>
          ))
        )}

        {panel === "questions" && !decision && (
          <form
            className="rounded-lg border border-[#E0E0E0] bg-white p-4 space-y-4"
            onSubmit={(e) => { e.preventDefault(); if (readyToSend(questions, answers)) void answer(questions, answers); }}
          >
            {Object.keys(reply?.collected ?? {}).length > 0 && (
              <p className="text-xs text-[#6B6B6B]">So far I have: {Object.entries(reply!.collected).map(([k, v]) => `${k}: ${v}`).join("; ")}</p>
            )}
            {questions.map((q) => <QuestionField key={q.id} q={q} value={answers[q.id] ?? ""} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} disabled={!!busy} />)}
            <button type="submit" disabled={!!busy || !readyToSend(questions, answers)} className={primary}>Send answers</button>
          </form>
        )}

        {(panel === "decision" || panel === "paused" || (panel === "questions" && decision)) && decision && (
          <div className="rounded-lg border border-brand-primary/30 bg-[#E5ECFF]/40 p-4 space-y-3">
            <p className="text-sm font-medium text-[#15191C]">{decision.text}</p>
            <div className="flex flex-wrap gap-2">
              {decision.options.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  disabled={!!busy}
                  onClick={() => void answer([decision], { [decision.id]: o.value }, o.label === "Approve" ? "Creating your event…" : o.label === "Try again" ? "Trying again…" : "Working on it…")}
                  className={o.label === "Approve" || o.label === "Try again" ? primary : "px-5 py-2.5 border border-[#D0D5DD] bg-white text-sm font-semibold rounded-md cursor-pointer hover:bg-gray-50 disabled:opacity-50"}
                >{o.label}</button>
              ))}
            </div>
          </div>
        )}

        {reply?.execution && reply.execution.steps.length > 0 && (panel === "paused" || panel === "done") && (
          <ul className="rounded-lg border border-[#E0E0E0] bg-white divide-y divide-[#EEE] text-sm" aria-label="Progress">
            {reply.execution.steps.map((s) => (
              <li key={s.key} className="flex items-center gap-3 px-4 py-2.5">
                <span aria-hidden className={s.status === "done" ? "text-[#0F7A33]" : s.status === "failed" ? "text-[#B42318]" : "text-[#6B6B6B]"}>{stepMark(s.status)}</span>
                <span className="flex-1 min-w-0 break-words">{s.label}</span>
                <span className="text-xs text-[#6B6B6B]">{stepWords(s.status)}</span>
              </li>
            ))}
          </ul>
        )}

        {panel === "done" && (
          <div className="flex flex-wrap items-center gap-3">
            {reply?.event_id && <Link href={eventPath(reply.event_id)} className={`${primary} inline-block`}>Open the event</Link>}
            <button type="button" onClick={startOver} className="px-5 py-2.5 border border-[#D0D5DD] bg-white text-sm font-semibold rounded-md cursor-pointer hover:bg-gray-50">Create another event</button>
          </div>
        )}

        {panel === "refused" && (
          <p role="note" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">This is something I am not permitted to do, so I have pointed you to the steps above.</p>
        )}

        {busy && <p role="status" className="text-sm text-[#4B4F52] animate-pulse">{busy}</p>}
        {error && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}{" "}
            {threadId && <button type="button" onClick={() => { setRestoring(true); void restore(); }} className="underline font-medium cursor-pointer">Reconnect</button>}
          </p>
        )}
        <div ref={endRef} />
      </div>

      {panel !== "done" && (
        <form className="border-t border-[#E5E5E5] bg-white px-4 sm:px-5 py-3 flex items-center gap-3" onSubmit={(e) => { e.preventDefault(); void say(text); }}>
          <input ref={inputRef} aria-label="Message to the event assistant" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder={panel === "questions" ? "Or type a message…" : "Describe the event you want to create…"} className={inputClass} disabled={!!busy || restoring} />
          <button type="submit" disabled={!!busy || restoring || !text.trim()} className={`${primary} h-[44px]`}>Send</button>
        </form>
      )}
      </section>
    </div>
  );
}
