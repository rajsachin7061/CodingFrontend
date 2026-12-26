import { useState } from "react";
import { Link } from "react-router-dom";
import { useLearningData } from "../useLearningData";
import "./SubmissionHistory.css";

const names = { python: "Python", java: "Java", cpp: "C++", javascript: "JavaScript", html: "HTML", css: "CSS" };
const extensions = { python: "py", java: "java", cpp: "cpp", javascript: "js", html: "html", css: "css" };
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Kolkata",
});

function ReadState({ state, retry }) {
  if (state.sessionError) return <p role="alert">{state.sessionError}</p>;
  if (state.error) return <p role="alert">Could not load this record.{" "}
    <button type="button" onClick={retry}>Retry</button></p>;
  return <p role="status">Loading...</p>;
}

function SourceCode({ item, account, restoreRef }) {
  const bank = item.source === "practice" ? "practice-question-data" : "problems";
  const path = "/api/" + bank + "/" + item.problemId + "/submissions/" + item.id;
  const [state, retry] = useLearningData(path, account);
  const [message, setMessage] = useState("");
  if (!state.data || state.error) return <ReadState state={state} retry={retry} />;
  const { code, language } = state.data;
  if (!code) return <p>No source code was recorded.</p>;
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage("Copied.");
    } catch {
      setMessage("Select the code below to copy it manually.");
    }
  }
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([code], { type: "text/plain" }));
    link.download = "submission-" + item.id + "." + (extensions[language] || "txt");
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <div className="sh-code">
    <div className="sh-actions">
      <button type="button" onClick={copy}>Copy</button>
      <button type="button" onClick={download}>Download</button>
      {restoreRef && <button type="button" onClick={() => {
        if (!restoreRef.current) return setMessage("Wait for the editor to load.");
        setMessage(restoreRef.current(language, code));
      }}>Load in editor</button>}
      <span role="status">{message}</span>
    </div>
    <pre tabIndex={0}><code>{code}</code></pre>
  </div>;
}

export default function SubmissionHistory({ account, endpoint = "/api/learning/submissions", restoreRef }) {
  const [filters, setFilters] = useState({});
  const [pages, setPages] = useState([]);
  const [expanded, setExpanded] = useState("");
  const params = new URLSearchParams(filters);
  if (pages.length) params.set("before", pages.at(-1));
  const [state, retry] = useLearningData(endpoint + "?" + params, account);
  const all = !restoreRef;
  function filter(name, value) {
    setExpanded("");
    setPages([]);
    setFilters({ ...filters, [name]: value });
  }
  const data = state.data;
  return <section className="sh-history" aria-label="Submission history">
    <h2>Submission history</h2>
    <p>Newest first · India time · Submitted solutions only</p>
    <div className="sh-actions">
      {all && <select aria-label="Problem source" onChange={e => filter("source", e.target.value)}>
        <option value="">All sources</option><option value="problem">Problems and contests</option>
        <option value="practice">Practice</option>
      </select>}
      <select aria-label="Submission status" onChange={e => filter("status", e.target.value)}>
        <option value="">All verdicts</option><option>Accepted</option><option>Failed</option>
      </select>
      <select aria-label="Submission language" onChange={e => filter("language", e.target.value)}>
        <option value="">All languages</option>
        {Object.entries(names).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    {!data || state.error ? <ReadState state={state} retry={retry} /> :
      !data.items.length ? <p>No submissions found.</p> :
      data.items.map(item => {
        const key = item.source + item.id;
        const open = key === expanded;
        const practice = item.source === "practice";
        const date = Date.parse(item.createdAt);
        return <article key={key} className="sh-entry">
          {all && <Link to={(practice ? "/practice-question/" : "/problem/") + item.problemId}>
            {item.problemSlug?.replaceAll("-", " ") || "Open problem"}</Link>}
          <div className="sh-row">
            <strong data-accepted={item.status === "Accepted"}>{item.verdict || item.status}</strong>
            <span>{names[item.language] || item.language}</span>
            {item.totalCount > 0 && <span>{item.passedCount} / {item.totalCount} tests passed</span>}
            <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? "" : key)}>
              {open ? "Hide code" : "View code"}
            </button>
          </div>
          <small>{item.contest ? "Contest" : practice ? "Practice" : "Problem"} · {Number.isFinite(date) ? dateFormat.format(date) : "Date unavailable"}
            {item.runtime && " · " + item.runtime}{item.memory && " · " + item.memory}
            {item.score !== "" && item.score != null && " · Score " + item.score}
          </small>
          {open && <SourceCode item={item} account={account} restoreRef={restoreRef} />}
        </article>;
      })}
    {(pages.length > 0 || data?.next) && <div className="sh-actions">
      <button type="button" disabled={!pages.length} onClick={() => {
        setExpanded(""); setPages(pages.slice(0, -1));
      }}>Newer</button>
      <span>Page {pages.length + 1}</span>
      <button type="button" disabled={!data?.next} onClick={() => {
        setExpanded(""); setPages([...pages, data.next]);
      }}>Older</button>
    </div>}
  </section>;
}
