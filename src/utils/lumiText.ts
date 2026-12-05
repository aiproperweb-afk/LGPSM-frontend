// How Lumi's replies are shown: split into blocks and words (so they can appear one after another without ever showing half a mark),
// with the important things picked out: names in bold, and the details of the task (dates, times, amounts, values) in italics.
export interface Word { text: string; at: number; bold?: boolean; italic?: boolean; code?: boolean }
export interface Block { type: "p" | "ul" | "ol" | "h"; lines: Word[][] }
export interface ParsedReply { blocks: Block[]; /** how many characters come before each word */ starts: number[]; chars: number }

type Style = Pick<Word, "bold" | "italic" | "code">;
type Run = { text: string } & Style;

const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*";
// quoted names (bold), then dates, times, amounts and percentages (italic)
const AUTO = new RegExp(
  `(“[^“”\\n]{2,80}”|"[^"\\n]{2,80}")|(\\b\\d{1,2}(?:st|nd|rd|th)? ${MONTH}\\b(?:,? \\d{4})?|\\b${MONTH} \\d{1,2}\\b(?:, \\d{4})?|\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2}(?::\\d{2})? ?[ap]\\.?m\\b\\.?|₹ ?\\d+(?:,\\d+)*(?:\\.\\d+)?|\\b\\d+(?:\\.\\d+)?%)`,
  "gi",
);

function picked(text: string): Run[] {
  const runs: Run[] = [];
  let from = 0;
  for (const m of text.matchAll(AUTO)) {
    if (m.index > from) runs.push({ text: text.slice(from, m.index) });
    runs.push(m[1] ? { text: m[0], bold: true } : { text: m[0], italic: true });
    from = m.index + m[0].length;
  }
  if (from < text.length) runs.push({ text: text.slice(from) });
  return runs;
}

/** The marks the assistant writes itself (**bold**, *italic*, `code`); everything else is looked through for details */
function inline(text: string): Run[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g).filter(Boolean).flatMap((token): Run[] => {
    if (token.length > 4 && token.startsWith("**") && token.endsWith("**")) return [{ text: token.slice(2, -2), bold: true }];
    if (token.length > 2 && token.startsWith("`") && token.endsWith("`")) return [{ text: token.slice(1, -1), code: true }];
    if (token.length > 2 && token.startsWith("*") && token.endsWith("*")) return [{ text: token.slice(1, -1), italic: true }];
    return picked(token);
  });
}

/** A listed detail, "Event name: Soil Day": what it is in bold, what was given in italics */
function detail(line: string): Run[] {
  const m = /^([^:*`"“]{2,40}):\s+([^*`]+)$/.exec(line);
  return m ? [{ text: `${m[1]}:`, bold: true }, { text: " " }, { text: m[2], italic: true }] : inline(line);
}

export function parseReply(source: string): ParsedReply {
  const starts: number[] = [];
  let chars = 0;
  const words = (runs: Run[]): Word[] =>
    runs.flatMap(({ text, ...style }) =>
      (text.match(/\s*\S+\s*|\s+/g) ?? []).map((piece) => {
        const word: Word = { ...style, text: piece, at: starts.length };
        starts.push(chars);
        chars += piece.length;
        return word;
      }));

  const blocks: Block[] = [];
  for (const chunk of source.trim().split(/\n{2,}/)) {
    // a heading line, a run of list lines and ordinary lines may share a chunk: each becomes a block of its own
    let open: Block | null = null;
    for (const raw of chunk.split("\n")) {
      const line = raw.trimEnd();
      if (!line.trim()) continue;
      const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
      const numbered = /^\s*\d+\.\s+(.*)$/.exec(line);
      const heading = /^#{1,3}\s+(.*)$/.exec(line);
      const type: Block["type"] = bullet ? "ul" : numbered ? "ol" : heading ? "h" : "p";
      if (!open || open.type !== type || type === "h") {
        open = { type, lines: [] };
        blocks.push(open);
      }
      open.lines.push(words(bullet ? detail(bullet[1]) : numbered ? detail(numbered[1]) : inline(heading ? heading[1] : line)));
    }
  }
  return { blocks, starts, chars };
}

/** How many words show after `ms` of writing: a steady pace, quicker for a long reply so it never takes more than about eight seconds */
export function wordsAfter(ms: number, total: number): number {
  const perSecond = Math.max(28, total / 8);
  return Math.min(total, Math.floor((ms / 1000) * perSecond) + 1);
}

/** Characters spoken in a second, used only while the length of the audio is not known */
const SPOKEN_PER_SECOND = 15;

/** How many words show when the voice is `time` seconds into audio of `duration` seconds: the words keep pace with what is heard */
export function wordsSpoken(parsed: ParsedReply, time: number, duration: number): number {
  const reached = Number.isFinite(duration) && duration > 0 ? (time / duration) * parsed.chars : time * SPOKEN_PER_SECOND;
  let count = 0;
  while (count < parsed.starts.length && parsed.starts[count] <= reached) count += 1;
  return count;
}
