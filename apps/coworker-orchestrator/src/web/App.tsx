import { useEffect, useMemo } from "react";
import { Home } from "./components/Home";
import { RunPage } from "./components/RunPage";
import { go, makeMask, MaskContext, useHealth, usePrefs, useRoute } from "./hooks";

export function App() {
  const route = useRoute();
  const [prefs, setPrefs] = usePrefs();
  const health = useHealth();
  const mask = useMemo(() => makeMask(prefs.mask, health?.redactTerms ?? []), [prefs.mask, health?.redactTerms]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "p") setPrefs({ presenter: !prefs.presenter });
      else if (e.key === "m") setPrefs({ mask: !prefs.mask });
      else if (e.key === "t") setPrefs({ theme: prefs.theme === "light" ? "dark" : "light" });
      else if (e.key === "Escape" && prefs.presenter) setPrefs({ presenter: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prefs, setPrefs]);

  return (
    <MaskContext.Provider value={mask}>
      <div className="app">
        <header className="topbar">
          <button className="brand" onClick={() => go("#/")} title="Home">
            <span className="brand-mark" aria-hidden>
              <span className="actor-dot claude" />
              <span className="actor-dot coworker" />
            </span>
            <span className="brand-text">
              <strong>Agent + Coworker</strong>
              <span className="brand-sub">Claude Agent SDK orchestrates. Adobe CX Coworker brings the Adobe know-how.</span>
            </span>
          </button>
          <div className="topbar-right">
            <label className="toggle" title="Mask org ids, user ids, episode ids and emails (m)">
              <input type="checkbox" checked={prefs.mask} onChange={(e) => setPrefs({ mask: e.target.checked })} />
              <span>Mask ids</span>
            </label>
            <label className="toggle" title="Bigger type and story only, for the room (p)">
              <input type="checkbox" checked={prefs.presenter} onChange={(e) => setPrefs({ presenter: e.target.checked })} />
              <span>Presenter</span>
            </label>
            <button className="btn ghost small" onClick={() => setPrefs({ theme: prefs.theme === "light" ? "dark" : "light" })} title="Theme (t)">
              {prefs.theme === "light" ? "Dark" : "Light"}
            </button>
          </div>
        </header>
        <main className="main">{route.page === "run" ? <RunPage key={route.runId} runId={route.runId} tab={route.tab} health={health} /> : <Home health={health} />}</main>
      </div>
    </MaskContext.Provider>
  );
}
