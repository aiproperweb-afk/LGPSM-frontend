"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/common/PageHeader";
import { agentService, STOPPED, type AgentQuestion, type AgentReply, type AgentThreadSummary } from "@/services/agentService";
import ChatHistory from "@/components/agent/ChatHistory";
import AttachmentPanel, { cardUseWords, putCardOn, type HeldCard } from "@/components/agent/AttachmentPanel";
import { answersFor, chosenWith, attachmentKind, bubbleText, cleanHistoryAssistantText, creatingEvent, eventPath, executingSubtextsFor, finished, heldCardNext, isDecision, STOPPED_WAITING, panelFor, threadKey } from "@/utils/agentChat";
import { useAuth } from "@/context/AuthContext";
import { VOICE_ENABLED } from "@/constants/voice";
import { useLiveVoiceInput } from "@/hooks/useLiveVoiceInput";
import { useVoicePlayback } from "@/hooks/useVoicePlayback";
import AssistantMessageText from "@/components/agent/AssistantMessageText";
import LumiMark from "@/components/agent/LumiMark";
import LumiWelcome from "@/components/agent/LumiWelcome";
import { DecisionCard, QuestionsCard, StepsCard } from "@/components/agent/LumiForms";
import RevealingReply, { type VoiceStage } from "@/components/agent/RevealingReply";

type ThoughtTrace = { seconds: number; steps: string[] };
/** `fresh` marks a reply that has just arrived and is still to be written out; `spoken` one that is read aloud as it is written */
type Bubble = { role: "user" | "assistant"; text: string; thought?: ThoughtTrace; fresh?: number; spoken?: boolean };
type InteractionMode = "text-to-text" | "text-to-voice" | "voice-to-voice";
const heldKey = (userId: string) => `${threadKey(userId)}:card`;
const modeKey = (userId: string) => `${threadKey(userId)}:mode`;

const primary = "px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold rounded-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

const bubblesOf = (reply: AgentReply): Bubble[] =>
  (reply.history ?? [])
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role: m.role as "user" | "assistant",
      text: m.role === "assistant" ? cleanHistoryAssistantText(m.content) : m.content,
    }));

/** Codex / Claude Code-style live task progress feed with one silver shimmer, on its title. */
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
      <LumiMark working />
      <div className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 space-y-2 shadow-2xs">
        <div className="flex items-center gap-2">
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
                <span className={done ? "italic text-[#6B7280]" : "italic text-[#374151]"}>{step}</span>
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
  const { position: voicePosition, loadingKey: ttsLoadingKey, speakingKey: ttsSpeakingKey, speak, stop: stopSpeech, unlock: unlockAudio } = useVoicePlayback({ onError: handleError });
  const [threads, setThreads] = useState<AgentThreadSummary[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  // on a narrow screen the history is opened over the chat
  const [historyOpen, setHistoryOpen] = useState(false);
  // the reply being written out right now (the number it was given), and the next number to give
  const [writing, setWriting] = useState<number | null>(null);
  const writtenRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  // follows the words as they appear, unless the person has scrolled up to read something else
  const follow = useCallback(() => {
    const box = scrollRef.current;
    if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 160) box.scrollTop = box.scrollHeight;
  }, []);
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
        // with voice off, a voice mode chosen earlier is not brought back
        if (!VOICE_ENABLED) return;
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
  // only the chat's own box is moved: scrollIntoView also scrolled the page around it
  useEffect(() => {
    const box = scrollRef.current;
    if (bubbles.length && box) box.scrollTop = box.scrollHeight;
  }, [bubbles, reply, busy]);

  const take = (res: Awaited<ReturnType<typeof agentService.start>>, said: string) => {
    if (!res.ok) { setError(res.message); return false; }
    setError(null);
    setThreadId(res.reply.thread_id);
    setReply(res.reply);
    setAnswers({});
    const replyText = bubbleText(res.reply);
    const thought = lastThoughtRef.current ?? undefined;
    lastThoughtRef.current = null;
    const fresh = ++writtenRef.current;
    const spoken = (modeRef.current === "text-to-voice" || modeRef.current === "voice-to-voice") && !!replyText;
    setWriting(replyText ? fresh : null);
    setBubbles((b) => [...b, { role: "user", text: said }, { role: "assistant", text: replyText, thought, fresh, spoken }]);
    remember(finished(res.reply) ? null : res.reply.thread_id);
    if (heldCard) void settleCard(res.reply, heldCard);
    if (spoken) {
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
    setWriting(null);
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

  // Push-to-talk (hold Right Ctrl or F9 > 300ms -> release to send) or tap-to-toggle (quick press -> press again to send)
  useEffect(() => {
    if (!VOICE_ENABLED) return;
    const isPttKey = (e: KeyboardEvent) =>
      (e.code === "ControlRight" && !e.altKey && !e.metaKey && !e.shiftKey) ||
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
    const asked = panelFor(reply) === "questions" ? reply?.questions ?? [] : [];
    const chosen = chosenWith(asked, answers, clean);
    const picked = asked.filter((q) => chosen[q.id]).map((q) => `${q.header}: ${q.options.find((o) => o.value === chosen[q.id])?.label ?? chosen[q.id]}`);
    const body = { message: clean, ...(picked.length ? { answers: chosen } : {}) };
    const res = await ask(
      "Working on your request…",
      executingSubtextsFor("message", clean),
      (signal) => (threadId ? agentService.send(threadId, body, signal) : agentService.start(clean, undefined, signal))
    );
    if (res && take(res, [clean, ...picked].join("\n")) && message === text) setText("");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, attached, busy, reply, stopVoice, text, threadId, unlockAudio]);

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

  const startOver = () => { setWriting(null); stopVoice(); stopSpeech(); remember(null); setAttached(null); holdCard(null); setThreadId(null); setReply(null); setBubbles([]); setAnswers({}); setError(null); setText(""); setHistoryOpen(false); };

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
    setWriting(null);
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

  // what follows a reply (its questions, buttons and links) appears once the reply has been written out
  const panel = writing === null ? panelFor(reply) : "idle";
  const voiceStage = (spoken?: boolean): VoiceStage => (!spoken ? "none" : ttsLoadingKey === "auto" ? "preparing" : ttsSpeakingKey === "auto" ? "speaking" : "over");
  const finishWriting = () => { stopSpeech(); setWriting(null); };
  const questions = reply?.questions ?? [];
  const decision = questions.length === 1 && isDecision(questions[0]) ? questions[0] : null;
  const collectedEntries = Object.entries(reply?.collected ?? {});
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
      <div className={`flex flex-wrap items-end gap-x-3 gap-y-1 border bg-white pl-5 pr-3 sm:flex-nowrap transition-all focus-within:border-brand-primary ${empty ? "rounded-[28px] border-[#D5D9EC] py-4 shadow-[0_18px_50px_rgba(35,30,120,0.12)]" : "rounded-2xl border-[#D8DEE9] py-3 shadow-[0_6px_24px_rgba(0,11,44,0.07)]"}`}>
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
          placeholder={panel === "questions" ? "Or tell Lumi in your own words…" : bubbles.length ? "Message Lumi…" : "Ask Lumi about your events…"}
          className="order-first w-full resize-none bg-transparent py-2 text-[15px] sm:order-none sm:w-auto sm:min-w-0 sm:flex-1 leading-6 text-[#15191C] placeholder-[#8A8F98] focus:outline-none disabled:opacity-60"
          disabled={!canType}
        />
        {canStop && (
          <button type="button" onClick={() => void say("stop")} className="h-10 shrink-0 px-3.5 rounded-xl border border-[#D0D5DD] bg-white text-sm font-semibold text-[#15191C] hover:bg-gray-50 cursor-pointer">Stop</button>
        )}
        {!busy && (
          <div className="ml-auto flex items-center gap-1 shrink-0">
            {VOICE_ENABLED && (
              <>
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
                title={voiceState === "connecting" ? "Connecting microphone…" : isListening ? "Listening… click or release to send" : "Live voice-to-text (hold Right Ctrl / F9 or tap)"}
                className={`size-10 flex items-center justify-center rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  isListening
                    ? "bg-brand-primary hover:bg-brand-primary-hover text-white shadow-sm"
                    : "text-[#4B4F52] hover:bg-[#F2F5FC] hover:text-brand-primary"
                }`}
              >
                <WhisperFlowIcon active={isListening} />
              </button>
              </>
            )}
          </div>
        )}
        {!busy && writing !== null ? (
          <button key="skip" type="button" aria-label="Show the whole reply" title="Show the whole reply" onClick={finishWriting} className="size-10 shrink-0 flex items-center justify-center rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white cursor-pointer">
            <svg aria-hidden className="size-4" fill="currentColor" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" /></svg>
          </button>
        ) : busy ? (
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
      {/* the small empty screen drops the typing tip to save room, never the voice status */}
      <p className={`${voiceState !== "connecting" && voiceState !== "listening" && mode === "text-to-text" ? "lumi-hint " : ""}mt-2 px-1 text-xs text-[#6B6B6B] text-center`}>
        {voiceState === "connecting"
          ? "Connecting live voice transcription…"
          : voiceState === "listening"
            ? "Listening… speak naturally. Release Right Ctrl/F9 or tap the waveform to send."
            : mode === "voice-to-voice"
              ? "Voice to Voice is on — hold or tap Right Ctrl, F9, or the waveform to speak, release to send."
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
            <LumiMark size={28} working={!!busy} />
            <div className="min-w-0">
              <h2 className="lumi-display text-sm font-semibold text-[#000B2C] truncate">Lumi</h2>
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
      <section aria-label="Lumi chat" className="lumi-type relative flex-1 min-w-0 min-h-0 flex flex-col">
        <div ref={scrollRef} className="scroll-visible relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain" aria-live="polite">
          {empty ? (
            <>
              <LumiWelcome composer={composer} working={!!busy} error={error} onPick={(message) => { setText(message); inputRef.current?.focus(); }} />
            </>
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
                  <LumiMark working={b.fresh !== undefined && b.fresh === writing} />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {b.thought && <ThoughtSummary thought={b.thought} />}
                    {b.fresh !== undefined && b.fresh === writing
                      ? <RevealingReply text={b.text} voice={voiceStage(b.spoken)} position={voicePosition} onStep={follow} onDone={() => setWriting((now) => (now === b.fresh ? null : now))} />
                      : <AssistantMessageText text={b.text} />}
                    {VOICE_ENABLED && !(b.fresh !== undefined && b.fresh === writing) && <button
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
                    </button>}
                  </div>
                </div>
              ))}

        {panel === "questions" && !decision && !attached && (
          <QuestionsCard
            title={reply?.intent === "CREATE_EVENT" ? "Setting up your event" : "A few details"}
            questions={questions}
            answers={answers}
            collected={collectedEntries}
            remaining={reply?.missing_fields?.length || questions.length}
            busy={!!busy}
            onAnswer={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))}
            onSubmit={() => void answer(questions, answers)}
          />
        )}

        {(panel === "decision" || panel === "paused" || (panel === "questions" && decision)) && decision && !attached && (
          <DecisionCard
            question={decision}
            busy={!!busy}
            onChoose={(o) => void answer(
              [decision],
              { [decision.id]: o.value },
              o.label === "Approve" ? "Creating your event…" : o.label === "Try again" ? "Retrying remaining steps…" : "Updating your request…",
              o.label === "Approve" ? "approve" : o.label === "Try again" ? "retry" : "answer"
            )}
          />
        )}

        {reply?.execution && reply.execution.steps.length > 0 && (panel === "paused" || panel === "done") && <StepsCard steps={reply.execution.steps} />}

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
            <LumiMark size={18} working />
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
