"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import PageHeader from "@/components/common/PageHeader";
import { agentService, STOPPED, type AgentQuestion, type AgentReply, type AgentThreadSummary } from "@/services/agentService";
import ChatHistory from "@/components/agent/ChatHistory";
import AttachmentPanel, { cardUseWords, putCardOn, type HeldCard } from "@/components/agent/AttachmentPanel";
import { answersFor, attachmentKind, bubbleText, cleanHistoryAssistantText, creatingEvent, eventPath, executingSubtextsFor, finished, heldCardNext, isDecision, STOPPED_WAITING, panelFor, readyToSend, stepMark, stepWords, threadKey } from "@/utils/agentChat";
import { useAuth } from "@/context/AuthContext";
import { useLiveVoiceInput } from "@/hooks/useLiveVoiceInput";
import { useVoicePlayback } from "@/hooks/useVoicePlayback";
import AssistantMessageText from "@/components/agent/AssistantMessageText";

type ThoughtTrace = { seconds: number; steps: string[] };
type Bubble = { role: "user" | "assistant"; text: string; thought?: ThoughtTrace };
type InteractionMode = "text-to-text" | "text-to-voice" | "voice-to-voice";
const heldKey = (userId: string) => `${threadKey(userId)}:card`;
const modeKey = (userId: string) => `${threadKey(userId)}:mode`;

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

const bubblesOf = (reply: AgentReply): Bubble[] =>
  (reply.history ?? [])
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role: m.role as "user" | "assistant",
      text: m.role === "assistant" ? cleanHistoryAssistantText(m.content) : m.content,
    }));

/** Codex / Claude Code-style live task progress feed with silver shimmer while active. */
function ExecutingStatus({ label, subtexts }: { label: string; subtexts: string[] }) {
  const [idx, setIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const secTimer = setInterval(() => setElapsed((s) => s + 1), 1000);
    if (subtexts.length <= 1) return () => clearInterval(secTimer);
    const stepTimer = setInterval(() => setIdx((i) => Math.min(i + 1, subtexts.length - 1)), 1500);
    return () => { clearInterval(secTimer); clearInterval(stepTimer); };
  }, [subtexts]);
  return (
    <div role="status" className="flex items-start gap-4 animate-fade-in">
      <div className="relative shrink-0">
        <AssistantMark />
        <span aria-hidden className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-brand-primary ring-2 ring-white animate-ping" />
      </div>
      <div className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 space-y-2 shadow-2xs">
        <div className="flex items-center gap-2">
          <span aria-hidden className="size-3.5 rounded-full border-2 border-[#6B7280] border-t-transparent animate-spin shrink-0" />
          <p className="text-sm font-medium lumi-thinking-shimmer">
            {label}{elapsed > 0 ? ` (${elapsed}s)` : ""}
          </p>
        </div>
        <ul className="space-y-1 pl-0.5">
          {subtexts.slice(0, idx + 1).map((step, i) => {
            const done = i < idx;
            return (
              <li key={step} className="flex items-center gap-2 text-xs font-normal text-[#6B7280] transition-opacity duration-300">
                <span aria-hidden className="w-3 text-center text-[#6B7280]">{done ? "✓" : "›"}</span>
                <span className={done ? "text-[#6B7280]" : "lumi-step-shimmer"}>{step}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Stopped thought summary shown above Lumi's reply in muted grey. */
function ThoughtSummary({ thought }: { thought: ThoughtTrace }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="text-xs font-normal text-[#6B7280]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 text-[#6B7280] hover:text-[#374151] cursor-pointer transition-colors"
      >
        <span aria-hidden className="text-[10px]">{open ? "▾" : "▸"}</span>
        <span>Thought for {thought.seconds} {thought.seconds === 1 ? "second" : "seconds"}</span>
      </button>
      {open && thought.steps.length > 0 && (
        <ul className="mt-1 space-y-0.5 pl-4 text-[#6B7280]">
          {thought.steps.map((step) => (
            <li key={step} className="flex items-center gap-1.5">
              <span aria-hidden>✓</span>
              <span>{step}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The EventQRapp assistant's own mark */
function AssistantMark({ size = 28 }: { size?: number }) {
  return <Image src="/images/branding/assistant-mark.svg?v=4" alt="" aria-hidden width={size} height={size} unoptimized className="shrink-0 select-none" />;
}

/** Wispr Flow-style vertical audio waveform icon for live voice transcription. */
function WhisperFlowIcon({ active }: { active: boolean }) {
  const heights = active ? [8, 16, 20, 14, 9] : [6, 12, 16, 12, 6];
  return (
    <svg aria-hidden className="size-5" viewBox="0 0 24 24" fill="none">
      {heights.map((h, i) => {
        const x = 4 + i * 3.5;
        const y = (24 - h) / 2;
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width="2.2"
            height={h}
            rx="1.1"
            fill="currentColor"
            className={active ? "animate-pulse" : undefined}
            style={active ? { animationDelay: `${i * 110}ms` } : undefined}
          />
        );
      })}
    </svg>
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

export default function EventAssistant({ embedded = false, onClose }: { embedded?: boolean; onClose?: () => void } = {}) {
  const { user } = useAuth();
  const userId = user?._id || "";
  const [threadId, setThreadId] = useState<string | null>(null);
  const [reply, setReply] = useState<AgentReply | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [text, setText] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<{ label: string; subtexts: string[] } | null>(null);
  const lastThoughtRef = useRef<ThoughtTrace | null>(null);
  const inFlightRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [mode, setMode] = useState<InteractionMode>("text-to-text");
  const modeRef = useRef<InteractionMode>("text-to-text");
  const handleError = useCallback((msg: string) => setError(msg), []);
  const { loadingKey: ttsLoadingKey, speakingKey: ttsSpeakingKey, speak, stop: stopSpeech, unlock: unlockAudio } = useVoicePlayback({ onError: handleError });
  const [threads, setThreads] = useState<AgentThreadSummary[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  // on a narrow screen the history is opened over the chat
  const [historyOpen, setHistoryOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [attached, setAttached] = useState<{ file: File; kind: "guests" | "image" } | null>(null);
  // a card chosen for the event this chat has not created yet
  const [heldCard, setHeldCard] = useState<HeldCard | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // the request being waited for, so that Stop can end the wait
  const waiting = useRef<AbortController | null>(null);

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

  const holdCard = useCallback((card: HeldCard | null) => {
    setHeldCard(card);
    try { if (card) localStorage.setItem(heldKey(userId), JSON.stringify(card)); else localStorage.removeItem(heldKey(userId)); } catch { /* storage may be blocked */ }
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    queueMicrotask(() => {
      try { setHeldCard(JSON.parse(localStorage.getItem(heldKey(userId)) || "null")); } catch { /* none */ }
      try {
        const saved = localStorage.getItem(modeKey(userId));
        if (saved === "text-to-voice" || saved === "voice-to-voice" || saved === "text-to-text") {
          modeRef.current = saved;
          setMode(saved);
        }
      } catch { /* none */ }
    });
  }, [userId]);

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
    const replyText = bubbleText(res.reply);
    const thought = lastThoughtRef.current ?? undefined;
    lastThoughtRef.current = null;
    setBubbles((b) => [...b, { role: "user", text: said }, { role: "assistant", text: replyText, thought }]);
    remember(finished(res.reply) ? null : res.reply.thread_id);
    if (heldCard) void settleCard(res.reply, heldCard);
    if ((modeRef.current === "text-to-voice" || modeRef.current === "voice-to-voice") && replyText) {
      void speak("auto", replyText).then((completed) => {
        if (completed && modeRef.current === "voice-to-voice" && !inFlightRef.current && !attached) {
          baseTextRef.current = "";
          void startVoice();
        }
      });
    }
    return true;
  };

  const note = (...lines: Bubble[]) => setBubbles((b) => [...b, ...lines]);

  const settleCard = async (next: AgentReply, card: HeldCard) => {
    const verdict = heldCardNext(next);
    if (verdict === "keep") return;
    holdCard(null);
    if (verdict === "drop") { note({ role: "assistant", text: `No event was created, so ${card.fileName} was not used. It is saved in Templates.` }); return; }
    const result = await putCardOn(next.event_id!, card);
    note({ role: "assistant", text: result.message });
  };

  /** One request to the assistant, which Stop can stop waiting for */
  const ask = async (busyText: string, subtexts: string[], request: (signal: AbortSignal) => ReturnType<typeof agentService.start>) => {
    if (inFlightRef.current) return null;
    inFlightRef.current = true;
    lastThoughtRef.current = null;
    const startedAt = Date.now();
    const controller = new AbortController();
    waiting.current = controller;
    setBusy({ label: busyText, subtexts });
    try {
      const res = await request(controller.signal);
      if (waiting.current !== controller) return null; // another chat was opened meanwhile
      if (!res.ok && res.status === STOPPED) { setError(STOPPED_WAITING); void loadHistory(); return null; }
      lastThoughtRef.current = { seconds: Math.max(1, Math.round((Date.now() - startedAt) / 1000)), steps: subtexts };
      return res;
    } finally {
      if (waiting.current === controller) {
        waiting.current = null;
        setBusy(null);
      }
      inFlightRef.current = false;
    }
  };

  // where the open chat stands on the assistant's side, after a stopped wait or a lost connection
  const reconnect = async () => {
    if (!threadId) return;
    setRestoring(true);
    const res = await agentService.read(threadId);
    setRestoring(false);
    if (!res.ok) { setError(res.message); return; }
    setReply(res.reply);
    setBubbles(bubblesOf(res.reply));
    setAnswers({});
    setError(null);
    remember(finished(res.reply) ? null : threadId);
    if (heldCard) void settleCard(res.reply, heldCard);
  };

  const baseTextRef = useRef("");
  const textRef = useRef("");
  const holdStartRef = useRef<number | null>(null);
  const voiceStateRef = useRef<"idle" | "connecting" | "listening">("idle");
  const sayRef = useRef<(msg: string) => Promise<void>>(async () => {});
  const { voiceState, isListening, start: startVoice, toggle: toggleVoice, stop: stopVoice } = useLiveVoiceInput({
    onTranscript: useCallback((spoken: string) => {
      const prefix = baseTextRef.current.trim();
      const combined = [prefix, spoken].filter(Boolean).join(" ");
      textRef.current = combined;
      setText(combined);
    }, []),
    onError: handleError,
    onSilenceCommit: useCallback((spoken: string) => {
      // Do not auto-send mid-sentence while the user is holding push-to-talk.
      if (modeRef.current !== "voice-to-voice" || holdStartRef.current !== null) return;
      const full = [baseTextRef.current.trim(), spoken].filter(Boolean).join(" ");
      if (full) void sayRef.current(full);
    }, []),
  });

  useEffect(() => {
    textRef.current = text;
  }, [text]);

  useEffect(() => {
    voiceStateRef.current = voiceState;
  }, [voiceState]);

  // Push-to-talk (hold Left/Right Ctrl or F9 > 300ms -> release to send) or tap-to-toggle (quick press -> press again to send)
  useEffect(() => {
    const isPttKey = (e: KeyboardEvent) =>
      ((e.key === "Control" || e.code === "ControlLeft" || e.code === "ControlRight") && !e.altKey && !e.metaKey && !e.shiftKey) ||
      (e.key === "F9" && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey);
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isPttKey(e)) {
        // Cancel standalone Ctrl push-to-talk if the user is pressing a combo like Ctrl+C / Ctrl+V
        if (e.ctrlKey && holdStartRef.current !== null && Date.now() - holdStartRef.current < 300) {
          holdStartRef.current = null;
          stopVoice();
        }
        return;
      }
      if (e.repeat) return;
      if (modeRef.current !== "voice-to-voice" || busy || restoring || attached) return;
      e.preventDefault();
      if (voiceStateRef.current === "idle") {
        holdStartRef.current = Date.now();
        unlockAudio();
        stopSpeech();
        setError(null);
        baseTextRef.current = textRef.current;
        void startVoice();
      } else {
        // Second tap while already listening/connecting: stop & send immediately
        holdStartRef.current = null;
        stopVoice();
        const spoken = textRef.current.trim();
        if (spoken) void sayRef.current(spoken);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (!isPttKey(e)) return;
      const startedAt = holdStartRef.current;
      if (startedAt === null) return;
      holdStartRef.current = null;
      // Held for >= 300ms: release stops listening and sends automatically
      if (Date.now() - startedAt >= 300 && voiceStateRef.current !== "idle") {
        stopVoice();
        const spoken = textRef.current.trim();
        if (spoken) void sayRef.current(spoken);
      }
    };
    const onBlur = () => { holdStartRef.current = null; };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [attached, busy, restoring, startVoice, stopSpeech, stopVoice, unlockAudio]);

  const selectMode = (next: InteractionMode) => {
    modeRef.current = next;
    setMode(next);
    if (next !== "text-to-text") unlockAudio();
    try {
      if (userId) localStorage.setItem(modeKey(userId), next);
    } catch { /* storage may be blocked */ }
    if (next === "text-to-text") {
      stopSpeech();
      if (isListening) stopVoice();
      return;
    }
    if (next === "voice-to-voice" && !isListening && !busy && !restoring && !attached) {
      setError(null);
      baseTextRef.current = text;
      toggleVoice();
    }
  };

  const handleToggleVoice = () => {
    unlockAudio();
    stopSpeech();
    if (!isListening) {
      setError(null);
      baseTextRef.current = text;
      toggleVoice();
      return;
    }
    toggleVoice();
    if (modeRef.current === "voice-to-voice" && text.trim()) {
      void say(text);
    }
  };

  const attach = (file: File | undefined) => {
    if (!file || inFlightRef.current || busy) return;
    stopVoice();
    const kind = attachmentKind(file);
    if (!kind) { setError("Attach an Excel guest list (.xlsx or .xls) or a card picture (JPG, PNG or WEBP)."); return; }
    setError(null);
    setAttached({ file, kind });
  };

  const say = useCallback(async (message: string) => {
    const clean = message.trim();
    if (!clean || busy || inFlightRef.current || attached) return;
    if (modeRef.current !== "text-to-text") unlockAudio();
    stopVoice();
    const res = await ask(
      "Working on your request…",
      executingSubtextsFor("message", clean),
      (signal) => (threadId ? agentService.send(threadId, { message: clean }, signal) : agentService.start(clean, undefined, signal))
    );
    if (res && take(res, clean) && message === text) setText("");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attached, busy, stopVoice, text, threadId, unlockAudio]);

  useEffect(() => {
    sayRef.current = say;
  }, [say]);

  const answer = async (questions: AgentQuestion[], given: Record<string, string>, busyText = "Updating your plan…", kind: "approve" | "retry" | "answer" = "answer") => {
    if (!threadId || busy || inFlightRef.current || attached) return;
    if (modeRef.current !== "text-to-text") unlockAudio();
    const sent = answersFor(questions, given);
    const said = questions.filter((q) => sent[q.id]).map((q) => `${q.header}: ${q.options.find((o) => o.value === sent[q.id])?.label ?? sent[q.id]}`).join("\n");
    const res = await ask(busyText, executingSubtextsFor(kind), (signal) => agentService.send(threadId, { answers: sent }, signal));
    if (res) take(res, said);
  };

  // the message box grows with what is typed, up to a few lines
  useEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 168)}px`;
  }, [text, bubbles.length]);

  const startOver = () => { stopVoice(); stopSpeech(); remember(null); setAttached(null); holdCard(null); setThreadId(null); setReply(null); setBubbles([]); setAnswers({}); setError(null); setText(""); setHistoryOpen(false); };

  const openThread = async (id: string) => {
    setHistoryOpen(false);
    if (busy || restoring || id === threadId) return;
    stopVoice();
    stopSpeech();
    setAttached(null);
    holdCard(null);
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

  const renameThread = async (id: string, title: string) => {
    if (busy || restoring) return;
    setThreads((prev) => (prev ? prev.map((t) => (t.thread_id === id ? { ...t, title } : t)) : prev));
    const res = await agentService.rename(id, title);
    if (!res.ok) {
      setError(res.message);
      void loadHistory();
      return;
    }
    setThreads((prev) => (prev ? prev.map((t) => (t.thread_id === id ? { ...t, title: res.title } : t)) : prev));
  };

  const deleteThread = async (id: string) => {
    if (busy || restoring) return;
    const res = await agentService.remove(id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setThreads((prev) => (prev ? prev.filter((t) => t.thread_id !== id) : prev));
    if (id === threadId) startOver();
  };

  const history = <ChatHistory threads={threads} failed={historyFailed && !threads} current={threadId} disabled={!!busy || restoring} onOpen={(id) => void openThread(id)} onNew={startOver} onRename={(id, title) => void renameThread(id, title)} onDelete={(id) => void deleteThread(id)} />;

  const panel = panelFor(reply);
  const questions = reply?.questions ?? [];
  const decision = questions.length === 1 && isDecision(questions[0]) ? questions[0] : null;
  const collectedEntries = Object.entries(reply?.collected ?? {});
  const remainingCount = reply?.missing_fields?.length || questions.length;
  const totalCount = collectedEntries.length + remainingCount;
  const progressPct = totalCount > 0 ? Math.round((collectedEntries.length / totalCount) * 100) : 0;

  const empty = !restoring && bubbles.length === 0;
  const canType = !busy && !restoring && !attached;

  // the assistant is waiting for an answer or a decision, which "stop" ends
  const canStop = !busy && !restoring && !attached && (panel === "questions" || panel === "decision");

  const composer = (
    <form className="w-full" onSubmit={(e) => { e.preventDefault(); void say(text); }}>
      {attached && (
        <AttachmentPanel
          key={`${attached.file.name}:${attached.file.lastModified}`}
          file={attached.file}
          kind={attached.kind}
          creating={creatingEvent(reply)}
          defaultEventId={reply?.event_id}
          onCancel={() => setAttached(null)}
          onDone={(said, done) => {
            note({ role: "user", text: said }, { role: "assistant", text: done });
            setAttached(null);
            setAnswers({});
            // If a non-create-event form (like add-invitee) was open when the user attached an Excel list, dismiss it cleanly
            if (reply?.status === "needs_input" && reply?.intent !== "CREATE_EVENT") {
              setReply((prev) => (prev ? { ...prev, status: "general_query_handled", questions: [] } : null));
              setThreadId(null);
              remember(null);
            }
          }}
          onHold={(card) => { holdCard(card); setAttached(null); }}
        />
      )}
      {heldCard && (
        <p className="mb-2 px-1 text-xs text-[#15191C] text-left">
          {heldCard.fileName} ({cardUseWords(heldCard.invitationType)}) will be this event&apos;s card once it is created.{" "}
          <button type="button" onClick={() => holdCard(null)} className="underline font-medium cursor-pointer">Remove</button>
        </p>
      )}
      <div className="flex items-end gap-3 rounded-2xl border border-[#D8DEE9] bg-white pl-5 pr-3 py-3 shadow-[0_6px_24px_rgba(0,11,44,0.07)] transition-colors focus-within:border-brand-primary">
        <input ref={fileRef} type="file" accept=".xlsx,.xls,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { attach(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" aria-label="Attach an Excel guest list or a card picture" title="Attach an Excel guest list or a card picture" disabled={!canType} onClick={() => fileRef.current?.click()} className="-ml-2 size-10 shrink-0 flex items-center justify-center rounded-xl text-[#4B4F52] hover:bg-[#F2F5FC] hover:text-brand-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
          <svg aria-hidden className="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15.2 7L8.6 13.6a2 2 0 102.8 2.8l6.4-6.6a4 4 0 00-5.6-5.6l-6.4 6.6a6 6 0 108.4 8.4L20.5 13" /></svg>
        </button>
        <textarea
          ref={inputRef}
          rows={1}
          aria-label="Message to Lumi"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void say(text); } }}
          maxLength={2000}
          placeholder={panel === "questions" ? "Or tell Lumi in your own words…" : bubbles.length ? "Message Lumi…" : "Ask Lumi to create an event, add guests, or manage sessions…"}
          className="flex-1 min-w-0 resize-none bg-transparent py-2 text-[15px] leading-6 text-[#15191C] placeholder-[#8A8F98] focus:outline-none disabled:opacity-60"
          disabled={!canType}
        />
        {canStop && (
          <button type="button" onClick={() => void say("stop")} className="h-10 shrink-0 px-3.5 rounded-xl border border-[#D0D5DD] bg-white text-sm font-semibold text-[#15191C] hover:bg-gray-50 cursor-pointer">Stop</button>
        )}
        {!busy && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => selectMode(mode === "text-to-voice" ? "text-to-text" : "text-to-voice")}
              disabled={!canType}
              aria-pressed={mode === "text-to-voice"}
              aria-label="Text to Voice mode"
              title={mode === "text-to-voice" ? "Text to Voice: On (click to turn off)" : "Text to Voice: hear Lumi speak replies"}
              className={`h-10 flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                mode === "text-to-voice"
                  ? "px-3 bg-[#E5ECFF] text-brand-primary ring-1 ring-brand-primary/35"
                  : "w-10 text-[#4B4F52] hover:bg-[#F2F5FC] hover:text-brand-primary"
              }`}
            >
              <svg aria-hidden className="size-4.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" />
              </svg>
              {mode === "text-to-voice" && <span className="hidden sm:inline">Text to Voice</span>}
            </button>
            <button
              type="button"
              onClick={() => selectMode(mode === "voice-to-voice" ? "text-to-text" : "voice-to-voice")}
              disabled={!canType}
              aria-pressed={mode === "voice-to-voice"}
              aria-label="Voice to Voice mode"
              title={mode === "voice-to-voice" ? "Voice to Voice: On (click to turn off)" : "Voice to Voice: speak and hear Lumi reply aloud"}
              className={`h-10 flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                mode === "voice-to-voice"
                  ? "px-3 bg-[#E5ECFF] text-brand-primary ring-1 ring-brand-primary/35"
                  : "w-10 text-[#4B4F52] hover:bg-[#F2F5FC] hover:text-brand-primary"
              }`}
            >
              <svg aria-hidden className="size-4.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 1a3 3 0 00-3 3v6a3 3 0 006 0V4a3 3 0 00-3-3zM19 9v1a7 7 0 01-14 0V9M8 21h8M12 17v4" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20.5 6.5a5 5 0 010 5" />
              </svg>
              {mode === "voice-to-voice" && <span className="hidden sm:inline">Speak</span>}
            </button>
            <button
              type="button"
              onClick={handleToggleVoice}
              onPointerDown={() => {
                if (mode === "voice-to-voice" && !isListening && canType) {
                  holdStartRef.current = Date.now();
                }
              }}
              onPointerUp={() => {
                const startedAt = holdStartRef.current;
                if (startedAt !== null && Date.now() - startedAt >= 300 && isListening) {
                  holdStartRef.current = null;
                  stopVoice();
                  const spoken = textRef.current.trim();
                  if (spoken) void sayRef.current(spoken);
                } else {
                  holdStartRef.current = null;
                }
              }}
              disabled={!canType}
              aria-pressed={isListening}
              aria-label={isListening ? "Stop voice input" : "Start voice input"}
              title={voiceState === "connecting" ? "Connecting microphone…" : isListening ? "Listening… click or release to send" : "Live voice-to-text (hold Ctrl / F9 or tap)"}
              className={`size-10 flex items-center justify-center rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isListening
                  ? "bg-brand-primary hover:bg-brand-primary-hover text-white shadow-sm"
                  : "text-[#4B4F52] hover:bg-[#F2F5FC] hover:text-brand-primary"
              }`}
            >
              <WhisperFlowIcon active={isListening} />
            </button>
          </div>
        )}
        {busy ? (
          // keyed apart from Send, so the click that stops cannot submit the form
          <button key="stop" type="button" aria-label="Stop waiting" title="Stop waiting" onClick={() => waiting.current?.abort()} className="size-10 shrink-0 flex items-center justify-center rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white cursor-pointer">
            <svg aria-hidden className="size-4" fill="currentColor" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" /></svg>
          </button>
        ) : (
          <button key="send" type="submit" aria-label="Send" disabled={!canType || !text.trim()} className="size-10 shrink-0 flex items-center justify-center rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white cursor-pointer disabled:bg-[#E5E9F2] disabled:text-[#9AA3B2] disabled:cursor-not-allowed">
            <svg aria-hidden className="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 19V5m0 0l-6 6m6-6l6 6" /></svg>
          </button>
        )}
      </div>
      <p className="mt-2 px-1 text-xs text-[#6B6B6B] text-center">
        {voiceState === "connecting"
          ? "Connecting live voice transcription…"
          : voiceState === "listening"
            ? "Listening… speak naturally. Release Ctrl/F9 or tap the waveform to send."
            : mode === "voice-to-voice"
              ? "Voice to Voice is on — hold or tap Ctrl, F9, or the waveform to speak, release to send."
              : mode === "text-to-voice"
                ? "Text to Voice is on — Lumi will speak every reply aloud."
                : "Enter to send, Shift + Enter for a new line. Nothing is created until you approve the plan."}
      </p>
    </form>
  );

  return (
    <>
      {embedded ? (
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#E5E7EB] bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <AssistantMark size={28} />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#000B2C] truncate">Lumi</h2>
              <p className="text-[11px] text-[#6B6B6B] truncate">EventQRApp AI Agent</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={() => setHistoryOpen((open) => !open)} aria-expanded={historyOpen} className="px-3 py-1.5 border border-[#E0E0E0] rounded-md text-xs font-semibold text-[#15191C] hover:bg-gray-50 cursor-pointer whitespace-nowrap">Chat history</button>
            {onClose && (
              <button type="button" onClick={onClose} aria-label="Close Lumi" className="size-8 flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900 cursor-pointer">
                <svg className="size-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            )}
          </div>
        </div>
      ) : (
        <PageHeader
          title="Lumi"
          actions={(
            <button type="button" onClick={() => setHistoryOpen((open) => !open)} aria-expanded={historyOpen} className="mr-2 px-3.5 py-2 border border-[#E0E0E0] rounded-md text-xs font-semibold text-[#15191C] hover:bg-gray-50 cursor-pointer whitespace-nowrap lg:hidden">Chat history</button>
          )}
        />
      )}
      <div className="relative flex-1 min-h-0 flex w-full">
      {historyOpen && (
        <div className={`absolute inset-0 z-20 flex ${embedded ? "" : "lg:hidden"}`}>
          <button type="button" aria-label="Close chat history" onClick={() => setHistoryOpen(false)} className="flex-1 bg-black/30 cursor-pointer" />
          <div className="w-72 max-w-[85%] border-l border-[#E5E7EB] bg-white shadow-xl">{history}</div>
        </div>
      )}
      <section aria-label="Lumi chat" className="relative flex-1 min-w-0 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto" aria-live="polite">
          {empty ? (
            <div className="min-h-full w-full max-w-3xl mx-auto px-5 py-10 flex flex-col items-center justify-center text-center">
              <AssistantMark size={76} />
              <h2 className="mt-6 text-2xl sm:text-[32px] sm:leading-tight font-semibold text-[#000B2C]">Hi, I&apos;m Lumi</h2>
              <p className="mt-3 max-w-xl text-[15px] leading-7 text-[#4B4F52]">Your EventQRApp assistant. Describe what you need in your own words — I&apos;ll ask for any missing details, show you the plan, and only create or update things after you approve.</p>
              <div className="mt-8 w-full">{composer}</div>
              <div className="mt-8 w-full grid gap-3 sm:grid-cols-3 text-left">
                {EXAMPLES.map((example) => (
                  <button key={example.title} type="button" onClick={() => { setText(example.message); inputRef.current?.focus(); }} className="group flex flex-col gap-1.5 rounded-xl border border-[#E5E7EB] bg-white p-4 text-left hover:border-brand-primary hover:bg-[#F7F9FF] transition-colors cursor-pointer">
                    <span className="text-sm font-semibold text-[#15191C] group-hover:text-brand-primary">{example.title}</span>
                    <span className="text-xs leading-5 text-[#6B6B6B] line-clamp-3">{example.message}</span>
                  </button>
                ))}
              </div>
              <p className="mt-8 max-w-xl text-xs leading-5 text-[#6B6B6B]">I can create, edit, cancel and delete events, add or remove guests, and add and assign staff. Attach an Excel file to add many guests, or a picture to use as the card. I always ask before changing anything. Passwords, account settings, payments, invoices and sending invitations stay with you.</p>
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
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {b.thought && <ThoughtSummary thought={b.thought} />}
                    <AssistantMessageText text={b.text} />
                    <button
                      type="button"
                      onClick={() => {
                        const msgKey = `msg-${i}`;
                        if (ttsSpeakingKey === msgKey || ttsLoadingKey === msgKey) stopSpeech();
                        else void speak(msgKey, b.text);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B6B6B] hover:text-brand-primary cursor-pointer"
                    >
                      <svg aria-hidden className="size-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" />
                      </svg>
                      {ttsLoadingKey === `msg-${i}` ? "Generating voice…" : ttsSpeakingKey === `msg-${i}` ? "Stop audio" : "Listen"}
                    </button>
                  </div>
                </div>
              ))}

        {panel === "questions" && !decision && !attached && (
          <form
            className="rounded-2xl border border-[#CBD9FF] bg-white sm:ml-11 shadow-[0_8px_30px_rgba(15,45,138,0.08)] overflow-hidden transition-all duration-300"
            onSubmit={(e) => { e.preventDefault(); if (readyToSend(questions, answers)) void answer(questions, answers); }}
          >
            {totalCount > 0 && (
              <div className="bg-[#F6F8FD] px-5 sm:px-6 py-4 border-b border-[#E2EBFF] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${progressPct >= 100 ? "bg-emerald-600" : "bg-[#1F65FF]"}`} aria-hidden />
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#0F2D8A]">
                      {reply?.intent === "CREATE_EVENT" ? "Event Setup Progress" : "Task Progress"}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-semibold text-white ${
                      progressPct >= 100 ? "bg-emerald-600" : "bg-[#1F65FF]"
                    }`}
                  >
                    <span>{progressPct}% complete</span>
                    <span className="opacity-70">·</span>
                    <span className="font-medium opacity-95">{remainingCount} left</span>
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#DCE6FF]">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-out ${
                      progressPct >= 100 ? "bg-emerald-600" : "bg-[#1F65FF]"
                    }`}
                    style={{ width: `${Math.max(progressPct, 4)}%` }}
                  />
                </div>
                {collectedEntries.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {collectedEntries.map(([k, v]) => (
                      <span
                        key={k}
                        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-950 shadow-2xs"
                      >
                        <span aria-hidden className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-100 text-[9px] font-bold text-emerald-700">✓</span>
                        <span className="text-emerald-700">{k}:</span>
                        <span className="font-semibold truncate max-w-[180px]">{v}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="p-5 sm:p-6 space-y-5">
              {questions.map((q) => <QuestionField key={q.id} q={q} value={answers[q.id] ?? ""} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} disabled={!!busy} />)}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-[#6B6B6B]">
                  Need: <span className="font-medium text-[#15191C]">{questions.map((q) => q.header).join(", ")}</span> · or attach a file below.
                </p>
                <button type="submit" disabled={!!busy || !readyToSend(questions, answers)} className={primary}>Continue</button>
              </div>
            </div>
          </form>
        )}

        {(panel === "decision" || panel === "paused" || (panel === "questions" && decision)) && decision && !attached && (
          <div className="rounded-xl border border-brand-primary/30 bg-[#F4F7FF] p-5 sm:p-6 space-y-4 sm:ml-11">
            <p className="text-sm font-medium text-[#15191C]">{decision.text}</p>
            <div className="flex flex-wrap gap-2">
              {decision.options.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  disabled={!!busy}
                  onClick={() => void answer(
                    [decision],
                    { [decision.id]: o.value },
                    o.label === "Approve" ? "Creating your event…" : o.label === "Try again" ? "Retrying remaining steps…" : "Updating your request…",
                    o.label === "Approve" ? "approve" : o.label === "Try again" ? "retry" : "answer"
                  )}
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
            {reply?.event_id && <Link href={eventPath(reply.event_id)} onClick={onClose} className={`${primary} inline-block`}>Open the event</Link>}
            <button type="button" onClick={startOver} className="px-5 py-2.5 border border-[#D0D5DD] bg-white text-sm font-semibold rounded-md cursor-pointer hover:bg-gray-50">Create another event</button>
          </div>
        )}

        {panel === "refused" && (
          <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:ml-11">This is something I am not permitted to do, so I have pointed you to the steps above.</p>
        )}

        {busy && <ExecutingStatus key={busy.label} label={busy.label} subtexts={busy.subtexts} />}
        {ttsLoadingKey === "auto" || ttsSpeakingKey === "auto" ? (
          <div role="status" className="flex items-center gap-3 text-sm text-[#4B4F52] sm:ml-11">
            <span aria-hidden className="size-2 rounded-full bg-brand-primary animate-pulse" />
            <span>{ttsLoadingKey === "auto" ? "Generating Lumi's voice…" : "Lumi is speaking…"}</span>
            <button type="button" onClick={stopSpeech} className="text-xs font-semibold text-brand-primary hover:underline cursor-pointer">Stop</button>
          </div>
        ) : null}
        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 sm:ml-11">
            {error}{" "}
            {threadId && <button type="button" onClick={() => void reconnect()} className="underline font-medium cursor-pointer">Reconnect</button>}
          </p>
        )}
        <div ref={endRef} />
            </div>
          )}
        </div>
        {/* every chat can be continued, also one that has already created its event */}
        {!empty && <div className="w-full max-w-3xl mx-auto px-5 pt-2 pb-4">{composer}</div>}
      </section>
      {!embedded && <aside className="hidden lg:block w-64 shrink-0 border-l border-[#E5E7EB] bg-[#FAFBFD]">{history}</aside>}
      </div>
    </>
  );
}
