"use client";

import React from "react";
import type { AgentThreadSummary } from "@/services/agentService";

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};

interface ChatHistoryProps {
  /** null while it is being read */
  threads: AgentThreadSummary[] | null;
  failed: boolean;
  current: string | null;
  disabled: boolean;
  onOpen: (threadId: string) => void;
  onNew: () => void;
}

/** The person's earlier conversations with the assistant */
export default function ChatHistory({ threads, failed, current, disabled, onOpen, onNew }: ChatHistoryProps) {
  return (
    <nav aria-label="Chat history" className="flex h-full min-h-0 flex-col">
      <div className="p-3">
        <button type="button" onClick={onNew} disabled={disabled} className="w-full rounded-md bg-brand-primary hover:bg-brand-primary-hover px-3 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-50">+ New chat</button>
      </div>
      <p className="px-4 pb-2 text-xs font-semibold uppercase tracking-wide text-[#8A8F98]">Your chats</p>
      <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-3">
        {failed ? <p className="px-2 text-xs text-[#6B6B6B]">Your chats could not be loaded.</p>
          : threads === null ? <p role="status" className="px-2 text-xs text-[#6B6B6B]">Loading…</p>
          : threads.length === 0 ? <p className="px-2 text-xs text-[#6B6B6B]">Nothing yet. Your conversations will appear here.</p>
          : (
            <ul className="space-y-1">
              {threads.map((t) => (
                <li key={t.thread_id}>
                  <button type="button" onClick={() => onOpen(t.thread_id)} disabled={disabled} aria-current={t.thread_id === current ? "true" : undefined} className={`w-full rounded-md px-2.5 py-2 text-left cursor-pointer disabled:cursor-wait ${t.thread_id === current ? "bg-[#E5ECFF]" : "hover:bg-[#F2F5FC]"}`}>
                    <span className={`block truncate text-sm ${t.thread_id === current ? "font-semibold text-brand-primary" : "text-[#15191C]"}`}>{t.title}</span>
                    <span className="block text-xs text-[#8A8F98]">{when(t.updated_at)}{t.event_id ? " · Event created" : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
      <p className="border-t border-[#EEE] px-4 py-2.5 text-[11px] leading-4 text-[#8A8F98]">Chats are kept for 90 days.</p>
    </nav>
  );
}
