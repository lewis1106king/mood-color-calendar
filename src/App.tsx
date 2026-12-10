import { useEffect, useRef, useState } from "react";
import { CalendarIcon, SearchIcon, SettingsIcon, TrendIcon, YearIcon } from "./components/Icons";
import { MonthView } from "./components/MonthView";
import { SearchView } from "./components/SearchView";
import { SettingsDialog } from "./components/SettingsDialog";
import { TrendsView } from "./components/TrendsView";
import { YearView } from "./components/YearView";
import { DiaryProvider, useDiary } from "./diary";
import { parseISODate, todayISO } from "./lib/dates";
import { ThemeProvider } from "./theme";

type View = "month" | "year" | "trends" | "search";

const NAV: Array<{ id: View; label: string; icon: typeof CalendarIcon }> = [
  { id: "month", label: "달력", icon: CalendarIcon },
  { id: "year", label: "한 해", icon: YearIcon },
  { id: "trends", label: "흐름", icon: TrendIcon },
  { id: "search", label: "찾기", icon: SearchIcon },
];

export function App() {
  return (
    <ThemeProvider>
      <DiaryProvider>
        <Shell />
      </DiaryProvider>
    </ThemeProvider>
  );
}

function Shell() {
  const today = parseISODate(todayISO());
  const diary = useDiary();
  const [view, setView] = useState<View>("month");
  const [selected, setSelected] = useState(todayISO());
  const [monthCursor, setMonthCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [yearCursor, setYearCursor] = useState(today.getFullYear());
  const [settings, setSettings] = useState(false);
  const hasDemo = diary.entries.some((entry) => entry.demo);
  const demoRequested = useRef(false);

  useEffect(() => {
    if (!diary.ready || diary.modelState === "loading" || demoRequested.current) return;
    if (new URLSearchParams(window.location.search).get("demo") !== "1") return;
    if (diary.entries.length > 0) {
      demoRequested.current = true;
      return;
    }
    demoRequested.current = true;
    void diary.loadDemo();
  }, [diary.ready, diary.modelState, diary.entries.length, diary.loadDemo]);

  function openDay(iso: string) {
    const date = parseISODate(iso);
    setSelected(iso);
    setMonthCursor({ year: date.getFullYear(), month: date.getMonth() });
    setView("month");
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-paper-2 focus:px-4 focus:py-3">
        본문으로
      </a>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line px-5 py-6 md:flex">
        <Brand />
        <nav className="mt-8 flex flex-col gap-1" aria-label="주요">
          {NAV.map((item) => (
            <NavButton key={item.id} item={item} current={view === item.id} onClick={() => setView(item.id)} />
          ))}
        </nav>
        <p className="mt-auto text-xs leading-relaxed text-muted">기록은 이 기기에만 남아요.</p>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 px-3 py-3 md:px-8 md:pt-6">
          <div className="md:hidden">
            <Brand />
          </div>
          <div className="ml-auto flex items-center gap-2">
            {hasDemo ? (
              <button type="button" className="min-h-11 rounded-full border border-line bg-paper-2 px-3 text-sm" onClick={() => void diary.clearDemo()}>
                예시 지우기
              </button>
            ) : null}
            <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-line bg-paper-2" aria-label="설정" onClick={() => setSettings(true)}>
              <SettingsIcon className="h-5 w-5" />
            </button>
          </div>
        </header>
        {hasDemo ? <p className="px-3 text-sm text-muted md:px-8">예시 기록이 들어 있어요. 원하는 날을 고치면 그 날은 내 기록이 됩니다.</p> : null}
        {diary.ready && diary.entries.length === 0 && view === "month" ? (
          <div className="mx-3 mt-2 rounded-3xl border border-dashed border-line bg-paper-2 p-5 md:mx-8">
            <p className="text-base font-medium">아직 칠해진 날이 없어요.</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">한 줄을 남기거나, 예시로 일 년의 색을 먼저 둘러볼 수 있어요.</p>
            <button type="button" className="mt-3 min-h-11 rounded-full bg-accent px-4 text-sm font-medium text-accent-ink" onClick={() => void diary.loadDemo()}>
              예시로 둘러보기
            </button>
          </div>
        ) : null}
        <main id="main" className="flex-1 px-3 pb-28 pt-2 md:px-8 md:pb-16 md:pt-4">
          {view === "month" ? (
            <MonthView
              year={monthCursor.year}
              month={monthCursor.month}
              selected={selected}
              onSelect={openDay}
              onShift={(delta) => {
                const date = new Date(monthCursor.year, monthCursor.month + delta, 1);
                setMonthCursor({ year: date.getFullYear(), month: date.getMonth() });
              }}
            />
          ) : null}
          {view === "year" ? (
            <YearView
              year={yearCursor}
              onShift={(delta) => setYearCursor((value) => value + delta)}
              onOpen={openDay}
            />
          ) : null}
          {view === "trends" ? <TrendsView /> : null}
          {view === "search" ? <SearchView onOpen={openDay} /> : null}
        </main>
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur md:hidden" aria-label="주요">
          <ul className="grid grid-cols-4">
            {NAV.map((item) => (
              <li key={item.id}>
                <NavButton item={item} current={view === item.id} onClick={() => setView(item.id)} stacked />
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {settings ? <SettingsDialog onClose={() => setSettings(false)} /> : null}
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2">
      <span className="grid h-9 w-9 grid-cols-2 gap-0.5 rounded-xl bg-paper-2 p-1.5" aria-hidden="true">
        <span className="rounded-[3px] bg-[#F2C14E]" />
        <span className="rounded-[3px] bg-[#1F9D8A]" />
        <span className="rounded-[3px] bg-[#2C4A7A]" />
        <span className="rounded-[3px] bg-[#D85A2A]" />
      </span>
      <span className="text-base font-semibold tracking-tight">감정 달력</span>
    </div>
  );
}

function NavButton({
  item,
  current,
  onClick,
  stacked = false,
}: {
  item: (typeof NAV)[number];
  current: boolean;
  onClick: () => void;
  stacked?: boolean;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      aria-current={current ? "page" : undefined}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-2xl px-3 text-sm ${stacked ? "w-full flex-col justify-center gap-0.5 py-1.5" : ""} ${current ? "bg-ink text-paper" : "text-ink"}`}
    >
      <Icon className="h-5 w-5" />
      {item.label}
    </button>
  );
}
