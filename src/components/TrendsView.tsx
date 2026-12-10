import { useMemo, useState } from "react";
import { emotionMeta, valence } from "../content/emotions";
import { useDiary } from "../diary";
import { distribution, entriesInRange, summarySentence, weeklyPoints, type TrendRange } from "../lib/insights";
import { todayISO } from "../lib/dates";
import { EMOTION_IDS } from "../types";

const RANGES: Array<{ id: TrendRange; label: string }> = [
  { id: "month", label: "이번 달" },
  { id: "days90", label: "90일" },
  { id: "year", label: "올해" },
];

export function TrendsView() {
  const { entries } = useDiary();
  const [range, setRange] = useState<TrendRange>("month");
  const today = todayISO();
  const scoped = useMemo(() => entriesInRange(entries, today, range), [entries, today, range]);
  const counts = distribution(scoped);
  const points = weeklyPoints(scoped);
  const sentence = summarySentence(scoped);
  const max = Math.max(1, ...EMOTION_IDS.map((id) => counts[id]));
  const width = 320;
  const height = 140;
  const path = points
    .map((point, index) => {
      const x = points.length === 1 ? width / 2 : (index / (points.length - 1)) * (width - 16) + 8;
      const y = height - 16 - point.valence * (height - 32);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm text-muted">마음의 흐름</p>
        <h1 className="text-3xl font-semibold tracking-tight">흐름</h1>
      </header>
      <div className="flex flex-wrap gap-2" role="group" aria-label="기간">
        {RANGES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={range === item.id}
            className={`min-h-11 rounded-full border px-4 text-sm ${range === item.id ? "border-ink bg-ink text-paper" : "border-line bg-paper-2"}`}
            onClick={() => setRange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="text-base leading-relaxed">{sentence}</p>
      <section className="rounded-3xl border border-line bg-paper-2 p-5" aria-labelledby="dist-title">
        <h2 id="dist-title" className="mb-4 text-sm font-medium">
          감정 분포
        </h2>
        <ul className="space-y-3">
          {EMOTION_IDS.map((id) => (
            <li key={id} className="grid grid-cols-[4.5rem_1fr_2rem] items-center gap-3 text-sm">
              <span>{emotionMeta(id).label}</span>
              <span className="h-3 overflow-hidden rounded-full bg-paper">
                <span className="block h-full rounded-full" style={{ width: `${(counts[id] / max) * 100}%`, background: emotionMeta(id).swatch }} />
              </span>
              <span className="text-right tabular-nums text-muted">{counts[id]}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-3xl border border-line bg-paper-2 p-5" aria-labelledby="week-title">
        <h2 id="week-title" className="mb-2 text-sm font-medium">
          주별 기분
        </h2>
        {points.length === 0 ? (
          <p className="text-sm text-muted">기록이 쌓이면 주별로 이어 보여 드려요.</p>
        ) : (
          <svg role="img" aria-label={sentence} viewBox={`0 0 ${width} ${height}`} className="h-40 w-full">
            <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {points.map((point, index) => {
              const x = points.length === 1 ? width / 2 : (index / (points.length - 1)) * (width - 16) + 8;
              const y = height - 16 - point.valence * (height - 32);
              return <circle key={point.label} cx={x} cy={y} r="4.5" fill={emotionMeta(point.dominant).swatch} stroke="var(--paper-2)" strokeWidth="2" />;
            })}
          </svg>
        )}
        <p className="text-xs text-muted">위로 갈수록 기쁨과 설렘, 아래로 갈수록 슬픔과 분노에 가깝습니다. 점 색은 그 주의 가장 많은 감정이에요.</p>
        <table className="sr-only">
          <caption>주별 감정</caption>
          <tbody>
            {points.map((point) => (
              <tr key={point.label}>
                <td>{point.label}</td>
                <td>{emotionMeta(point.dominant).label}</td>
                <td>{point.count}일</td>
                <td>{valence(point.dominant).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
