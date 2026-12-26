/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { FiArrowRight, FiCheckCircle, FiMoon, FiSun } from "react-icons/fi";
import { apiFetch } from "../../api";
import { pageRoutes } from "../../pageRoutes";
import { watchProgress } from "../../progressSync";
import { moduleName } from "./planOffers";
import InterviewPrep from "./InterviewPrep";
import PremiumRoadmaps from "./PremiumRoadmaps";
import "./library.css";

const pageSize = 12;

function LibraryList({ items, modules }) {
  const [filter, setFilter] = useState({});
  const [page, setPage] = useState(1);
  function update(field, value) {
    setFilter(previous => ({ ...previous, [field]: value }));
    setPage(1);
  }
  const selected = modules.includes(filter.module) ? filter.module : "";
  const collection = items.filter(item => !selected || item.module === selected);
  const solved = collection.filter(item => item.solved).length;
  const term = filter.search?.trim().toLowerCase() || "";
  const results = collection.filter(item =>
    (!filter.level || item.difficulty === filter.level) &&
    (!filter.status || item.solved === (filter.status === "solved")) &&
    [item.title, item.language, ...item.tags].some(value => value.toLowerCase().includes(term)));
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  function changePage(number) {
    setPage(number);
    document.getElementById("library-results").focus();
  }
  return <>
    <section className="library-tools" aria-label="Find Premium exercises">
      <div className="library-tabs">
        {(modules.length > 1 ? ["", ...modules] : modules).map(code =>
          <button type="button" key={code} aria-pressed={modules.length === 1 || selected === code}
            onClick={() => update("module", code)}>{code ? moduleName(code) : "All modules"}</button>)}
      </div>
      <div className="library-progress">
        <strong>{solved} of {collection.length} solved</strong>
        <progress aria-label="Module progress" value={solved} max={collection.length || 1} />
      </div>
      <div className="membership-filters">
        <input type="search" aria-label="Search library" placeholder="Search title, topic or language"
          value={filter.search || ""} onChange={event => update("search", event.target.value)} />
        <select aria-label="Difficulty" value={filter.level || ""} onChange={event => update("level", event.target.value)}>
          <option value="">All difficulties</option>
          {["Easy", "Medium", "Hard"].map(level => <option key={level}>{level}</option>)}
        </select>
        <select aria-label="Progress" value={filter.status || ""} onChange={event => update("status", event.target.value)}>
          <option value="">All progress</option>
          <option value="open">Unsolved</option>
          <option value="solved">Solved</option>
        </select>
        <button type="button" onClick={() => { setFilter({}); setPage(1); }}>Reset filters</button>
      </div>
    </section>
    <h2 id="library-results" tabIndex={-1} aria-live="polite">{results.length} {results.length === 1 ? "exercise" : "exercises"}</h2>
    {results.length ? <ul className="library-list">
      {results.slice(start, start + pageSize).map(item =>
        <li key={item.source + item.id}>
          <Link to={(item.source === "practice" ? "/practice-question/" : "/problem/") + item.id}>
            <div>
              <small>{[moduleName(item.module), item.difficulty, item.language].filter(Boolean).join(" · ")}</small>
              <h3>{item.title}</h3>
              {item.tags.length > 0 && <p>{item.tags.join(" · ")}</p>}
            </div>
            <span>{item.solved ? <><FiCheckCircle aria-hidden="true" /> Solved · Review</> : "Solve"} <FiArrowRight aria-hidden="true" /></span>
          </Link>
        </li>)}
    </ul> : <p className="premium-empty">{collection.length
      ? "No exercises match these filters. Try a different search or reset filters."
      : "No Premium exercises have been published for this selection yet."}</p>}
    {pages > 1 && <nav className="library-pages" aria-label="Library pages">
      <button disabled={current === 1} onClick={() => changePage(current - 1)}>Previous</button>
      <span>{current} / {pages}</span>
      <button disabled={current === pages} onClick={() => changePage(current + 1)}>Next</button>
    </nav>}
  </>;
}

export default function PremiumLibrary({ account, theme, onToggleTheme, path }) {
  const interview = path === pageRoutes.premiumInterview;
  const roadmap = path === pageRoutes.premiumRoadmaps;
  const [state, setState] = useState({});
  const [attempt, setAttempt] = useState(0);
  function retry() {
    setState({});
    setAttempt(value => value + 1);
  }
  useEffect(() => watchProgress(async signal => {
    try {
      const response = await apiFetch("/api" + path, { signal, cache: "no-store" });
      if (signal.aborted) return;
      if (response.status === 401) return setState({ redirect: pageRoutes.login });
      if (response.status === 403) return setState({ redirect: pageRoutes.premium });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (signal.aborted) return;
      if (data.account !== account || !Array.isArray(data.items) || (interview && !Array.isArray(data.questions))
        || (roadmap && !data.lessons?.length)) throw new Error();
      setState({ data, recheckAt: Number.isFinite(data.recheckAfterMs) ? Date.now() + data.recheckAfterMs : null });
    } catch {
      if (!signal.aborted) setState({ error: true });
    }
  }), [account, attempt, path, interview, roadmap]);
  useEffect(() => {
    if (!Number.isFinite(state.recheckAt)) return;
    const timer = setTimeout(retry, Math.min(state.recheckAt - Date.now(), 2147483647));
    return () => clearTimeout(timer);
  }, [state.recheckAt]);
  if (state.redirect) return <Navigate to={state.redirect} replace />;
  return <main className={`premium-page premium-library ${theme === "dark" ? "premium-page-dark" : ""}`}>
    <div className="premium-page-inner">
      {state.error ? <p role="alert">Could not load Premium content. <button className="library-action" onClick={retry}>Retry</button></p>
        : !state.data ? <p className="premium-loading" role="status">Checking Premium access…</p>
        : <>
          <nav className="premium-nav" aria-label="Library navigation">
            {interview || roadmap ? <Link className="premium-brand" to={pageRoutes.premiumLibrary}>← Premium Library</Link>
              : state.data.paidMember ? <Link className="premium-brand" to={pageRoutes.premiumDashboard}>← Premium Dashboard</Link>
              : <Link className="premium-brand" to={pageRoutes.premium}>← Premium Plans</Link>}
            <button type="button" aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"} onClick={onToggleTheme}>
              {theme === "dark" ? <FiSun /> : <FiMoon />}
            </button>
          </nav>
          <header className="premium-hero">
            {roadmap ? <h1>Learning <span>Roadmaps</span></h1> :
              interview ? <h1>Interview <span>Preparation</span></h1> : <h1><span>Premium</span> Library</h1>}
            {state.data.trialExpiresAt && <p>Free trial ends {new Date(state.data.trialExpiresAt).toLocaleString("en-IN",
              { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST</p>}
            {roadmap ? <p>Learn a concept, check your understanding and solve the related exercises.</p> :
              interview ? <p>Practice a timed coding round or rehearse a spoken answer.</p>
              : <p>Explore your unlocked exercises and revisit previous solves. <Link to={pageRoutes.premiumRoadmaps}>Learning roadmaps →</Link>{" "}
                <Link to={pageRoutes.premiumInterview}>Interview preparation →</Link></p>}
          </header>
          {roadmap ? <PremiumRoadmaps data={state.data} onRefresh={retry} onPass={id =>
            setState(current => !current.data ? current : { ...current, data: { ...current.data,
              lessons: current.data.lessons.map(row => row.id === id ? { ...row, passed: true } : row) } })} />
            : interview ? <InterviewPrep data={state.data} onRefresh={retry} onMark={(id, reviewed) =>
            setState(current => !current.data ? current : { ...current, data: { ...current.data,
              questions: current.data.questions.map(q => q.id === id ? { ...q, reviewed } : q) } })} />
            : <LibraryList items={state.data.items} modules={state.data.modules} />}
        </>}
    </div>
  </main>;
}
