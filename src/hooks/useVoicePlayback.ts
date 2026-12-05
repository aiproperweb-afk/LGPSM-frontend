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
  const finishResolveRef = useRef<((completed: boolean) => void) | null>(null);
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

  const stop = useCallback((completed = false) => {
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
    if (finishResolveRef.current) {
      const resolve = finishResolveRef.current;
      finishResolveRef.current = null;
      resolve(completed);
    }
  }, []);

  useEffect(() => () => stop(false), [stop]);

  /** Speaks `text` and resolves `true` if playback completed naturally, `false` if interrupted or failed. */
  const speak = useCallback(async (key: string, text: string): Promise<boolean> => {
    const clean = text.trim();
    if (!clean) return false;
    stop(false);

    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingKey(key);

    const res = await agentService.synthesizeSpeech(clean, controller.signal);
    if (abortRef.current !== controller) return false;
    abortRef.current = null;
    setLoadingKey(null);

    if (!res.ok) {
      if (!controller.signal.aborted) onError(res.message);
      return false;
    }

    const audio = getAudio();
    if (!audio) return false;

    const url = URL.createObjectURL(res.blob);
    urlRef.current = url;
    audio.src = url;
    setSpeakingKey(key);

    return new Promise<boolean>((resolve) => {
      finishResolveRef.current = resolve;
      audio.onended = () => {
        if (urlRef.current === url) stop(true);
      };
      audio.onerror = () => {
        if (urlRef.current === url) {
          stop(false);
          onError("Could not play voice audio.");
        }
      };
      void audio.play().catch(() => {
        if (urlRef.current === url) {
          stop(false);
          onError("Browser blocked audio playback. Click Listen on the message to play.");
        }
      });
    });
  }, [getAudio, onError, stop]);

  /** Where the audio being played stands, so that words on screen can keep pace with it */
  const position = useCallback(() => {
    const audio = audioRef.current;
    return audio && urlRef.current ? { time: audio.currentTime, duration: audio.duration } : null;
  }, []);

  return { position, loadingKey, speakingKey, speak, stop: () => stop(false), unlock };
}
