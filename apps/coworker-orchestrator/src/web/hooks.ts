import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { RunEvent, RunSummary } from "../shared/events";
import { redactClip, redactText, redactValue } from "../shared/redact";
import { api, ApiError, subscribeFeed, subscribeRun, type Health } from "./api";

// ---------------------------------------------------------------- routing (hash based)

export type Route = { page: "home" } | { page: "run"; runId: string; tab: string } | { page: "stage"; runId: string; query: string };

function parseHash(): Route {
  const stage = /^#\/stage\/([^/?]+)(?:\?(.*))?$/.exec(window.location.hash);
  if (stage) return { page: "stage", runId: stage[1]!, query: stage[2] ?? "" };
  const m = /^#\/runs\/([^/?]+)(?:\/([a-z]+))?/.exec(window.location.hash);
  return m ? { page: "run", runId: m[1]!, tab: m[2] ?? "story" } : { page: "home" };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const go = (hash: string) => {
  window.location.hash = hash;
};

// ---------------------------------------------------------------- preferences

export interface Prefs {
  presenter: boolean;
  theme: "light" | "dark";
  mask: boolean;
}

// v2: the Adobe-inspired look (v0.2.0) is dark by default, so a choice stored under the old
// look does not carry over.
const PREFS_KEY = "agent-coworker-prefs-v2";
const defaultPrefs: Prefs = { presenter: false, theme: "dark", mask: true };

export function usePrefs(): [Prefs, (p: Partial<Prefs>) => void] {
  const [prefs, setPrefs] = useState<Prefs>(() => {
    try {
      return { ...defaultPrefs, ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Partial<Prefs>) };
    } catch {
      return defaultPrefs;
    }
  });
  useEffect(() => {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    document.documentElement.dataset.theme = prefs.theme;
    document.body.classList.toggle("presenter", prefs.presenter);
  }, [prefs]);
  const update = useCallback((p: Partial<Prefs>) => setPrefs((old) => ({ ...old, ...p })), []);
  return [prefs, update];
}

// ---------------------------------------------------------------- masking ids for recordings

export interface Mask {
  on: boolean;
  text: (s: string | null | undefined) => string;
  /** Mask the whole text, then cut it: never the other way round. */
  clip: (s: string | null | undefined, max: number) => string;
  value: <T>(v: T) => T;
}

export const MaskContext = createContext<Mask>({ on: false, text: (s) => s ?? "", clip: (s, max) => redactClip(s ?? "", max, [], false), value: (v) => v });
export const useMask = () => useContext(MaskContext);

export function makeMask(on: boolean, terms: string[]): Mask {
  return {
    on,
    text: (s) => (s == null ? "" : on ? redactText(s, terms) : s),
    clip: (s, max) => redactClip(s ?? "", max, terms, on),
    value: (v) => (on ? redactValue(v, terms) : v),
  };
}

// ---------------------------------------------------------------- server state

export type HealthState = { health?: Health; status: "loading" | "ok" | "needs-token" | "error" };

export function useHealth(refreshMs = 15_000): HealthState {
  const [state, setState] = useState<HealthState>({ status: "loading" });
  useEffect(() => {
    let live = true;
    const load = () =>
      api
        .health()
        .then((health) => live && setState({ health, status: "ok" }))
        .catch((e: unknown) => live && setState((s) => ({ health: s.health, status: e instanceof ApiError && e.status === 401 ? "needs-token" : "error" })));
    load();
    const t = setInterval(load, refreshMs);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [refreshMs]);
  return state;
}

export function useRuns(): RunSummary[] {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  useEffect(() => {
    let live = true;
    api.runs().then((r) => live && setRuns(r)).catch(() => undefined);
    const off = subscribeFeed((m) => {
      if (m.type !== "run.summary") return;
      setRuns((old) => {
        const rest = old.filter((r) => r.runId !== m.summary.runId);
        return [m.summary, ...rest].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      });
    });
    return () => {
      live = false;
      off();
    };
  }, []);
  return runs;
}

/** All events of one run: loaded once, then streamed live until the run ends. */
export function useRunEvents(runId: string): { events: RunEvent[]; loaded: boolean; error?: string; fixture: boolean; external: boolean } {
  const [state, setState] = useState<{ events: RunEvent[]; loaded: boolean; error?: string; fixture: boolean; external: boolean }>({ events: [], loaded: false, fixture: false, external: false });
  useEffect(() => {
    let live = true;
    let off: (() => void) | undefined;
    setState({ events: [], loaded: false, fixture: false, external: false });
    api
      .run(runId)
      .then((r) => {
        if (!live) return;
        setState({ events: r.events, loaded: true, fixture: r.fixture, external: !!r.external });
        const done = r.events.some((e) => e.type === "run.finished");
        if (done) return;
        const last = r.events.length ? r.events[r.events.length - 1]!.seq : -1;
        off = subscribeRun(
          runId,
          last,
          (e) =>
            live &&
            setState((s) => (s.events.length && s.events[s.events.length - 1]!.seq >= e.seq ? s : { ...s, events: [...s.events, e] })),
          () => undefined,
        );
      })
      .catch((e: Error) => live && setState({ events: [], loaded: true, error: e.message, fixture: false, external: false }));
    return () => {
      live = false;
      off?.();
    };
  }, [runId]);
  return state;
}

// ---------------------------------------------------------------- clocks and replay

export function useNow(active: boolean, everyMs = 500): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [active, everyMs]);
  return now;
}

export interface Replay {
  active: boolean;
  playing: boolean;
  cursor: number; // number of events shown
  speed: number;
  /** Simulated wall-clock time at the cursor, for timers. */
  clock: number;
  start: () => void;
  exit: () => void;
  toggle: () => void;
  seek: (n: number) => void;
  setSpeed: (s: number) => void;
}

/**
 * Plays a recorded run back event by event with its original timing, sped up and with
 * long waits (a person thinking, a slow call) compressed to at most `maxGapMs`.
 */
export function useReplay(events: RunEvent[], maxGapMs = 2500): Replay {
  const [active, setActive] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [speed, setSpeed] = useState(2);
  const [clock, setClock] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ticker = useRef<ReturnType<typeof setInterval>>(undefined);

  const tsAt = useCallback((i: number) => (events[i] ? Date.parse(events[i]!.ts) : 0), [events]);

  useEffect(() => {
    clearTimeout(timer.current);
    clearInterval(ticker.current);
    if (!active || !playing) return;
    if (cursor >= events.length) {
      setPlaying(false);
      return;
    }
    const gap = cursor === 0 ? 0 : Math.min(tsAt(cursor) - tsAt(cursor - 1), maxGapMs * speed) / speed;
    const startedAt = Date.now();
    const base = cursor ? tsAt(cursor - 1) : tsAt(0);
    ticker.current = setInterval(() => setClock(base + (Date.now() - startedAt) * speed), 100);
    timer.current = setTimeout(() => {
      setClock(tsAt(cursor));
      setCursor((c) => c + 1);
    }, Math.max(0, gap));
    return () => {
      clearTimeout(timer.current);
      clearInterval(ticker.current);
    };
  }, [active, playing, cursor, speed, events.length, maxGapMs, tsAt]);

  return useMemo(
    () => ({
      active,
      playing,
      cursor: active ? cursor : events.length,
      speed,
      clock: active ? clock || tsAt(Math.max(0, cursor - 1)) : Date.now(),
      start: () => {
        setActive(true);
        setCursor(0);
        setClock(tsAt(0));
        setPlaying(true);
      },
      exit: () => {
        setActive(false);
        setPlaying(false);
      },
      toggle: () => setPlaying((p) => !p),
      seek: (n: number) => {
        setCursor(Math.max(0, Math.min(events.length, n)));
        setClock(tsAt(Math.max(0, n - 1)));
      },
      setSpeed,
    }),
    [active, playing, cursor, speed, clock, events.length, tsAt],
  );
}

// ---------------------------------------------------------------- formatting

export const fmtSecs = (ms?: number) => (ms === undefined ? "" : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

export function fmtDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return m ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
}

export const fmtTime = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "");

export function fmtAgo(iso: string, now = Date.now()): string {
  const s = Math.round((now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

export const fmtTokens = (n?: number) => (n === undefined ? "?" : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
