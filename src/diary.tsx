import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { classify } from "./lib/classify";
import { clearEntries, deleteEntry, deleteWhere, readEntries, writeEntries, writeEntry } from "./lib/db";
import { loadModel, type LinearModel } from "./lib/model";
import { sampleEntries } from "./lib/sample";
import type { Entry, Prediction } from "./types";

type DiaryContextValue = {
  entries: Entry[];
  byDate: Record<string, Entry>;
  ready: boolean;
  modelState: "loading" | "ready" | "fallback";
  classifyText: (text: string) => Prediction;
  saveEntry: (entry: Entry) => Promise<void>;
  removeEntry: (date: string) => Promise<void>;
  importEntries: (entries: Entry[]) => Promise<void>;
  loadDemo: () => Promise<void>;
  clearDemo: () => Promise<void>;
  clearAll: () => Promise<void>;
};

const DiaryContext = createContext<DiaryContextValue | null>(null);

export function DiaryProvider({ children }: { children: ReactNode }) {
  const [byDate, setByDate] = useState<Record<string, Entry>>({});
  const [ready, setReady] = useState(false);
  const [model, setModel] = useState<LinearModel | null>(null);
  const [modelState, setModelState] = useState<"loading" | "ready" | "fallback">("loading");

  useEffect(() => {
    let active = true;
    readEntries()
      .then((rows) => {
        if (!active) return;
        setByDate(Object.fromEntries(rows.map((entry) => [entry.date, entry])));
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });
    loadModel()
      .then((loaded) => {
        if (!active) return;
        setModel(loaded);
        setModelState("ready");
      })
      .catch(() => {
        if (active) setModelState("fallback");
      });
    return () => {
      active = false;
    };
  }, []);

  const classifyText = useCallback((text: string) => classify(text, model), [model]);

  const replace = useCallback((rows: Entry[]) => {
    setByDate(Object.fromEntries(rows.map((entry) => [entry.date, entry])));
  }, []);

  const saveEntry = useCallback(async (entry: Entry) => {
    await writeEntry(entry);
    setByDate((current) => ({ ...current, [entry.date]: entry }));
  }, []);

  const removeEntry = useCallback(async (date: string) => {
    await deleteEntry(date);
    setByDate((current) => {
      const next = { ...current };
      delete next[date];
      return next;
    });
  }, []);

  const importEntries = useCallback(async (rows: Entry[]) => {
    await writeEntries(rows);
    setByDate((current) => {
      const next = { ...current };
      for (const entry of rows) next[entry.date] = entry;
      return next;
    });
  }, []);

  const loadDemo = useCallback(async () => {
    const existing = new Set(Object.keys(byDate));
    const rows = sampleEntries((text) => classify(text, model)).filter((entry) => !existing.has(entry.date));
    if (rows.length === 0) return;
    await writeEntries(rows);
    setByDate((current) => {
      const next = { ...current };
      for (const entry of rows) next[entry.date] = entry;
      return next;
    });
  }, [byDate, model]);

  const clearDemo = useCallback(async () => {
    await deleteWhere((entry) => entry.demo);
    const rows = await readEntries();
    replace(rows);
  }, [replace]);

  const clearAll = useCallback(async () => {
    await clearEntries();
    setByDate({});
  }, []);

  const entries = useMemo(() => Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)), [byDate]);

  const value = useMemo<DiaryContextValue>(
    () => ({
      entries,
      byDate,
      ready,
      modelState,
      classifyText,
      saveEntry,
      removeEntry,
      importEntries,
      loadDemo,
      clearDemo,
      clearAll,
    }),
    [
      entries,
      byDate,
      ready,
      modelState,
      classifyText,
      saveEntry,
      removeEntry,
      importEntries,
      loadDemo,
      clearDemo,
      clearAll,
    ],
  );

  return <DiaryContext.Provider value={value}>{children}</DiaryContext.Provider>;
}

export function useDiary(): DiaryContextValue {
  const value = useContext(DiaryContext);
  if (!value) throw new Error("diary");
  return value;
}
