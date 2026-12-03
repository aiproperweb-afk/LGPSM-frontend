"use client";

import PageHeader from "@/components/common/PageHeader";
import EventAssistant from "@/components/agent/EventAssistant";

// Create an event by conversation: the assistant asks, shows the plan, and creates the event once it is approved. Add Event keeps working beside it.
export default function EventAssistantPage() {
  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white">
      <PageHeader title="Event Assistant" />
      <EventAssistant />
    </div>
  );
}
