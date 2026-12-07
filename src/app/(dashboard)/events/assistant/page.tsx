import { redirect } from "next/navigation";

// Lumi hidden for now: the assistant page is switched off and sends anyone who types its address back to Events.
// To restore, delete the redirect and uncomment the original page below.
export default function EventAssistantPage() {
  redirect("/events");
}

/* ORIGINAL (kept for later):
"use client";

import EventAssistant from "@/components/agent/EventAssistant";

// Create an event by conversation: the assistant asks, shows the plan, and creates the event once it is approved. Add Event keeps working beside it.
export default function EventAssistantPage() {
  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white">
      <EventAssistant />
    </div>
  );
}
*/
