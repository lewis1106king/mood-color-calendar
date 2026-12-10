const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

export function todayISO(now = new Date()): string {
  return toISODate(now);
}

export function addDays(iso: string, amount: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + amount);
  return toISODate(date);
}

export function sameDayLastMonth(iso: string): string {
  const date = parseISODate(iso);
  const last = new Date(date.getFullYear(), date.getMonth(), 0).getDate();
  const day = Math.min(date.getDate(), last);
  return toISODate(new Date(date.getFullYear(), date.getMonth() - 1, day));
}

export function weekdayIndex(iso: string): number {
  return parseISODate(iso).getDay();
}

export function weekdayName(iso: string): string {
  return WEEKDAYS[weekdayIndex(iso)] ?? "일";
}

export function formatFullDate(iso: string): string {
  const date = parseISODate(iso);
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEKDAYS[date.getDay()]}요일`;
}

export function formatMonthDay(iso: string): string {
  const date = parseISODate(iso);
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

export function monthGrid(year: number, month: number): Array<string | null> {
  const first = new Date(year, month, 1);
  const count = new Date(year, month + 1, 0).getDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < first.getDay(); i += 1) cells.push(null);
  for (let day = 1; day <= count; day += 1) cells.push(toISODate(new Date(year, month, day)));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function yearWeeks(year: number): Array<Array<string | null>> {
  const first = new Date(year, 0, 1);
  const last = new Date(year, 11, 31);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  const end = new Date(last);
  end.setDate(last.getDate() + (6 - last.getDay()));
  const cells: Array<string | null> = [];
  for (let cursor = new Date(start); cursor.getTime() <= end.getTime(); cursor.setDate(cursor.getDate() + 1)) {
    cells.push(cursor.getFullYear() === year ? toISODate(cursor) : null);
  }
  const weeks: Array<Array<string | null>> = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}

export function monthLabelColumns(year: number, weeks: Array<Array<string | null>>): Array<number | null> {
  const columns: Array<number | null> = Array.from({ length: 12 }, () => null);
  weeks.forEach((week, column) => {
    for (const iso of week) {
      if (!iso) continue;
      const date = parseISODate(iso);
      if (date.getFullYear() === year && date.getDate() === 1 && columns[date.getMonth()] === null) {
        columns[date.getMonth()] = column;
      }
    }
  });
  return columns;
}

export function eachDate(start: string, end: string): string[] {
  const dates: string[] = [];
  for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) dates.push(cursor);
  return dates;
}

export const WEEKDAY_LABELS = WEEKDAYS;
