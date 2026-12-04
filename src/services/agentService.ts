import { apiClient } from "./apiClient";
import { tokenStorage } from "./tokenStorage";

// The event assistant is a separate service. Every call carries the signed-in person's own LGPSM token, which the assistant checks with the
// platform; nothing about who they are is ever sent from here.
const raw = process.env.NEXT_PUBLIC_AGENT_URL || "http://localhost:8000";
export const AGENT_BASE_URL = raw.replace(/\/+$/, "");

function isJwtExpiringSoon(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    return typeof payload.exp === "number" && payload.exp * 1000 < Date.now() + 30_000;
  } catch {
    return false;
  }
}

/** WebSocket URL for live voice-to-text transcription, refreshing an expired access token first. */
export async function agentTranscribeWsUrl(): Promise<string | null> {
  let token = tokenStorage.getAccessToken();
  if (!token || isJwtExpiringSoon(token)) {
    await apiClient("/api/users/profile", { method: "GET", cache: "no-store" }, true).catch(() => null);
    token = tokenStorage.getAccessToken();
  }
  if (!token) return null;
  const wsBase = AGENT_BASE_URL.replace(/^http/i, "ws");
  return `${wsBase}/api/agent/transcribe/live?token=${encodeURIComponent(token)}`;
}

export interface AgentOption { value: string; label: string }
export interface AgentQuestion {
  id: string;
  header: string;
  text: string;
  type: "choice" | "text" | "date" | "time" | "number" | "phone";
  options: AgentOption[];
  allow_custom: boolean;
  required: boolean;
}
export interface AgentStep {
  kind: "EVENT" | "SESSION";
  index: number | null;
  label: string;
  key: string;
  status: "pending" | "done" | "failed" | "unknown";
  attempts: number;
  result_id: string | null;
}
export interface AgentExecution {
  steps: AgentStep[];
  differences: { what: string; approved: string; found: string }[];
  checked: boolean;
}
export type AgentStatus =
  | "needs_input" | "awaiting_approval" | "approved" | "rejected" | "planning_failed" | "general_query_handled" | "update_event_deferred"
  | "manage_sessions_deferred" | "max_iterations_reached" | "not_permitted" | "in_progress" | "execution_paused" | "completed"
  | "completed_with_differences" | "execution_stopped" | "task_done";
export interface AgentReply {
  thread_id: string;
  status: AgentStatus;
  reply: string;
  intent?: string | null;
  missing_fields: string[];
  questions: AgentQuestion[];
  collected: Record<string, string>;
  plan?: Record<string, unknown> | null;
  approval?: { approval_id: string; revision: number; status: string } | null;
  event_id?: string | null;
  execution?: AgentExecution | null;
  error?: { message?: string } | null;
  restricted: string[];
  history?: { role: "user" | "assistant" | "system" | "tool"; content: string }[];
}

export interface AgentThreadSummary { thread_id: string; title: string; updated_at: string; event_id?: string | null }

export type AgentResult = { ok: true; reply: AgentReply } | { ok: false; message: string; status: number };

export const STOPPED = -1;

const UNREACHABLE = "The event assistant could not be reached. Nothing you typed is lost; please try again in a moment.";

/** The words to show for a failure, by what the assistant answered */
export function agentFailureMessage(status: number, detail?: string): string {
  if (status === 0) return UNREACHABLE;
  if (status === 401) return "Your sign-in is no longer valid. Please sign in again.";
  if (status === 403) return detail || "This account cannot use the event assistant.";
  if (status === 404) return "That conversation could not be found. Start a new one.";
  if (status === 409) return detail || "The assistant is still working on your last message. Please wait a moment.";
  if (status === 422) return detail || "That could not be sent. Please check it and try again.";
  if (status === 429) return "Too many messages. Please wait a moment and try again.";
  return "The event assistant is not available right now. Please try again in a moment.";
}

async function once(path: string, init: RequestInit, token: string | null): Promise<Response> {
  return fetch(`${AGENT_BASE_URL}${path}`, { ...init, headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
}

async function signedFetch(path: string, init: RequestInit): Promise<Response> {
  const res = await once(path, init, tokenStorage.getAccessToken());
  if (res.status !== 401) return res;
  // an expired access token: any signed-in request of the app renews it (and signs out when it cannot)
  await apiClient("/api/users/profile", { method: "GET", cache: "no-store" }, true);
  return once(path, init, tokenStorage.getAccessToken());
}

async function call(path: string, init: RequestInit = {}): Promise<AgentResult> {
  try {
    const res = await signedFetch(path, init);
    const body = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, status: res.status, message: agentFailureMessage(res.status, typeof body?.detail === "string" ? body.detail : undefined) };
    return { ok: true, reply: body as AgentReply };
  } catch {
    // stopped by the person: only the waiting ends, the assistant may still be working on it
    if (init.signal?.aborted) return { ok: false, status: STOPPED, message: "" };
    return { ok: false, status: 0, message: UNREACHABLE };
  }
}

export const agentService = {
  /** the person's saved conversations, newest first; null when they could not be read */
  list: async (): Promise<AgentThreadSummary[] | null> => {
    try {
      const res = await signedFetch("/api/agent/threads", {});
      const body = res.ok ? await res.json() : null;
      return Array.isArray(body) ? (body as AgentThreadSummary[]) : null;
    } catch {
      return null;
    }
  },
  start: (message: string, organizerId?: string, signal?: AbortSignal) => call("/api/agent/threads", { method: "POST", signal, body: JSON.stringify({ message, ...(organizerId ? { organizer_id: organizerId } : {}) }) }),
  send: (threadId: string, body: { message?: string; answers?: Record<string, string>; organizerId?: string }, signal?: AbortSignal) =>
    call(`/api/agent/threads/${threadId}/messages`, { method: "POST", signal, body: JSON.stringify({ ...(body.message ? { message: body.message } : {}), ...(body.answers ? { answers: body.answers } : {}), ...(body.organizerId ? { organizer_id: body.organizerId } : {}) }) }),
  read: (threadId: string) => call(`/api/agent/threads/${encodeURIComponent(threadId)}`),
  rename: async (threadId: string, title: string): Promise<{ ok: true; title: string } | { ok: false; message: string }> => {
    try {
      const res = await signedFetch(`/api/agent/threads/${encodeURIComponent(threadId)}`, {
        method: "PATCH",
        body: JSON.stringify({ title }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        return { ok: false, message: agentFailureMessage(res.status, typeof body?.detail === "string" ? body.detail : undefined) };
      }
      const body = await res.json().catch(() => null);
      return { ok: true, title: typeof body?.title === "string" ? body.title : title };
    } catch {
      return { ok: false, message: UNREACHABLE };
    }
  },
  remove: async (threadId: string): Promise<{ ok: true } | { ok: false; message: string }> => {
    try {
      const res = await signedFetch(`/api/agent/threads/${encodeURIComponent(threadId)}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        return { ok: false, message: agentFailureMessage(res.status, typeof body?.detail === "string" ? body.detail : undefined) };
      }
      return { ok: true };
    } catch {
      return { ok: false, message: UNREACHABLE };
    }
  },
  synthesizeSpeech: async (text: string, signal?: AbortSignal): Promise<{ ok: true; blob: Blob } | { ok: false; message: string }> => {
    try {
      const res = await signedFetch("/api/agent/tts", { method: "POST", body: JSON.stringify({ text }), signal });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        return { ok: false, message: typeof body?.detail === "string" ? body.detail : "Voice playback is unavailable right now." };
      }
      return { ok: true, blob: await res.blob() };
    } catch {
      return { ok: false, message: "Voice playback was interrupted." };
    }
  },
};
