// What the event assistant's chat screen decides from a reply: which questions are decisions (one click, nothing else to fill in), whether the
// answers to a round are complete, and what to show for the steps of creating the event.
import type { AgentQuestion, AgentReply, AgentStep } from "@/services/agentService";

// The approval of a plan, what to change, and whether to try creating again are answered by picking one option, and that is sent at once
const DECISIONS = new Set(["approval", "edit_request", "execution"]);
// A task's Yes or No is one too; when something has to be typed to confirm (deleting an event) it is an ordinary question
export const isDecision = (q: AgentQuestion): boolean => DECISIONS.has(q.id) || (q.id === "task_confirm" && !q.allow_custom);

/** A round can be sent when every required question has an answer; a decision needs only its own option */
export function readyToSend(questions: AgentQuestion[], answers: Record<string, string>): boolean {
  if (questions.length === 0) return false;
  return questions.every((q) => !q.required || (answers[q.id] ?? "").trim() !== "");
}

/** The answers worth sending: only questions of this round, with something in them */
export function answersFor(questions: AgentQuestion[], answers: Record<string, string>): Record<string, string> {
  const sent: Record<string, string> = {};
  for (const q of questions) {
    const value = (answers[q.id] ?? "").trim();
    if (value) sent[q.id] = value;
  }
  return sent;
}

const MARKS: Record<AgentStep["status"], string> = { done: "✓", failed: "✕", unknown: "?", pending: "…" };
const WORDS: Record<AgentStep["status"], string> = { done: "created", failed: "not created", unknown: "not confirmed", pending: "waiting" };
export const stepMark = (s: AgentStep["status"]): string => MARKS[s];
export const stepWords = (s: AgentStep["status"]): string => WORDS[s];

export type Panel = "questions" | "decision" | "paused" | "done" | "refused" | "idle";

/** Which part of the screen a reply fills */
export function panelFor(reply: AgentReply | null): Panel {
  if (!reply) return "idle";
  if (reply.status === "needs_input") return reply.questions.length ? "questions" : "idle";
  if (reply.status === "awaiting_approval") return "decision";
  if (reply.status === "execution_paused") return "paused";
  if (["completed", "completed_with_differences", "execution_stopped"].includes(reply.status)) return "done";
  if (reply.status === "not_permitted" || reply.restricted.length > 0) return "refused";
  return "idle";
}

/** Where the created event is, in this app */
export const eventPath = (eventId: string): string => `/events/${eventId}`;

/** A thread the screen can come back to: kept per signed-in person, forgotten once the work is over */
export const threadKey = (userId: string): string => `lgpsm:agent-thread:${userId}`;
export const finished = (reply: AgentReply): boolean =>
  ["completed", "completed_with_differences", "execution_stopped", "rejected", "planning_failed", "max_iterations_reached"].includes(reply.status);

/**
 * What goes in the chat bubble for a reply. The assistant's text also spells out the questions and their options (for clients that only
 * show text); here they are drawn as controls, so the text stops where they begin, and what has been collected (shown above the controls)
 * is left out. A refusal or privacy notice that comes first stays.
 */
export function bubbleText(reply: AgentReply): string {
  const text = reply.reply;
  if (!reply.questions.length) return text;
  if (reply.status === "needs_input") {
    const cut = [text.indexOf("So far I have:"), text.indexOf("Please answer:")].filter((i) => i >= 0);
    const head = (cut.length ? text.slice(0, Math.min(...cut)) : text).trim();
    return head || "I need a few details.";
  }
  const at = text.lastIndexOf(reply.questions[0].text);
  return at > 0 ? text.slice(0, at).trim() : text;
}

/** What an attached file is for: a guest list (Excel) or the picture to use as the card; null when it is neither */
export function attachmentKind(file: { name: string; type?: string }): "guests" | "image" | null {
  if (/\.(xlsx|xls)$/i.test(file.name)) return "guests";
  return ["image/png", "image/jpeg", "image/webp"].includes(file.type ?? "") ? "image" : null;
}

/** An event is being made in this chat: its details are being asked for, or its plan is waiting for a decision */
export const creatingEvent = (reply: AgentReply | null): boolean =>
  !!reply && (reply.status === "awaiting_approval" || (reply.status === "needs_input" && reply.intent === "CREATE_EVENT"));

/** A card attached while an event is being made: put it on once the event exists, drop it when nothing will be made, else keep it */
export function heldCardNext(reply: AgentReply): "apply" | "drop" | "keep" {
  if (reply.event_id && ["completed", "completed_with_differences", "execution_stopped"].includes(reply.status)) return "apply";
  return ["rejected", "planning_failed", "max_iterations_reached", "execution_stopped"].includes(reply.status) ? "drop" : "keep";
}

export const STOPPED_WAITING = "You stopped waiting. The assistant may still finish what you sent, so check where it stands before sending it again.";

export interface EventChoice { value: string; title: string; label: string }

/** The events a file can be put on, from what `GET /api/v1/events` answers (a plain list): cancelled and finished ones are left out */
export function eventChoices(data: unknown): EventChoice[] {
  if (!Array.isArray(data)) return [];
  return (data as { _id?: string; id?: string; title?: string; status?: string; schedule?: { start?: string } }[])
    .filter((e) => !["cancelled", "completed"].includes(String(e.status).toLowerCase()))
    .map((e) => {
      const title = e.title || "Untitled event";
      const start = new Date(e.schedule?.start ?? "");
      // the date tells apart events that share a name
      const day = Number.isNaN(start.getTime()) ? "" : start.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
      return { value: String(e._id || e.id || ""), title, label: day ? `${title} · ${day}` : title };
    })
    .filter((e) => e.value);
}
