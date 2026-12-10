import { useRef, useState } from "react";
import { useDiary } from "../diary";
import { parseBackup, serializeBackup } from "../lib/backup";
import { todayISO } from "../lib/dates";
import { useTheme, type ThemeChoice } from "../theme";
import { Dialog } from "./ui";

const THEMES: Array<{ id: ThemeChoice; label: string }> = [
  { id: "light", label: "밝게" },
  { id: "dark", label: "어둡게" },
  { id: "system", label: "기기" },
];

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { theme, setTheme } = useTheme();
  const diary = useDiary();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState<null | "demo" | "all">(null);
  const hasDemo = diary.entries.some((entry) => entry.demo);

  function exportFile() {
    const blob = new Blob([serializeBackup(diary.entries)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `감정달력-${todayISO()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setMessage("이 기기에 JSON 파일을 저장했어요.");
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      const rows = parseBackup(await file.text());
      await diary.importEntries(rows);
      setMessage(`${rows.length}개의 기록을 가져왔어요.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "파일을 읽지 못했어요.");
    }
  }

  return (
    <Dialog title="설정" onClose={onClose}>
      <section className="space-y-3">
        <h3 className="text-sm font-medium">화면</h3>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="화면 밝기">
          {THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={theme === item.id}
              className={`min-h-11 rounded-full border text-sm ${theme === item.id ? "border-ink bg-ink text-paper" : "border-line"}`}
              onClick={() => setTheme(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>
      <section className="mt-6 space-y-2">
        <h3 className="text-sm font-medium">기록</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" className="min-h-11 rounded-2xl border border-line px-3 text-sm" onClick={exportFile}>
            JSON 내보내기
          </button>
          <button type="button" className="min-h-11 rounded-2xl border border-line px-3 text-sm" onClick={() => fileRef.current?.click()}>
            JSON 가져오기
          </button>
          <input
            ref={fileRef}
            className="sr-only"
            type="file"
            accept="application/json"
            aria-label="JSON 파일 선택"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void onFile(file);
            }}
          />
          <button type="button" className="min-h-11 rounded-2xl border border-line px-3 text-sm" onClick={() => void diary.loadDemo()}>
            예시 기록 넣기
          </button>
          <button type="button" className="min-h-11 rounded-2xl border border-line px-3 text-sm disabled:opacity-40" disabled={!hasDemo} onClick={() => setConfirm("demo")}>
            예시만 지우기
          </button>
        </div>
        {confirm === "demo" ? (
          <Confirm
            label="예시 기록만 지울까요? 직접 쓴 날은 남아요."
            onCancel={() => setConfirm(null)}
            onConfirm={() => {
              void diary.clearDemo();
              setConfirm(null);
              setMessage("예시 기록을 지웠어요.");
            }}
          />
        ) : null}
        <button type="button" className="min-h-11 w-full rounded-2xl border border-line px-3 text-sm text-accent" onClick={() => setConfirm("all")}>
          모든 기록 지우기
        </button>
        {confirm === "all" ? (
          <Confirm
            label="이 기기의 기록을 모두 지울까요? 내보낸 파일은 따로 남습니다."
            onCancel={() => setConfirm(null)}
            onConfirm={() => {
              void diary.clearAll();
              setConfirm(null);
              setMessage("기록을 모두 지웠어요.");
            }}
          />
        ) : null}
        <p className="min-h-5 text-sm text-muted" aria-live="polite">
          {message}
        </p>
      </section>
      <section className="mt-6 space-y-2 text-sm leading-relaxed text-muted">
        <h3 className="font-medium text-ink">이 달력에 대해</h3>
        <p>하루 한 줄은 이 브라우저의 저장 공간에만 남습니다. 문장을 서버로 보내지 않고, 감정은 같이 실어 둔 작은 모델이 이 기기에서 읽습니다.</p>
        <p>모델이 틀리면 직접 고치세요. 고친 감정은 그 날에 덮어 저장되고, 다시 학습시키지는 않습니다. 모델을 못 열면 단어 사전으로만 추정합니다.</p>
      </section>
    </Dialog>
  );
}

function Confirm({ label, onConfirm, onCancel }: { label: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="rounded-2xl bg-paper p-3">
      <p className="text-sm">{label}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" className="min-h-11 flex-1 rounded-full bg-accent text-sm text-accent-ink" onClick={onConfirm}>
          지울게요
        </button>
        <button type="button" className="min-h-11 flex-1 rounded-full border border-line text-sm" onClick={onCancel}>
          취소
        </button>
      </div>
    </div>
  );
}
