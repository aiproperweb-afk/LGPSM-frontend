"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import PageHeader from "@/components/common/PageHeader";
import { agentService, type AgentQuestion, type AgentReply, type AgentThreadSummary } from "@/services/agentService";
import ChatHistory from "@/components/agent/ChatHistory";
import { answersFor, bubbleText, eventPath, finished, isDecision, panelFor, readyToSend, stepMark, stepWords, threadKey } from "@/utils/agentChat";
import { useAuth } from "@/context/AuthContext";

type Bubble = { role: "user" | "assistant"; text: string };

// Starting points shown on an empty conversation; picking one fills the box so it can be changed before sending
const EXAMPLES = [
  { title: "Conference", message: "A conference called Soil Summit in Pune on 2 March 2031, 10am to 5pm, hosted by Soil Trust, contact 9876543210" },
  { title: "Wedding reception", message: "I want to create a wedding reception" },
  { title: "Workshop with sessions", message: "Plan a one day workshop with two sessions" },
];

const optionClass = (on: boolean) =>
  `px-4 py-2.5 rounded-lg border text-sm text-left cursor-pointer transition-colors ${on ? "border-brand-primary bg-[#E5ECFF] text-brand-primary font-semibold" : "border-[#E0E0E0] bg-white text-[#15191C] hover:bg-gray-50"}`;
const inputClass = "w-full h-[44px] px-3.5 text-sm bg-[#FAFAFA] border border-[#E0E0E0] rounded-md focus:outline-none focus:border-black";
const primary = "px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold rounded-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

const bubblesOf = (reply: AgentReply): Bubble[] => (reply.history ?? []).filter((m) => m.role === "user" || m.role === "assistant").map((m) => ({ role: m.role as "user" | "assistant", text: m.content }));

/** The EventQRapp assistant's own mark */
function AssistantMark({ size = 28 }: { size?: number }) {
  return <Image src="/images/branding/assistant-mark.svg" alt="" aria-hidden width={size} height={size} unoptimized className="shrink-0 select-none" />;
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
  const [threads, setThreads] = useState<AgentThreadSummary[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  // on a narrow screen the history is opened over the chat
  const [historyOpen, setHistoryOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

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
      setBubbles(bubblesOf(res.reply));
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

  const loadHistory = useCallback(async () => {
    const list = await agentService.list();
    setHistoryFailed(list === null);
    if (list) setThreads(list);
  }, []);
  // read on arrival, and again after each reply (a new chat appears, the one just used moves to the top)
  useEffect(() => { if (userId) queueMicrotask(() => { void loadHistory(); }); }, [userId, reply, loadHistory]);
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

  // the message box grows with what is typed, up to a few lines
  useEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 168)}px`;
  }, [text, bubbles.length]);

  const startOver = () => { remember(null); setThreadId(null); setReply(null); setBubbles([]); setAnswers({}); setError(null); setText(""); setHistoryOpen(false); };

  const openThread = async (id: string) => {
    setHistoryOpen(false);
    if (busy || restoring || id === threadId) return;
    setRestoring(true);
    const res = await agentService.read(id);
    setRestoring(false);
    if (!res.ok) { setError(res.message); return; }
    setThreadId(id);
    setReply(res.reply);
    setBubbles(bubblesOf(res.reply));
    setAnswers({});
    setText("");
    setError(null);
    remember(finished(res.reply) ? null : id);
  };

  const history = <ChatHistory threads={threads} failed={historyFailed && !threads} current={threadId} disabled={!!busy || restoring} onOpen={(id) => void openThread(id)} onNew={startOver} />;

  const panel = panelFor(reply);
  const questions = reply?.questions ?? [];
  const decision = questions.length === 1 && isDecision(questions[0]) ? questions[0] : null;

  const empty = !restoring && bubbles.length === 0;
  const canType = !busy && !restoring;

  const composer = (
    <form className="w-full" onSubmit={(e) => { e.preventDefault(); void say(text); }}>
      <div className="flex items-end gap-3 rounded-2xl border border-[#D8DEE9] bg-white pl-5 pr-3 py-3 shadow-[0_6px_24px_rgba(0,11,44,0.07)] transition-colors focus-within:border-brand-primary">
        <span aria-hidden className="pb-2 font-semibold text-brand-primary select-none">&rsaquo;</span>
        <textarea
          ref={inputRef}
          rows={1}
          aria-label="Message to the event assistant"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void say(text); } }}
          maxLength={2000}
          placeholder={panel === "questions" ? "Or type a message…" : bubbles.length ? "Type a message…" : "Describe a new event, or what to change…"}
          className="flex-1 min-w-0 resize-none bg-transparent py-2 text-[15px] leading-6 text-[#15191C] placeholder-[#8A8F98] focus:outline-none disabled:opacity-60"
          disabled={!canType}
        />
        <button type="submit" aria-label="Send" disabled={!canType || !text.trim()} className="size-10 shrink-0 flex items-center justify-center rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white cursor-pointer disabled:bg-[#E5E9F2] disabled:text-[#9AA3B2] disabled:cursor-not-allowed">
          <svg aria-hidden className="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 19V5m0 0l-6 6m6-6l6 6" /></svg>
        </button>
      </div>
      <p className="mt-2 px-1 text-xs text-[#6B6B6B] text-center">Enter to send, Shift + Enter for a new line. Nothing is created until you approve the plan.</p>
    </form>
  );

  return (
    <>
      <PageHeader
        title="Event Assistant"
        actions={(
          <button type="button" onClick={() => setHistoryOpen((open) => !open)} aria-expanded={historyOpen} className="mr-2 px-3.5 py-2 border border-[#E0E0E0] rounded-md text-xs font-semibold text-[#15191C] hover:bg-gray-50 cursor-pointer whitespace-nowrap lg:hidden">Chat history</button>
        )}
      />
      <div className="relative flex-1 min-h-0 flex w-full">
      {historyOpen && (
        <div className="absolute inset-0 z-20 flex lg:hidden">
          <button type="button" aria-label="Close chat history" onClick={() => setHistoryOpen(false)} className="flex-1 bg-black/30 cursor-pointer" />
          <div className="w-72 max-w-[85%] border-l border-[#E5E7EB] bg-white shadow-xl">{history}</div>
        </div>
      )}
      <section aria-label="Event assistant chat" className="relative flex-1 min-w-0 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto" aria-live="polite">
          {empty ? (
            <div className="min-h-full w-full max-w-3xl mx-auto px-5 py-10 flex flex-col items-center justify-center text-center">
              <AssistantMark size={76} />
              <h2 className="mt-6 text-2xl sm:text-[32px] sm:leading-tight font-semibold text-[#000B2C]">What event shall we create?</h2>
              <p className="mt-3 max-w-xl text-[15px] leading-7 text-[#4B4F52]">Describe it in your own words. I will ask for whatever is missing, show you the plan, and create the event only after you approve it.</p>
              <div className="mt-8 w-full">{composer}</div>
              <div className="mt-8 w-full grid gap-3 sm:grid-cols-3 text-left">
                {EXAMPLES.map((example) => (
                  <button key={example.title} type="button" onClick={() => { setText(example.message); inputRef.current?.focus(); }} className="group flex flex-col gap-1.5 rounded-xl border border-[#E5E7EB] bg-white p-4 text-left hover:border-brand-primary hover:bg-[#F7F9FF] transition-colors cursor-pointer">
                    <span className="text-sm font-semibold text-[#15191C] group-hover:text-brand-primary">{example.title}</span>
                    <span className="text-xs leading-5 text-[#6B6B6B] line-clamp-3">{example.message}</span>
                  </button>
                ))}
              </div>
              <p className="mt-8 max-w-xl text-xs leading-5 text-[#6B6B6B]">I can create, edit, cancel and delete events, add or remove guests, and add and assign staff. I always ask before changing anything. Passwords, account settings, payments, invoices and sending invitations stay with you.</p>
              {error && <p role="alert" className="mt-4 w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
              <div ref={endRef} />
            </div>
          ) : (
            <div className="w-full max-w-3xl mx-auto px-5 py-8 space-y-7">
              {restoring && <p role="status" className="text-sm text-[#6B6B6B]">Looking for your conversation…</p>}
              {bubbles.map((b, i) => b.role === "user" ? (
                <div key={i} className="flex gap-3 rounded-xl bg-[#F2F5FC] px-4 py-3">
                  <span aria-hidden className="font-semibold text-brand-primary select-none">&rsaquo;</span>
                  <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[15px] leading-6 font-medium text-[#15191C]"><span className="sr-only">You: </span>{b.text}</p>
                </div>
              ) : (
                <div key={i} className="flex items-start gap-4">
                  <AssistantMark />
                  <p className="min-w-0 flex-1 whitespace-pre-wrap break-words pt-0.5 text-[15px] leading-7 text-[#15191C]"><span className="sr-only">Assistant: </span>{b.text}</p>
                </div>
              ))}

        {panel === "questions" && !decision && (
          <form
            className="rounded-xl border border-[#E5E7EB] bg-white p-5 sm:p-6 space-y-6 sm:ml-11"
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
          <div className="rounded-xl border border-brand-primary/30 bg-[#F4F7FF] p-5 sm:p-6 space-y-4 sm:ml-11">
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
          <ul className="rounded-xl border border-[#E5E7EB] bg-white divide-y divide-[#EEE] text-sm sm:ml-11" aria-label="Progress">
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
          <div className="flex flex-wrap items-center gap-3 sm:ml-11">
            {reply?.event_id && <Link href={eventPath(reply.event_id)} className={`${primary} inline-block`}>Open the event</Link>}
            <button type="button" onClick={startOver} className="px-5 py-2.5 border border-[#D0D5DD] bg-white text-sm font-semibold rounded-md cursor-pointer hover:bg-gray-50">Create another event</button>
          </div>
        )}

        {panel === "refused" && (
          <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:ml-11">This is something I am not permitted to do, so I have pointed you to the steps above.</p>
        )}

        {busy && (
          <div role="status" className="flex items-center gap-4 text-[15px] text-[#4B4F52] animate-pulse">
            <AssistantMark />
            {busy}
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 sm:ml-11">
            {error}{" "}
            {threadId && <button type="button" onClick={() => { setRestoring(true); void restore(); }} className="underline font-medium cursor-pointer">Reconnect</button>}
          </p>
        )}
        <div ref={endRef} />
            </div>
          )}
        </div>
        {/* every chat can be continued, also one that has already created its event */}
        {!empty && <div className="w-full max-w-3xl mx-auto px-5 pt-2 pb-4">{composer}</div>}
      </section>
      <aside className="hidden lg:block w-64 shrink-0 border-l border-[#E5E7EB] bg-[#FAFBFD]">{history}</aside>
      </div>
    </>
  );
}
