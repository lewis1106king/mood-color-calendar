import { useMemo, useState } from "react";
import { emotionMeta } from "../content/emotions";
import { useDiary } from "../diary";
import { formatFullDate } from "../lib/dates";
import { searchEntries } from "../lib/search";
import type { EmotionId } from "../types";
import { Legend, Swatch } from "./ui";

export function SearchView({ onOpen }: { onOpen: (iso: string) => void }) {
  const { entries } = useDiary();
  const [query, setQuery] = useState("");
  const [emotion, setEmotion] = useState<EmotionId | "all">("all");
  const results = useMemo(() => searchEntries(entries, query, emotion), [entries, query, emotion]);

  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm text-muted">남겨 둔 문장</p>
        <h1 className="text-3xl font-semibold tracking-tight">찾기</h1>
      </header>
      <label className="block">
        <span className="sr-only">기록 검색</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="문장 속 단어를 적어 보세요"
          className="min-h-11 w-full rounded-2xl border border-line bg-paper-2 px-4 text-base outline-none placeholder:text-muted"
        />
      </label>
      <Legend active={emotion} onPick={setEmotion} />
      <p className="text-sm text-muted" aria-live="polite">
        {results.length}개의 기록
      </p>
      <ul className="space-y-2">
        {results.map((entry) => (
          <li key={entry.date}>
            <button type="button" className="flex min-h-11 w-full items-start gap-3 rounded-2xl border border-line bg-paper-2 p-3 text-left" onClick={() => onOpen(entry.date)}>
              <Swatch id={entry.emotion} />
              <span className="min-w-0">
                <span className="block text-xs text-muted">
                  {formatFullDate(entry.date)} · {emotionMeta(entry.emotion).label}
                  {entry.source === "user" ? " · 직접 고침" : ""}
                </span>
                <span className="mt-1 block text-sm leading-relaxed">
                  <Highlight text={entry.text} query={query} />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {results.length === 0 ? <p className="text-sm text-muted">해당하는 기록이 없어요.</p> : null}
    </div>
  );
}

function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim();
  if (!needle) return <>{text}</>;
  const lower = text.toLowerCase();
  const target = needle.toLowerCase();
  const parts: Array<{ hit: boolean; value: string }> = [];
  let cursor = 0;
  while (cursor < text.length) {
    const found = lower.indexOf(target, cursor);
    if (found < 0) {
      parts.push({ hit: false, value: text.slice(cursor) });
      break;
    }
    if (found > cursor) parts.push({ hit: false, value: text.slice(cursor, found) });
    parts.push({ hit: true, value: text.slice(found, found + needle.length) });
    cursor = found + needle.length;
  }
  return (
    <>
      {parts.map((part, index) =>
        part.hit ? (
          <mark key={index} className="rounded bg-[color-mix(in_oklab,var(--accent)_35%,transparent)] text-inherit">
            {part.value}
          </mark>
        ) : (
          <span key={index}>{part.value}</span>
        ),
      )}
    </>
  );
}
