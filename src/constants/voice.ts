// Lumi's voice features (voice-to-text, spoken replies, voice-to-voice) are switched off for now: Lumi takes typed messages only.
// To bring them back, build with NEXT_PUBLIC_LUMI_VOICE=on and run the assistant service with AGENT_ENABLE_VOICE=true.
export const VOICE_ENABLED = process.env.NEXT_PUBLIC_LUMI_VOICE === "on";
