import { useEffect, useMemo, useState } from "react";
import { cellPaint, emotionMeta, glyphInk } from "../content/emotions";
import { useDiary } from "../diary";
import { WEEKDAY_LABELS, formatFullDate, monthLabelColumns, todayISO, yearWeeks } from "../lib/dates";
import type { EmotionId } from "../types";
import { Legend } from "./ui";

const MONTHS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];

export function YearView({ year, onShift, onOpen }: { year: number; onShift: (delta: number) => void; onOpen: (iso: string) => void }) {
  const { byDate } = useDiary();
  const [focus, setFocus] = useState<EmotionId | "all">("all");
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const apply = () => setNarrow(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  const weeks = useMemo(() => yearWeeks(year), [year]);
  const labels = useMemo(() => monthLabelColumns(year, weeks), [year, weeks]);
  const today = todayISO();
  const count = Object.values(byDate).filter((entry) => entry.date.startsWith(String(year))).length;
  const column = narrow ? "44px" : "18px";
  const template = `28px repeat(${weeks.length}, ${column})`;
  let lastLabel = -4;

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">한 해의 색</p>
          <h1 className="text-3xl font-semibold tracking-tight">{year}년</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" className="min-h-11 min-w-11 rounded-full border border-line bg-paper-2" aria-label="이전 해" onClick={() => onShift(-1)}>
            ←
          </button>
          <button type="button" className="min-h-11 min-w-11 rounded-full border border-line bg-paper-2 disabled:opacity-40" aria-label="다음 해" disabled={year >= new Date().getFullYear()} onClick={() => onShift(1)}>
            →
          </button>
        </div>
      </header>
      <p className="text-sm text-muted">
        {count}일을 칠했어요. 한 칸이 하루입니다.
      </p>
      <Legend active={focus} onPick={setFocus} />
      <div className="overflow-x-auto pb-2">
        <div role="grid" aria-label={`${year}년 감정`}>
          <div className="mb-1 grid" style={{ gridTemplateColumns: template }}>
            <span />
            {weeks.map((_, columnIndex) => {
              const monthIndex = labels.findIndex((value) => value === columnIndex);
              const show = monthIndex >= 0 && columnIndex - lastLabel >= 3;
              if (show) lastLabel = columnIndex;
              return (
                <span key={columnIndex} className="text-center text-[10px] text-muted">
                  {show ? MONTHS[monthIndex] : ""}
                </span>
              );
            })}
          </div>
          {WEEKDAY_LABELS.map((label, row) => (
            <div key={label} className="grid items-center" style={{ gridTemplateColumns: template }}>
              <span className="text-[11px] text-muted">{label}</span>
              {weeks.map((week, column) => {
                const iso = week[row];
                if (!iso) return <span key={`${label}-${column}`} className="m-0.5 aspect-square rounded-[4px]" />;
                const entry = byDate[iso];
                const dim = Boolean(entry && focus !== "all" && entry.emotion !== focus);
                return (
                  <button
                    key={iso}
                    type="button"
                    role="gridcell"
                    disabled={iso > today}
                    aria-label={entry ? `${formatFullDate(iso)}, ${emotionMeta(entry.emotion).label}` : formatFullDate(iso)}
                    onClick={() => onOpen(iso)}
                    className="m-px flex aspect-square w-[calc(100%-2px)] items-center justify-center rounded-[4px] text-[10px] font-semibold disabled:opacity-40"
                    style={{
                      background: entry ? cellPaint(entry.emotion, entry.intensity) : "color-mix(in oklab, var(--ink) 8%, transparent)",
                      color: entry ? glyphInk(entry.emotion, entry.intensity) : "transparent",
                      opacity: dim ? 0.18 : 1,
                    }}
                  >
                    {entry ? emotionMeta(entry.emotion).short : ""}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
