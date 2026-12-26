import SubmissionHistory from "./SubmissionHistory";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowRight, FiAward, FiCalendar, FiCheckCircle, FiTarget, FiZap } from "react-icons/fi";
import quizCategories, { getQuizCategoryPath } from "./QuizCategories";
import { useLearningData } from "../useLearningData";
import "./StudentDashboard.css";

function dateLabel(date, options) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
}

function Metric({ icon: Icon, title, value, note, tone }) {
  return <div className={"sd-card sd-metric " + tone}>
    <span className="sd-icon"><Icon aria-hidden="true" /></span>
    <div><span>{title}</span><strong>{value}</strong><small>{note}</small></div>
  </div>;
}

function Activity({ week }) {
  const peak = Math.max(1, ...week.map(day => day.count));
  return <section className="sd-card sd-activity">
    <h2>Last 7 days</h2>
    <p>Distinct problems solved each day · IST</p>
    <div className="sd-chart">
      {week.map(({ date, count }, i) =>
        <div key={date} className="sd-day" aria-label={date + ", " + count + " solved"}>
          <b>{count}</b>
          <div style={{ height: count ? Math.max(3, count / peak * 92) : 0 }} />
          <span>{i === 6 ? "Today" : dateLabel(date, { weekday: "short" })}</span>
        </div>)}
    </div>
  </section>;
}

function Recent({ rows, expanded, toggle }) {
  return <section className="sd-card sd-recent">
    <h2>Recent submissions</h2>
    {rows.length ? <ul>{rows.map((row, index) =>
      <li key={index}>
        <div>{row.id ? <Link to={"/problem/" + row.id}>{row.title}</Link> : <strong>{row.title}</strong>}
          <small>{row.language} · {dateLabel(row.date, { day: "numeric", month: "short" })}</small>
        </div>
        <span className={row.status === "Accepted" ? "sd-pass" : "sd-fail"}>{row.status}</span>
      </li>)}</ul> :
      <p>Your submitted solutions will appear here. <Link to="/all-problem">Choose a problem</Link></p>}
    <button type="button" className="sd-history-toggle" aria-expanded={expanded} onClick={toggle}>
      {expanded ? "Hide submission history" : "View all submissions"}
    </button>
  </section>;
}

function ChallengeCard({ challenge }) {
  if (!challenge) {
    return <section className="sd-card sd-next">
      <div className="sd-kicker">Daily challenge</div>
      <h2>No new challenge available</h2>
      <p>Review a previous solution or explore another topic.</p>
      <Link className="sd-button" to="/all-problem">Browse problems <FiArrowRight aria-hidden="true" /></Link>
    </section>;
  }
  const { id, title, difficulty, topic, completed, date } = challenge;
  return <section className={"sd-card sd-next" + (completed ? " sd-complete" : "")} aria-label="Daily challenge">
    <div className="sd-kicker">Daily challenge &middot; {dateLabel(date, { day: "numeric", month: "short" })}</div>
    <h2>{title}</h2>
    <p>{difficulty}{topic && <> &middot; {topic}</>}</p>
    {completed && <p className="sd-confirmed"><FiCheckCircle aria-hidden="true" /> Completed today</p>}
    <Link className="sd-button" to={"/problem/" + id}>
      {completed ? "Review problem" : "Solve challenge"} <FiArrowRight aria-hidden="true" />
    </Link>
  </section>;
}

function Suggestion({ label, title, reason, to }) {
  const content = <>
    <span className="sd-kicker">{label}</span>
    <strong>{title}{to && <FiArrowRight aria-hidden="true" />}</strong>
    <small>{reason}</small>
  </>;
  return to ? <Link to={to}>{content}</Link> : <div>{content}</div>;
}

function Recommendations({ data }) {
  const { recommendation: next, focus, review, path } = data;
  if (!next && !focus && !review && !path) return null;
  return <section className="sd-card sd-suggestions" aria-label="Recommended for you">
    <h2>Recommended for you</h2>
    <div>
      {next && <Suggestion label={"Next problem \u00b7 " + next.difficulty}
        title={next.title} reason={next.reason} to={"/problem/" + next.id} />}
      {focus && <Suggestion label="Quiz focus" title={focus.category}
        reason={focus.correct + " of " + focus.total + " correct, counting each question once."}
        to={quizCategories.includes(focus.category) ? getQuizCategoryPath(focus.category) : null} />}
      {review && <Suggestion label="Time to revisit" title={review.title}
        reason={"Last solved " + review.days + " days ago. Try it again without hints."}
        to={"/problem/" + review.id} />}
      {path && <Suggestion label={"Learning path \u00b7 " + path.name} title={path.moduleTitle}
        reason={path.reason} to={"/practice/" + encodeURIComponent(path.slug)} />}
    </div>
  </section>;
}

export function TopicPerformance({ topics }) {
  const [view, setView] = useState(topics.quiz.length || !topics.coding.length ? "quiz" : "coding");
  const [expanded, setExpanded] = useState(false);
  const [highest, setHighest] = useState(false);
  const quiz = view === "quiz";
  const rows = highest ? [...topics[view]].reverse() : topics[view];
  return <section className="sd-card sd-topics" aria-labelledby="sd-topic-heading">
    <div className="sd-topic-header">
      <h2 id="sd-topic-heading">Performance by topic</h2>
      <div className="sd-topic-switch" role="group" aria-label="Performance measure">
        {["quiz", "coding"].map(key => <button key={key} type="button" aria-pressed={view === key}
          onClick={() => { setView(key); setExpanded(false); }}>
          {key === "quiz" ? "Quiz accuracy" : "Coding progress"}
        </button>)}
      </div>
    </div>
    <p>{quiz ? "Latest answer per question across completed quizzes. Mixed quizzes count toward each topic. Contests are excluded."
      : "Solved problems in your available coding library. A problem counts once per tag. Practice-only exercises are separate."}</p>
    {!rows.length ? <p>{quiz ? "Finish a quiz to see your results by topic." :
      "No tagged coding problems are available yet."}</p> : <>
      <div className="sd-topic-order">
        <small>{rows.length} {rows.length === 1 ? "topic" : "topics"}</small>
        {rows.length > 1 && <select aria-label="Sort topics" value={highest ? "high" : "low"}
          onChange={event => setHighest(event.target.value === "high")}>
          <option value="low">Lowest first</option>
          <option value="high">Highest first</option>
        </select>}
      </div>
      <ul>
        {rows.slice(0, expanded ? rows.length : 5).map(row => {
          const name = quiz ? row.category : row.name;
          const value = quiz ? row.correct : row.solved;
          const percent = value === row.total ? 100 : Math.min(99, Math.round(value * 100 / row.total));
          const target = quiz ? (quizCategories.includes(name) ? getQuizCategoryPath(name) : null)
            : row.nextId && "/problem/" + row.nextId;
          return <li key={name}>
            <div><strong>{name}</strong>
              <small>{value} of {row.total} {quiz ? "correct" : "solved"}</small>
            </div>
            <div className="sd-topic-score">
              <div aria-hidden="true"><span style={{ width: percent + "%" }} /></div>
              <strong>{percent}%</strong>
            </div>
            {target ? <Link to={target} aria-label={(quiz ? "Quiz on " : "Practise ") + name}>
              {quiz ? "Take quiz" : "Practise"} <FiArrowRight aria-hidden="true" /></Link>
              : !quiz && <small>Complete</small>}
          </li>;
        })}
      </ul>
      {rows.length > 5 && <button className="sd-topic-more" type="button" aria-expanded={expanded}
        onClick={() => setExpanded(value => !value)}>{expanded ? "Show fewer" : "Show all " + rows.length + " topics"}</button>}
    </>}
  </section>;
}

function Progress({ data, published }) {
  const [history, setHistory] = useState(false);
  const { solved, streak, accuracy, rank, goal, week } = data;
  const today = week.at(-1).count;
  const remaining = Math.max(0, goal - today);
  return <>
    <div className="sd-metrics">
      <Metric icon={FiCheckCircle} tone="green" title="Problems solved" value={solved}
        note="All-time unique solves" />
      <Metric icon={FiZap} tone="orange" title="Coding streak" value={streak.current + (streak.current === 1 ? " day" : " days")}
        note={"Best · " + streak.longest + (streak.longest === 1 ? " day" : " days")} />
      <Metric icon={FiTarget} tone="purple" title="Quiz accuracy" value={accuracy === null ? "—" : accuracy + "%"}
        note={data.answered ? data.correct + " of " + data.answered + " correct" : "Finish a quiz to see this"} />
      <Metric icon={FiAward} tone="blue" title="Contest rank" value={rank ? "#" + rank : "—"}
        note={rank ? "Best contest attempt" : published ? "No ranked attempt" : "Results unpublished"} />
    </div>
    <div className="sd-grid">
      <ChallengeCard challenge={data.challenge} />
      <section className="sd-card sd-goal">
        <div className="sd-ring" style={{ "--progress": Math.min(1, today / goal) * 360 + "deg" }}>
          <strong>{today}<small> / {goal}</small></strong>
        </div>
        <div><h2>Today’s goal</h2>
          <p>{remaining ? "Solve " + remaining + (remaining === 1 ? " more problem" : " more problems") + " today." :
            "Goal reached. Nice work!"}</p>
          <small>Resets at midnight IST</small>
        </div>
      </section>
    </div>
    <Recommendations data={data} />
    {data.topics && <TopicPerformance topics={data.topics} />}
    <div className="sd-grid sd-history">
      <Recent rows={data.recent} expanded={history} toggle={() => setHistory(value => !value)} />
      <Activity week={week} />
    </div>
    {history && <div className="sd-card sd-history-all">
      <SubmissionHistory account={data.account} />
    </div>}
  </>;
}

function SyncNotice({ state, retry }) {
  if (state.sessionError) return <p role="alert">{state.sessionError}</p>;
  if (!state.error) return null;
  return <p role="status">
    {state.data ? "Showing saved progress. Updates are delayed." : "Could not load your progress."}{" "}
    <button type="button" className="sd-button" onClick={retry}>Try again</button>
  </p>;
}

function ResumeLearning({ account }) {
  const [state, retry] = useLearningData("/api/learning/resume", account);
  const items = state.data?.items;
  if (state.sessionError || (!items?.length && !state.error)) return null;
  const labels = { module: "Practice module", problem: "Coding problem", practice: "Practice question", compiler: "Editor" };
  const languages = { cpp: "C++", java: "Java", python: "Python", javascript: "JavaScript", html: "HTML", css: "CSS" };
  return <section className="sd-card sd-resume">
    <h2>Continue learning</h2>
    <SyncNotice state={state} retry={retry} />
    {items?.length > 0 && <div>{items.map(item =>
      <Link key={item.source} to={item.path}>
        <span><small>{labels[item.source]}{item.language && " ? " + languages[item.language]}</small>
          {item.title}</span>
        <FiArrowRight aria-hidden="true" />
      </Link>)}</div>}
  </section>;
}

export default function StudentDashboard({ user, published, contestKey }) {
  const [dayKey, setDayKey] = useState(0);
  const [state, retry] = useLearningData("/api/learning/dashboard", user.id, published, contestKey + ":" + dayKey);
  useEffect(() => {
    const now = Date.now();
    const day = 86400000;
    // India time is UTC+05:30 year-round, matching the server calendar.
    const midnight = setTimeout(() => setDayKey(value => value + 1), day - (now + 19800000) % day + 500);
    return () => clearTimeout(midnight);
  }, [dayKey]);
  const first = user.name?.trim().split(/\s+/)[0] || "Coder";
  return <section className="student-dashboard" aria-label="Your learning dashboard">
    <div className="sd-heading">
      <div><div className="sd-kicker">Learning dashboard</div>
        <h1>Welcome back, {first}!</h1>
      </div>
      <Link className="sd-profile" to="/profile">View profile <FiArrowRight aria-hidden="true" /></Link>
    </div>
    {!state.sessionError && <ResumeLearning account={user.id} />}
    <SyncNotice state={state} retry={retry} />
    {state.data ? <Progress data={state.data} published={published} /> :
      !state.error && !state.sessionError && <div role="status" className="sd-card">Loading your progress...</div>}
  </section>;
}

export function ContestRow({ name, subtitle, disabled, open, published, toggle, expanded, leaderboard }) {
  return <section className="student-dashboard sd-card sd-contest" aria-label="Contest and quiz">
    <span className="sd-icon"><FiCalendar aria-hidden="true" /></span>
    <div><h2>{name}</h2><p>{subtitle}</p></div>
    <div className="sd-actions">
      {published && <button type="button" aria-expanded={expanded} onClick={toggle}>Leaderboard</button>}
      <Link to="/quiz/start/">Take a quiz</Link>
      <button type="button" className="sd-button" disabled={disabled} onClick={open}>View contest</button>
    </div>
    {expanded && published && <div className="sd-ranking">
      {leaderboard.length ? leaderboard.map((row, i) => <div key={i}>
        <strong>#{i + 1} {row.name}</strong>
        <span>{row.totalCorrect} correct · {row.avgTimePerQuestion.toFixed(2)}s avg</span>
      </div>) : <p>No contest results to show.</p>}
    </div>}
  </section>;
}
