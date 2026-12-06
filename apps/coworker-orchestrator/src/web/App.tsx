import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { Home } from "./components/Home";
import { RunPage } from "./components/RunPage";
import { parseStageOptions, StagePage } from "./components/Stage";
import { go, makeMask, MaskContext, useHealth, usePrefs, useRoute } from "./hooks";

export function App() {
  const route = useRoute();
  const [prefs, setPrefs] = usePrefs();
  const { health, status } = useHealth();
  const mask = useMemo(() => makeMask(prefs.mask, health?.redactTerms ?? []), [prefs.mask, health?.redactTerms]);
  // With masking on, wait for the extra terms to mask before showing any run data.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 3000);
    return () => clearTimeout(t);
  }, []);
  const ready = !prefs.mask || !!health || waited || status === "error";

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

  if (route.page === "stage") {
    return (
      <MaskContext.Provider value={mask}>
        {status === "needs-token" ? (
          <main className="main">
            <TokenGate />
          </main>
        ) : !ready ? (
          <div className="page-loading">Loading...</div>
        ) : (
          <StagePage key={`${route.runId}?${route.query}`} runId={route.runId} options={parseStageOptions(route.query)} />
        )}
      </MaskContext.Provider>
    );
  }

  return (
    <MaskContext.Provider value={mask}>
      <div className="app">
        <header className="topbar">
          <button className="brand" onClick={() => go("#/")} title="Home">
            <span className="st-mark" aria-hidden>
              <i />
              <i />
            </span>
            <span className="brand-text">
              <strong>Agent + Coworker</strong>
            </span>
            <span className="st-tag console-tag">console</span>
          </button>
          <span className="topbar-pattern operator-only">
            <b>PATTERN 02</b>
            <strong>Inbound</strong>
            <span>an outside agent uses Coworker, over MCP</span>
          </span>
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
        <main className="main">
          {status === "needs-token" ? (
            <TokenGate />
          ) : !ready ? (
            <div className="page-loading">Loading...</div>
          ) : route.page === "run" ? (
            <RunPage key={route.runId} runId={route.runId} tab={route.tab} health={health} />
          ) : (
            <Home health={health} />
          )}
        </main>
      </div>
    </MaskContext.Provider>
  );
}

/** Remote access: the server asks for DASHBOARD_TOKEN once and keeps it in an HttpOnly cookie. */
function TokenGate() {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string>();
  return (
    <form
      className="card token-gate"
      onSubmit={(e) => {
        e.preventDefault();
        api
          .session(token)
          .then(() => window.location.reload())
          .catch((err: Error) => setError(err.message));
      }}
    >
      <h3>Dashboard token</h3>
      <p className="muted small">This dashboard is opened from another host. Enter the DASHBOARD_TOKEN set on the server.</p>
      <input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoFocus aria-label="Dashboard token" />
      {error && <div className="error">{error}</div>}
      <button className="btn primary" disabled={!token}>
        Continue
      </button>
    </form>
  );
}
