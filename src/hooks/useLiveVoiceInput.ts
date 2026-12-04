"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { agentTranscribeWsUrl } from "@/services/agentService";

const TARGET_SAMPLE_RATE = 16000;

interface BrowserSpeechResultList {
  length: number;
  [index: number]: { isFinal: boolean; 0: { transcript: string } };
}
interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: BrowserSpeechResultList }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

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
 * Streams 16kHz PCM microphone audio to the Agentic AI WebSocket (`/api/agent/transcribe/live`),
 * falling back to browser SpeechRecognition if the WebSocket cannot connect, and emits live transcripts.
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
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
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
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try { rec.stop(); } catch { /* ignore */ }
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

  const emitTranscript = useCallback(() => {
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
  }, [onTranscript, stop]);

  const startBrowserFallback = useCallback((): boolean => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return false;
    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = typeof navigator !== "undefined" ? navigator.language || "en-US" : "en-US";
      recognitionRef.current = rec;
      setVoiceState("listening");

      rec.onresult = (event) => {
        let finalSeg = "";
        let interimSeg = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          const text = item[0]?.transcript || "";
          if (item.isFinal) finalSeg += text;
          else interimSeg += text;
        }
        if (finalSeg.trim()) {
          committedRef.current = [committedRef.current.trim(), finalSeg.trim()].filter(Boolean).join(" ");
        }
        interimRef.current = interimSeg;
        emitTranscript();
      };

      rec.onerror = (event) => {
        if (recognitionRef.current !== rec) return;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          onError("Microphone access was denied. Please allow microphone permission in your browser.");
        } else if (event.error !== "aborted" && event.error !== "no-speech") {
          onError("Voice recognition was interrupted. Please try again.");
        }
        stop();
      };

      rec.onend = () => {
        if (recognitionRef.current === rec) stop();
      };

      rec.start();
      return true;
    } catch {
      return false;
    }
  }, [emitTranscript, onError, stop]);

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

    const fallbackOrFail = (message: string) => {
      if (readyRef.current || errorShownRef.current) return;
      stop();
      if (!startBrowserFallback()) {
        errorShownRef.current = true;
        onError(message);
      }
    };

    connectTimerRef.current = window.setTimeout(() => {
      if (!readyRef.current && wsRef.current === ws) {
        fallbackOrFail("Live voice transcription took too long to connect. Please try again.");
      }
    }, 10000);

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
          emitTranscript();
          return;
        }
        if (msg.type === "final" && typeof msg.text === "string") {
          const piece = msg.text.trim();
          if (piece) committedRef.current = [committedRef.current.trim(), piece].filter(Boolean).join(" ");
          interimRef.current = "";
          emitTranscript();
          return;
        }
        if (msg.type === "error") {
          fallbackOrFail(msg.message || "Voice transcription failed.");
        }
      } catch {
        /* ignore malformed frame */
      }
    };

    ws.onerror = () => {
      // Wait for onclose so we can fall back or surface the close reason.
    };

    ws.onclose = (event) => {
      if (wsRef.current === ws) {
        if (!readyRef.current && !errorShownRef.current) {
          if (event.code === 4401) {
            errorShownRef.current = true;
            onError("Your sign-in is no longer valid. Please sign in again.");
            stop();
          } else {
            fallbackOrFail(event.reason || "Could not connect to live voice transcription.");
          }
        } else {
          stop();
        }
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
      fallbackOrFail("Could not start microphone audio stream.");
    }
  }, [emitTranscript, onError, startBrowserFallback, stop, voiceState]);

  const toggle = useCallback(() => {
    if (voiceState === "idle") void start();
    else stop();
  }, [start, stop, voiceState]);

  return { voiceState, isListening: voiceState !== "idle", start, toggle, stop };
}
