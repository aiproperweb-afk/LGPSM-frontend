"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { agentService } from "@/services/agentService";

/**
 * Plays ElevenLabs text-to-speech audio returned by `/api/agent/tts` with clean cancellation.
 */
export function useVoicePlayback({ onError }: { onError: (message: string) => void }) {
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setLoadingKey(null);
    setSpeakingKey(null);
  }, []);

  useEffect(() => () => stop(), [stop]);

  const speak = useCallback(async (key: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    stop();

    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingKey(key);

    const res = await agentService.synthesizeSpeech(clean, controller.signal);
    if (abortRef.current !== controller) return;
    abortRef.current = null;
    setLoadingKey(null);

    if (!res.ok) {
      if (!controller.signal.aborted) onError(res.message);
      return;
    }

    const url = URL.createObjectURL(res.blob);
    urlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    setSpeakingKey(key);

    audio.onended = () => {
      if (audioRef.current === audio) stop();
    };
    audio.onerror = () => {
      if (audioRef.current === audio) {
        stop();
        onError("Could not play voice audio.");
      }
    };

    try {
      await audio.play();
    } catch {
      if (audioRef.current === audio) {
        stop();
        onError("Browser blocked audio playback. Click Listen on the message to play.");
      }
    }
  }, [onError, stop]);

  return { loadingKey, speakingKey, speak, stop };
}
