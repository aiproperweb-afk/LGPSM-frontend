"use client";

import React from "react";

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return <strong key={idx} className="font-semibold text-[#000B2C]">{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return <code key={idx} className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[13px] font-mono text-[#0F172A]">{token.slice(1, -1)}</code>;
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return <em key={idx} className="italic">{token.slice(1, -1)}</em>;
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

/**
 * Renders assistant replies with clean LLM-style typography (paragraphs, headings, bullet/numbered lists, bold, and inline code).
 */
export default function AssistantMessageText({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);

  return (
    <div className="min-w-0 flex-1 space-y-2.5 pt-0.5 text-[15px] font-normal leading-7 text-[#111827] break-words">
      <span className="sr-only">Lumi: </span>
      {blocks.map((block, blockIdx) => {
        const lines = block.split("\n").map((l) => l.trimEnd());
        const isBullets = lines.length > 0 && lines.every((l) => /^[-*•]\s+/.test(l));
        if (isBullets) {
          return (
            <ul key={blockIdx} className="list-disc pl-5 space-y-1">
              {lines.map((l, i) => <li key={i}>{renderInline(l.replace(/^[-*•]\s+/, ""))}</li>)}
            </ul>
          );
        }
        const isNumbered = lines.length > 0 && lines.every((l) => /^\d+\.\s+/.test(l));
        if (isNumbered) {
          return (
            <ol key={blockIdx} className="list-decimal pl-5 space-y-1">
              {lines.map((l, i) => <li key={i}>{renderInline(l.replace(/^\d+\.\s+/, ""))}</li>)}
            </ol>
          );
        }
        if (lines.length === 1 && /^#{1,3}\s+/.test(lines[0])) {
          return <h3 key={blockIdx} className="text-[15px] font-semibold text-[#000B2C]">{renderInline(lines[0].replace(/^#{1,3}\s+/, ""))}</h3>;
        }
        return (
          <p key={blockIdx} className="whitespace-pre-wrap">
            {lines.map((l, i) => (
              <React.Fragment key={i}>
                {i > 0 && <br />}
                {renderInline(l)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
