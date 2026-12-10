import { useEffect, useRef, type ReactNode } from "react";
import { EMOTIONS, emotionMeta } from "../content/emotions";
import type { EmotionId } from "../types";
import { EmotionIcon } from "./Icons";

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.querySelector<HTMLElement>("button, input, textarea, [href]")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[rgb(31_26_23_/_0.42)] p-3 sm:items-center" onMouseDown={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        className="max-h-[min(85dvh,760px)] w-full max-w-lg overflow-auto rounded-3xl border border-line bg-paper-2 p-5 shadow-[0_24px_70px_rgb(31_26_23_/_0.2)] sm:p-6"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="dialog-title" className="text-lg font-semibold">
            {title}
          </h2>
          <button type="button" className="min-h-11 rounded-full px-3 text-sm text-muted" onClick={onClose}>
            닫기
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Legend({ active, onPick }: { active?: EmotionId | "all"; onPick?: (id: EmotionId | "all") => void }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {onPick ? (
        <li>
          <FilterChip pressed={active === "all"} onClick={() => onPick("all")}>
            전체
          </FilterChip>
        </li>
      ) : null}
      {EMOTIONS.map((emotion) => (
        <li key={emotion.id}>
          {onPick ? (
            <FilterChip pressed={active === emotion.id} onClick={() => onPick(emotion.id)}>
              <Swatch id={emotion.id} />
              {emotion.label}
            </FilterChip>
          ) : (
            <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-paper-2 px-3 text-sm">
              <Swatch id={emotion.id} />
              {emotion.label}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function FilterChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm ${pressed ? "border-ink bg-ink text-paper" : "border-line bg-paper-2"}`}
    >
      {children}
    </button>
  );
}

export function Swatch({ id }: { id: EmotionId }) {
  const meta = emotionMeta(id);
  return (
    <span className="inline-flex h-5 w-5 items-center justify-center rounded-md" style={{ background: meta.swatch, color: meta.onSwatch }}>
      <EmotionIcon id={id} className="h-3.5 w-3.5" />
    </span>
  );
}

export function FieldLabel({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <span className="text-sm font-medium">{children}</span>
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </div>
  );
}
