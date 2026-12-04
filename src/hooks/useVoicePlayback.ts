"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { agentService } from "@/services/agentService";

// 1-sample silent WAV to unlock browser autoplay inside a user gesture before async TTS fetches complete.
const SILENT_WAV = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

/**
 * Plays ElevenLabs text-to-speech audio returned by `/api/agent/tts` with clean cancellation.
 */
export function useVoicePlayback({ onError }: { onError: (message: string) => void }) {
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const unlockedRef = useRef(false);

  const getAudio = useCallback(() => {
    if (!audioRef.current && typeof Audio !== "undefined") {
      audioRef.current = new Audio();
    }
    return audioRef.current;
  }, []);

  /** Call inside a click/Enter handler so subsequent async `speak()` calls are never blocked by autoplay policy. */
  const unlock = useCallback(() => {
    if (unlockedRef.current) return;
    const audio = getAudio();
    if (!audio) return;
    unlockedRef.current = true;
    audio.src = SILENT_WAV;
    void audio.play().then(() => {
      audio.pause();
    }).catch(() => {
      unlockedRef.current = false;
    });
  }, [getAudio]);

  const stop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.onended = null;
      audio.onerror = null;
      audio.removeAttribute("src");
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

    const audio = getAudio();
    if (!audio) return;

    const url = URL.createObjectURL(res.blob);
    urlRef.current = url;
    audio.src = url;
    setSpeakingKey(key);

    audio.onended = () => {
      if (urlRef.current === url) stop();
    };
    audio.onerror = () => {
      if (urlRef.current === url) {
        stop();
        onError("Could not play voice audio.");
      }
    };

    try {
      await audio.play();
    } catch {
      if (urlRef.current === url) {
        stop();
        onError("Browser blocked audio playback. Click Listen on the message to play.");
      }
    }
  }, [getAudio, onError, stop]);

  return { loadingKey, speakingKey, speak, stop, unlock };
}
