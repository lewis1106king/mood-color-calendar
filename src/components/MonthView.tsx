import { useEffect, useMemo, useState } from "react";
import { cellPaint, emotionMeta, glyphInk, intensityLabel } from "../content/emotions";
import { useDiary } from "../diary";
import { WEEKDAY_LABELS, addDays, formatFullDate, formatMonthDay, monthGrid, sameDayLastMonth, todayISO, weekdayName } from "../lib/dates";
import type { EmotionId } from "../types";
import { EmotionIcon } from "./Icons";
import { Legend } from "./ui";

const LEVELS: Array<{ id: "low" | "mid" | "high"; label: string; value: number }> = [
  { id: "low", label: "낮음", value: 0.28 },
  { id: "mid", label: "보통", value: 0.57 },
  { id: "high", label: "높음", value: 0.9 },
];

export function MonthView({
  year,
  month,
  selected,
  onSelect,
  onShift,
}: {
  year: number;
  month: number;
  selected: string;
  onSelect: (iso: string) => void;
  onShift: (delta: number) => void;
}) {
  const { byDate, modelState, classifyText, saveEntry, removeEntry } = useDiary();
  const today = todayISO();
  const entry = byDate[selected];
  const [draft, setDraft] = useState(entry?.text ?? "");
  const [settled, setSettled] = useState(entry?.text ?? "");
  const [manual, setManual] = useState<null | { emotion: EmotionId; intensity: number }>(
    entry?.source === "user" ? { emotion: entry.emotion, intensity: entry.intensity } : null,
  );
  const [correcting, setCorrecting] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const text = entry?.text ?? "";
    setDraft(text);
    setSettled(text);
    setManual(entry?.source === "user" ? { emotion: entry.emotion, intensity: entry.intensity } : null);
    setCorrecting(false);
  }, [selected, entry?.updatedAt, entry?.text, entry?.source, entry?.emotion, entry?.intensity]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(draft), 180);
    return () => window.clearTimeout(timer);
  }, [draft]);

  useEffect(() => {
    setStatus("");
  }, [selected]);

  const prediction = useMemo(() => (settled.trim().length >= 2 ? classifyText(settled) : null), [classifyText, settled]);
  const shownEmotion = manual?.emotion ?? prediction?.emotion;
  const shownIntensity = manual?.intensity ?? prediction?.intensity ?? 0;
  const cells = monthGrid(year, month);
  const memoryDate = sameDayLastMonth(today);
  const memory = byDate[memoryDate];
  const future = selected > today;

  async function save() {
    const text = draft.trim();
    const live = text.length >= 2 ? classifyText(text) : null;
    if (!live || future) return;
    const now = Date.now();
    await saveEntry({
      date: selected,
      text,
      emotion: manual?.emotion ?? live.emotion,
      intensity: manual?.intensity ?? live.intensity,
      confidence: manual ? 1 : live.confidence,
      source: manual ? "user" : live.source,
      modelEmotion: live.emotion,
      modelConfidence: live.confidence,
      createdAt: entry?.createdAt ?? now,
      updatedAt: now,
      demo: false,
    });
    setStatus("이 날의 마음을 남겼어요.");
    setCorrecting(false);
  }

  async function remove() {
    await removeEntry(selected);
    setDraft("");
    setManual(null);
    setStatus("이 날의 기록을 지웠어요.");
  }

  function moveSelection(delta: number) {
    const next = addDays(selected, delta);
    if (next > today) return;
    onSelect(next);
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-6">
        <header className="flex items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted">{year}년</p>
            <h1 className="text-3xl font-semibold tracking-tight">{month + 1}월</h1>
          </div>
          <div className="flex gap-2">
            <button type="button" className="min-h-11 min-w-11 rounded-full border border-line bg-paper-2" onClick={() => onShift(-1)} aria-label="이전 달">
              ←
            </button>
            <button
              type="button"
              className="min-h-11 min-w-11 rounded-full border border-line bg-paper-2 disabled:opacity-40"
              onClick={() => onShift(1)}
              aria-label="다음 달"
              disabled={new Date(year, month + 1, 1) > new Date()}
            >
              →
            </button>
          </div>
        </header>

        <section className="rounded-3xl border border-line bg-paper-2 p-4 sm:p-5" aria-labelledby="composer-title">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="composer-title" className="text-base font-semibold">
              {formatFullDate(selected)}
            </h2>
            {selected !== today ? (
              <button type="button" className="min-h-11 text-sm text-accent" onClick={() => onSelect(today)}>
                오늘로
              </button>
            ) : (
              <span className="text-sm text-muted">오늘</span>
            )}
          </div>
          <label className="block">
            <span className="sr-only">오늘 한 줄</span>
            <textarea
              value={draft}
              maxLength={100}
              rows={3}
              disabled={future}
              placeholder={future ? "아직 오지 않은 날이에요." : "오늘 하루를 한 문장으로 남겨 보세요"}
              aria-label="오늘 한 줄"
              className="min-h-24 w-full resize-none rounded-2xl border border-line bg-paper px-4 py-3 text-base leading-relaxed outline-none placeholder:text-muted"
              onChange={(event) => {
                const next = event.target.value.replace(/\n/g, " ");
                setDraft(next);
                if (manual && next.trim() !== (entry?.text ?? "")) setManual(null);
                setStatus("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void save();
                }
              }}
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {modelState === "loading" && draft.trim().length >= 2 ? (
              <p className="text-sm text-muted">감정을 준비하고 있어요.</p>
            ) : null}
            {shownEmotion && prediction ? (
              <p className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-sm" style={{ background: cellPaint(shownEmotion, shownIntensity) }}>
                <EmotionIcon id={shownEmotion} className="h-4 w-4" style={{ color: glyphInk(shownEmotion, shownIntensity) }} />
                <span style={{ color: glyphInk(shownEmotion, shownIntensity) }}>
                  {emotionMeta(shownEmotion).label} · {intensityLabel(shownIntensity)}
                  {manual ? " · 직접 고름" : ` · ${prediction.source === "keyword" ? "단어로" : "확신"} ${Math.round(prediction.confidence * 100)}%`}
                </span>
              </p>
            ) : null}
            <span className="ml-auto text-xs text-muted tabular-nums">{draft.trim().length}/100</span>
          </div>
          {prediction && prediction.confidence < 0.45 && !manual ? (
            <p className="mt-2 text-sm text-muted">확신이 낮아요. 다르게 느껴지면 직접 고칠 수 있어요.</p>
          ) : null}
          {modelState === "fallback" ? (
            <p className="mt-2 text-sm text-muted">감정 모델을 불러오지 못해, 단어로만 추정하고 있어요.</p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-11 rounded-full bg-accent px-5 text-sm font-medium text-accent-ink disabled:opacity-40"
              disabled={!prediction || future}
              onClick={() => void save()}
            >
              {entry ? "고쳐서 남기기" : "남기기"}
            </button>
            <button
              type="button"
              className="min-h-11 rounded-full border border-line px-4 text-sm disabled:opacity-40"
              disabled={!prediction || future}
              aria-expanded={correcting}
              onClick={() => setCorrecting((value) => !value)}
            >
              감정 고치기
            </button>
            {entry ? (
              <button type="button" className="min-h-11 rounded-full px-4 text-sm text-muted" onClick={() => void remove()}>
                지우기
              </button>
            ) : null}
          </div>
          {correcting && prediction ? (
            <div className="mt-4 space-y-3 border-t border-line pt-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(["joy", "calm", "sad", "angry", "anxious", "flutter"] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={(manual?.emotion ?? prediction.emotion) === id}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-line px-2 text-sm"
                    style={{ background: cellPaint(id, 0.85), color: glyphInk(id, 0.85) }}
                    onClick={() => setManual({ emotion: id, intensity: manual?.intensity ?? prediction.intensity })}
                  >
                    <EmotionIcon id={id} className="h-4 w-4" />
                    {emotionMeta(id).label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                {LEVELS.map((level) => (
                  <button
                    key={level.id}
                    type="button"
                    aria-pressed={intensityLabel(manual?.intensity ?? prediction.intensity) === level.label}
                    className="min-h-11 flex-1 rounded-full border border-line text-sm"
                    onClick={() => setManual({ emotion: manual?.emotion ?? prediction.emotion, intensity: level.value })}
                  >
                    {level.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <p className="mt-3 min-h-5 text-sm text-muted" aria-live="polite">
            {status}
          </p>
        </section>

        <section aria-labelledby="month-grid-title">
          <h2 id="month-grid-title" className="sr-only">
            {year}년 {month + 1}월 달력
          </h2>
          <div className="mb-2 grid grid-cols-7 gap-1 text-center text-xs text-muted" aria-hidden="true">
            {WEEKDAY_LABELS.map((label) => (
              <span key={label} className="py-1">
                {label}
              </span>
            ))}
          </div>
          <div
            role="grid"
            aria-label={`${year}년 ${month + 1}월`}
            className="grid grid-cols-7 gap-1"
            onKeyDown={(event) => {
              const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
              if (!delta) return;
              event.preventDefault();
              moveSelection(delta);
            }}
          >
            {cells.map((iso, index) => {
              if (!iso) return <div key={`empty-${index}`} />;
              const dayEntry = byDate[iso];
              const day = Number(iso.slice(-2));
              const isFuture = iso > today;
              const label = dayEntry
                ? `${formatFullDate(iso)}, ${emotionMeta(dayEntry.emotion).label}, 강도 ${intensityLabel(dayEntry.intensity)}`
                : formatFullDate(iso);
              return (
                <button
                  key={iso}
                  type="button"
                  role="gridcell"
                  disabled={isFuture}
                  aria-current={iso === today ? "date" : undefined}
                  aria-pressed={iso === selected}
                  aria-label={label}
                  onClick={() => onSelect(iso)}
                  className="relative flex aspect-square min-h-11 items-center justify-center rounded-2xl border text-sm disabled:opacity-40"
                  style={{
                    background: dayEntry ? cellPaint(dayEntry.emotion, dayEntry.intensity) : "transparent",
                    borderColor: iso === today ? "var(--accent)" : "var(--line)",
                    color: dayEntry ? glyphInk(dayEntry.emotion, dayEntry.intensity) : "var(--ink)",
                    boxShadow: iso === selected ? "inset 0 0 0 2px var(--ink)" : undefined,
                  }}
                >
                  <span className="absolute left-1.5 top-1 text-[11px] font-medium tabular-nums">{day}</span>
                  {dayEntry ? <EmotionIcon id={dayEntry.emotion} className="mt-2 h-4 w-4" /> : null}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        <section className="rounded-3xl border border-line bg-paper-2 p-5" aria-labelledby="memory-title">
          <p className="text-xs font-medium tracking-wide text-muted">지난달 오늘</p>
          <h2 id="memory-title" className="mt-1 text-lg font-semibold">
            {formatMonthDay(memoryDate)} {weekdayName(memoryDate)}요일
          </h2>
          {memory ? (
            <button type="button" className="mt-3 w-full rounded-2xl p-3 text-left" style={{ background: cellPaint(memory.emotion, memory.intensity) }} onClick={() => onSelect(memory.date)}>
              <span className="text-sm font-medium" style={{ color: glyphInk(memory.emotion, memory.intensity) }}>
                {emotionMeta(memory.emotion).label}
              </span>
              <p className="mt-1 text-sm leading-relaxed" style={{ color: glyphInk(memory.emotion, memory.intensity) }}>
                {memory.text}
              </p>
            </button>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-muted">지난달 이 날에는 남겨 둔 문장이 없어요.</p>
          )}
        </section>
        <section className="rounded-3xl border border-line bg-paper-2 p-5" aria-labelledby="legend-title">
          <h2 id="legend-title" className="mb-3 text-sm font-medium">
            감정 색
          </h2>
          <Legend />
          <p className="mt-3 text-xs leading-relaxed text-muted">색만으로 구분하지 않아요. 이름과 모양을 같이 둡니다. 진할수록 세기가 높아요.</p>
        </section>
      </aside>
    </div>
  );
}
