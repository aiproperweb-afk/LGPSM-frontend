"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ConfirmModal from "@/components/common/ConfirmModal";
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
  onRename?: (threadId: string, title: string) => void;
  onDelete?: (threadId: string) => void;
}

/** The person's earlier conversations with the assistant */
export default function ChatHistory({ threads, failed, current, disabled, onOpen, onNew, onRename, onDelete }: ChatHistoryProps) {
  const [menuId, setMenuId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  // the chat waiting for a yes or no before it is deleted
  const [deleting, setDeleting] = useState<AgentThreadSummary | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const editRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId && editRef.current) {
      editRef.current.focus();
      editRef.current.select();
    }
  }, [editingId]);

  const commitRename = (thread: AgentThreadSummary) => {
    const clean = draftTitle.trim();
    setEditingId(null);
    if (clean && clean !== thread.title) onRename?.(thread.thread_id, clean);
  };

  useEffect(() => {
    if (!menuId) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuId(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuId]);

  return (
    <nav aria-label="Chat history" className="flex h-full min-h-0 flex-col">
      <div className="p-3">
        <button type="button" onClick={onNew} disabled={disabled} className="w-full rounded-md bg-brand-primary hover:bg-brand-primary-hover px-3 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-50">+ New chat</button>
      </div>
      <p className="px-4 pb-2 text-xs font-semibold uppercase tracking-wide text-[#8A8F98]">Your chats</p>
      <div className="scroll-visible relative flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 pb-3">
        {failed ? <p className="px-2 text-xs text-[#6B6B6B]">Your chats could not be loaded.</p>
          : threads === null ? <p role="status" className="px-2 text-xs text-[#6B6B6B]">Loading…</p>
          : threads.length === 0 ? <p className="px-2 text-xs text-[#6B6B6B]">Nothing yet. Your conversations will appear here.</p>
          : (
            <ul className="space-y-1">
              {threads.map((t) => {
                const menuOpen = menuId === t.thread_id;
                const isEditing = editingId === t.thread_id;
                const hasMenu = Boolean(onRename || onDelete);
                return (
                  <li key={t.thread_id} className={`group relative ${menuOpen ? "z-40" : ""}`}>
                    {isEditing ? (
                      <div className={`w-full rounded-md px-2.5 py-2 ${t.thread_id === current ? "bg-[#E5ECFF]" : "bg-[#F2F5FC]"}`}>
                        <input
                          ref={editRef}
                          type="text"
                          value={draftTitle}
                          maxLength={80}
                          aria-label="Rename conversation"
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onBlur={() => commitRename(t)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") { e.preventDefault(); commitRename(t); }
                            else if (e.key === "Escape") { e.preventDefault(); setEditingId(null); }
                          }}
                          className="w-full rounded border border-brand-primary bg-white px-2 py-0.5 text-sm text-[#15191C] focus:outline-none"
                        />
                        <span className="mt-0.5 block text-xs text-[#8A8F98]">{when(t.updated_at)}{t.event_id ? " · Event created" : ""}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpen(t.thread_id)}
                        disabled={disabled}
                        aria-current={t.thread_id === current ? "true" : undefined}
                        className={`w-full rounded-md px-2.5 py-2 ${hasMenu ? "pr-9" : ""} text-left cursor-pointer disabled:cursor-wait ${t.thread_id === current ? "bg-[#E5ECFF]" : "hover:bg-[#F2F5FC]"}`}
                      >
                        <span className={`block truncate text-sm ${t.thread_id === current ? "font-semibold text-brand-primary" : "text-[#15191C]"}`}>{t.title}</span>
                        <span className="block text-xs text-[#8A8F98]">{when(t.updated_at)}{t.event_id ? " · Event created" : ""}</span>
                      </button>
                    )}
                    {hasMenu && !isEditing && (
                      <div ref={menuOpen ? menuRef : null} className="absolute right-1.5 top-1/2 -translate-y-1/2">
                        <button
                          type="button"
                          disabled={disabled}
                          aria-label={`Chat options for ${t.title}`}
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuId((cur) => (cur === t.thread_id ? null : t.thread_id));
                          }}
                          className={`size-7 flex items-center justify-center rounded-md text-[#6B6B6B] hover:bg-white hover:text-[#15191C] transition-opacity cursor-pointer disabled:opacity-40 ${
                            menuOpen ? "opacity-100 bg-white shadow-xs" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                          }`}
                        >
                          <svg aria-hidden className="size-4" fill="currentColor" viewBox="0 0 24 24">
                            <circle cx="12" cy="5" r="1.8" />
                            <circle cx="12" cy="12" r="1.8" />
                            <circle cx="12" cy="19" r="1.8" />
                          </svg>
                        </button>
                        {menuOpen && (
                          <div role="menu" className="absolute right-0 top-8 z-30 w-36 rounded-lg border border-[#E5E7EB] bg-white py-1 shadow-lg">
                            {onRename && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuId(null);
                                  setDraftTitle(t.title);
                                  setEditingId(t.thread_id);
                                }}
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#15191C] hover:bg-[#F2F5FC] cursor-pointer"
                              >
                                <svg aria-hidden className="size-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                                </svg>
                                Rename
                              </button>
                            )}
                            {onDelete && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuId(null);
                                  setDeleting(t);
                                }}
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#B42318] hover:bg-[#FEF3F2] cursor-pointer"
                              >
                                <svg aria-hidden className="size-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
      </div>
      <p className="border-t border-[#EEE] px-4 py-2.5 text-[11px] leading-4 text-[#8A8F98]">Chats are kept for 90 days.</p>
      {deleting && createPortal(
        <ConfirmModal
          isOpen
          tone="danger"
          title="Delete this chat?"
          message={`"${deleting.title}" will be permanently deleted. This cannot be undone.`}
          confirmText="Yes, delete"
          cancelText="No, keep it"
          cancelButton
          onResolve={(yes) => {
            if (yes) onDelete?.(deleting.thread_id);
            setDeleting(null);
          }}
        />,
        document.body,
      )}
    </nav>
  );
}
