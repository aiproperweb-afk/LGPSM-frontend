"use client";

import React, { useMemo } from "react";
import { parseReply, type Word } from "@/utils/lumiText";

function line(words: Word[], writing: boolean) {
  return words.map((w) => {
    const text = w.code
      ? <code className="rounded bg-[#EEF0FF] px-1.5 py-0.5 text-[13px] font-mono text-[#1E1B4B]">{w.text}</code>
      : w.bold ? <strong className="font-bold text-[#000B2C]">{w.text}</strong>
        : w.italic ? <em className="italic text-[#3F3A8C]">{w.text}</em>
          : w.text;
    // while the reply is being written each new word fades in; a word already shown keeps its key, so it never fades twice
    return writing ? <span key={w.at} className="lumi-word">{text}</span> : <React.Fragment key={w.at}>{text}</React.Fragment>;
  });
}

/**
 * Renders an assistant reply (paragraphs, headings, lists, bold names, italic details). With `visible` given, only that many words
 * are shown, which is how a reply is written out on the screen.
 */
export default function AssistantMessageText({ text, visible }: { text: string; visible?: number }) {
  const { blocks } = useMemo(() => parseReply(text), [text]);
  const writing = visible !== undefined;
  const shown = (words: Word[]) => (writing ? words.filter((w) => w.at < visible) : words);

  return (
    <div className="lumi-reply min-w-0 flex-1 space-y-3 pt-0.5 text-[15.5px] leading-7 text-[#1B2033] break-words">
      <span className="sr-only">Lumi: {writing ? text : ""}</span>
      <div aria-hidden={writing || undefined} className="space-y-3">
        {blocks.map((block, i) => {
          const lines = block.lines.map(shown).filter((l) => l.length > 0);
          if (!lines.length) return null;
          if (block.type === "ul" || block.type === "ol") {
            const List = block.type;
            return (
              <List key={i} className={`${block.type === "ul" ? "list-disc" : "list-decimal"} pl-5 space-y-1.5 marker:text-[#7C6CF0]`}>
                {lines.map((l, j) => <li key={j}>{line(l, writing)}</li>)}
              </List>
            );
          }
          if (block.type === "h") return <h3 key={i} className="lumi-display text-base font-semibold text-[#000B2C]">{line(lines[0], writing)}</h3>;
          return (
            <p key={i} className="whitespace-pre-wrap">
              {lines.map((l, j) => (
                <React.Fragment key={j}>
                  {j > 0 && <br />}
                  {line(l, writing)}
                </React.Fragment>
              ))}
            </p>
          );
        })}
      </div>
    </div>
  );
}
