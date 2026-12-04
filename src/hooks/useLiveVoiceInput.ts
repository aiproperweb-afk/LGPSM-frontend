"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { agentTranscribeWsUrl } from "@/services/agentService";

const TARGET_SAMPLE_RATE = 16000;

function downsampleToInt16(input: Float32Array, inputRate: number): ArrayBuffer {
  if (inputRate === TARGET_SAMPLE_RATE) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out.buffer;
  }
  const ratio = inputRate / TARGET_SAMPLE_RATE;
  const newLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] ?? 0;
    const b = input[Math.min(idx + 1, input.length - 1)] ?? a;
    const s = Math.max(-1, Math.min(1, a + (b - a) * frac));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out.buffer;
}

export type VoiceState = "idle" | "connecting" | "listening";

/**
 * Streams 16kHz PCM microphone audio to the Agentic AI WebSocket (`/api/agent/transcribe/live`)
 * and emits live interim + finalized transcription text.
 */
export function useLiveVoiceInput({
  onTranscript,
  onError,
  onSilenceCommit,
}: {
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
  onSilenceCommit?: (text: string) => void;
}) {
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const readyRef = useRef(false);
  const errorShownRef = useRef(false);
  const connectTimerRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const committedRef = useRef("");
  const interimRef = useRef("");
  const onSilenceCommitRef = useRef(onSilenceCommit);
  useEffect(() => {
    onSilenceCommitRef.current = onSilenceCommit;
  }, [onSilenceCommit]);

  const stop = useCallback(() => {
    readyRef.current = false;
    if (connectTimerRef.current !== null) {
      window.clearTimeout(connectTimerRef.current);
      connectTimerRef.current = null;
    }
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "stop" }));
        ws.close();
      } catch {
        /* ignore close errors */
      }
    }
    setVoiceState("idle");
  }, []);

  useEffect(() => () => stop(), [stop]);

  const start = useCallback(async () => {
    if (voiceState !== "idle") return;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      onError("Your browser does not support microphone recording.");
      return;
    }
    const wsUrl = await agentTranscribeWsUrl();
    if (!wsUrl) {
      setVoiceState("idle");
      onError("Please sign in again to use voice input.");
      return;
    }

    committedRef.current = "";
    interimRef.current = "";
    readyRef.current = false;
    errorShownRef.current = false;
    setVoiceState("connecting");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch (err) {
      setVoiceState("idle");
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        onError("No microphone was found on this device.");
      } else if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        onError("Microphone access was denied. Please allow microphone permission in your browser.");
      } else {
        onError("Could not access the microphone. Please check your browser audio settings.");
      }
      return;
    }

    streamRef.current = stream;
    const ws = new WebSocket(wsUrl);
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;
    connectTimerRef.current = window.setTimeout(() => {
      if (!readyRef.current && wsRef.current === ws) {
        errorShownRef.current = true;
        onError("Live voice transcription took too long to connect. Please try again.");
        stop();
      }
    }, 15000);

    const emit = () => {
      const combined = [committedRef.current.trim(), interimRef.current.trim()].filter(Boolean).join(" ");
      onTranscript(combined);
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (combined && onSilenceCommitRef.current) {
        silenceTimerRef.current = window.setTimeout(() => {
          const finalSpoken = [committedRef.current.trim(), interimRef.current.trim()].filter(Boolean).join(" ");
          if (finalSpoken && onSilenceCommitRef.current) {
            stop();
            onSilenceCommitRef.current(finalSpoken);
          }
        }, 1600);
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as { type?: string; text?: string; message?: string };
        if (msg.type === "ready") {
          if (connectTimerRef.current !== null) {
            window.clearTimeout(connectTimerRef.current);
            connectTimerRef.current = null;
          }
          readyRef.current = true;
          setVoiceState("listening");
          return;
        }
        if (msg.type === "interim" && typeof msg.text === "string") {
          interimRef.current = msg.text;
          emit();
          return;
        }
        if (msg.type === "final" && typeof msg.text === "string") {
          const piece = msg.text.trim();
          if (piece) committedRef.current = [committedRef.current.trim(), piece].filter(Boolean).join(" ");
          interimRef.current = "";
          emit();
          return;
        }
        if (msg.type === "error") {
          errorShownRef.current = true;
          onError(msg.message || "Voice transcription failed.");
          stop();
        }
      } catch {
        /* ignore malformed frame */
      }
    };

    ws.onerror = () => {
      // Wait for onclose so we can surface the server's close code/reason if available.
    };

    ws.onclose = (event) => {
      if (wsRef.current === ws) {
        if (!readyRef.current && !errorShownRef.current) {
          errorShownRef.current = true;
          if (event.code === 4401) {
            onError("Your sign-in is no longer valid. Please sign in again.");
          } else {
            onError(event.reason || "Could not connect to live voice transcription.");
          }
        }
        stop();
      }
    };

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx({ sampleRate: TARGET_SAMPLE_RATE });
      audioCtxRef.current = audioCtx;
      if (audioCtx.state === "suspended") await audioCtx.resume();
      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      processor.onaudioprocess = (e) => {
        if (!readyRef.current || ws.readyState !== WebSocket.OPEN) return;
        const pcm = downsampleToInt16(e.inputBuffer.getChannelData(0), audioCtx.sampleRate);
        ws.send(pcm);
      };
      source.connect(processor);
      processor.connect(audioCtx.destination);
    } catch {
      onError("Could not start microphone audio stream.");
      stop();
    }
  }, [onError, onTranscript, stop, voiceState]);

  const toggle = useCallback(() => {
    if (voiceState === "idle") void start();
    else stop();
  }, [start, stop, voiceState]);

  return { voiceState, isListening: voiceState !== "idle", toggle, stop };
}
