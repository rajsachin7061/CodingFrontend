import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { FiAward, FiCheckCircle, FiCopy, FiExternalLink, FiCode } from "react-icons/fi";
import { BADGE_THRESHOLDS } from "../badges";
import ActivityCalendar from "./ActivityCalendar";
import { request } from "./assessmentApi";
import "./DeveloperProfile.css";

export const platforms = { github: "GitHub", linkedin: "LinkedIn", portfolio: "Portfolio",
  leetcode: "LeetCode", codechef: "CodeChef", hackerrank: "HackerRank" };
const languages = { java: "Java", python: "Python", cpp: "C++" };

export function ShareProfile({ handle }) {
  const [status, set] = useState("");
  const url = window.location.origin + "/u/" + handle;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      set("Copied");
    } catch { set("manual"); }
  }
  return <div className="dp-share">
    <button type="button" onClick={copy}><FiCopy aria-hidden="true" />{status === "Copied" ? status : "Copy profile link"}</button>
    {status === "manual" && <input aria-label="Public profile URL" value={url} readOnly onFocus={e => e.target.select()} />}
  </div>;
}

function External({ href, children }) {
  return href && <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc">{children} <FiExternalLink aria-hidden="true" /></a>;
}

function Tags({ text }) {
  const items = [...new Set(text.split(",").map(item => item.trim()).filter(Boolean))];
  return <ul className="dp-tags">{items.map(item => <li key={item}>{item}</li>)}</ul>;
}

function Statistics({ stats }) {
  const badges = BADGE_THRESHOLDS.filter(b => stats.solved >= b.threshold);
  return <section className="dp-card">
    <h2><FiCheckCircle aria-hidden="true" /> Coding achievements</h2>
    <dl className="dp-numbers">
      {Object.entries({ "Problems solved": stats.solved, Level: stats.level, XP: stats.xp,
        "Coding streak": stats.streak + (stats.streak === 1 ? " day" : " days") }).map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className="dp-grid">
      <div><h3>Global problems by difficulty</h3>
        {Object.entries(stats.counts).map(([label, count]) => label === "Unrated" && !count ? null :
          <div className="dp-bar" key={label}><span>{label}</span>
            <progress aria-label={label} value={count} max={stats.solved || 1} /><b>{count}</b></div>)}
      </div>
      {!!stats.skills.length && <div><h3>Global and practice solves by language</h3>
        {stats.skills.map(row => <div className="dp-bar" key={row.language}>
          <span>{Object.hasOwn(languages, row.language) ? languages[row.language] : row.language}</span>
          <progress aria-label={row.language} value={row.solved} max={row.attempted} />
          <b>{row.solved} / {row.attempted}</b>
        </div>)}
        <small>Solved out of attempted, counted once per language.</small>
      </div>}
    </div>
    {!!badges.length && <ul className="dp-tags">{badges.map(b => <li key={b.label}>
      <FiAward aria-hidden="true" />{b.label}</li>)}</ul>}
  </section>;
}

export function DeveloperProfile({ profile: p, preview = false }) {
  const name = p.displayName || "@" + p.handle;
  return <article className="dp-content">
    <header className="dp-banner">
      {p.photo ? <img alt="" src={p.photo} /> : <span className="dp-initial">{(p.displayName || p.handle)[0].toUpperCase()}</span>}
      <div>
        {p.displayName && <span>@{p.handle}</span>}
        <h1>{name}</h1>
        {p.headline && <p>{p.headline}</p>}
        <small>{[p.location, p.college, p.year && "Class of " + p.year].filter(Boolean).join(" · ")}</small>
        {p.openToWork && <strong>Open to work</strong>}
      </div>
      {!preview && <ShareProfile handle={p.handle} />}
    </header>
    {(p.bio || p.skills || p.interests || Object.values(p.links).some(Boolean)) &&
      <section className="dp-card">
        <h2>About me</h2>
        {p.bio && <p>{p.bio}</p>}
        {p.interests && <p><b>Career interests</b> · {p.interests}</p>}
        {p.skills && <Tags text={p.skills} />}
        <div className="dp-links">{Object.entries(platforms).map(([key, label]) =>
          <External key={key} href={p.links[key]}>{label}</External>)}</div>
      </section>}
    {p.stats && <Statistics stats={p.stats} />}
    {!!p.completedPaths?.length && <section className="dp-card"><h2>Completed learning paths</h2>
      <ul className="dp-tags">{p.completedPaths.map(name => <li key={name}>{name}</li>)}</ul></section>}
    {!!p.projects.length && <section className="dp-card">
      <h2>Featured projects</h2>
      <div className="dp-grid">{p.projects.map((project, index) => <article className="dp-tile" key={index}>
        {project.image && <img loading="lazy" src={project.image} alt="" />}
        <h3>{project.title}</h3><p>{project.description}</p>
        {project.stack && <Tags text={project.stack} />}
        <div className="dp-links"><External href={project.repository}>GitHub</External><External href={project.demo}>Live demo</External></div>
      </article>)}</div>
    </section>}
    {!!p.certificates.length && <section className="dp-card">
      <h2>Certificates</h2>
      <div className="dp-grid">{p.certificates.map(item =>
        <Link className="dp-tile" key={item.id} to={"/certificate/" + item.id}>
          <FiAward aria-hidden="true" /><b>{item.title}</b><span>{item.path} · Verify certificate</span>
        </Link>)}</div>
    </section>}
    {p.calendar && <ActivityCalendar calendar={p.calendar} />}
  </article>;
}

export function PublicDeveloperPage() {
  const { handle } = useParams();
  const [state, set] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    request("/api/public/profiles/" + encodeURIComponent(handle), null, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) set({ handle, data }); })
      .catch(error => { if (!controller.signal.aborted) set({ handle, error }); });
    return () => controller.abort();
  }, [handle]);
  const { data, error } = state.handle === handle ? state : {};
  const title = data ? (data.displayName || "@" + data.handle) + " | CodeSnipers" : "Developer profile | CodeSnipers";
  return <main className="dp-page">
    <Helmet>
      <title>{title}</title>
      <meta name="robots" content={data ? "index,follow" : "noindex,nofollow"} />
      {data && <meta name="description" content={data.headline || title} />}
      {data && <link rel="canonical" href={window.location.origin + "/u/" + data.handle} />}
    </Helmet>
    <div className="dp-toolbar"><Link to="/"><FiCode aria-hidden="true" /> CodeSnipers</Link>Developer profile</div>
    {data ? <DeveloperProfile key={handle} profile={data} /> :
      <p className="dp-card" role="status">{!error ? "Loading profile…" : error.status === 404
        ? "Profile unavailable." : "Could not load this profile. Please try again."}</p>}
  </main>;
}
