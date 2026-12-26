/* eslint-disable react/prop-types */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../../api";
import { moduleName } from "./planOffers";

const levels = ["Easy", "Medium", "Hard"];

function CodingRound({ items, account }) {
  const navigate = useNavigate();
  const [level, setLevel] = useState("");
  const [topic, setTopic] = useState("");
  const [minutes, setMinutes] = useState(30);
  const [choice, setChoice] = useState("");
  const topics = [...new Set(items.flatMap(item => item.tags))].sort();
  const key = item => item.source + "/" + item.id;
  const pool = items.filter(item => (!level || level === item.difficulty) && (!topic || item.tags.includes(topic)))
    .sort((a,b) => Number(a.solved) - Number(b.solved) || levels.indexOf(a.difficulty) - levels.indexOf(b.difficulty));
  const selected = pool.find(item => key(item) === choice) || pool[0];
  function start() {
    const path = selected.source === "practice" ? "/practice-question/" : "/problem/";
    navigate(path + selected.id, { state: { interview: { account, id: selected.id, minutes, start: Date.now() } } });
  }
  if (!items.length) return <p className="premium-empty">No coding exercises are available for your modules yet. Try a spoken question above.</p>;
  return <div className="prep-round">
    <div className="prep-controls">
      <label>Topic<select value={topic} onChange={e => { setTopic(e.target.value); setChoice(""); }}>
        <option value="">All topics</option>
        {topics.map(tag => <option key={tag}>{tag}</option>)}
      </select></label>
      <label>Difficulty<select value={level} onChange={e => { setLevel(e.target.value); setChoice(""); }}>
        <option value="">All levels</option>
        {levels.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Round length<select value={minutes} onChange={e => setMinutes(Number(e.target.value))}>
        {[15,30,45,60].map(value => <option key={value} value={value}>{value} minutes</option>)}
      </select></label>
    </div>
    {!selected ? <p>No exercise matches this combination. Try another topic or difficulty.</p> : <>
      <label>Exercise · Unsolved first<select value={key(selected)} onChange={e => setChoice(e.target.value)}>
        {pool.map(item => <option key={key(item)} value={key(item)}>
          {item.title} · {moduleName(item.module)} · {item.difficulty}{item.solved ? " · Solved" : ""}
        </option>)}
      </select></label>
      <div className="prep-guide">
        <strong>Plan your round</strong>
        <ol>
          <li>Clarify the inputs and walk through an example.</li>
          <li>Explain your approach, then implement and test it.</li>
          <li>Discuss complexity and check a boundary case.</li>
        </ol>
      </div>
      <p>The timer starts when you open the exercise. It won’t submit your work. Use AI Mentor for optional interview questions.</p>
      <button className="prep-primary" type="button" onClick={start}>Start {minutes}-minute round →</button>
    </>}
  </div>;
}

function SpokenPractice({ questions, onMark, onRefresh }) {
  const [index, setIndex] = useState(() => Math.max(0, questions.findIndex(q => !q.reviewed)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const question = questions[index];
  if (!question) return null;
  async function mark() {
    setBusy(true);
    setError("");
    try {
      const reviewed = !question.reviewed;
      const response = await apiFetch("/api/premium/interview", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: question.id, reviewed }),
      });
      if ([401,403].includes(response.status)) return onRefresh();
      if (!response.ok || !(await response.json()).saved) throw new Error();
      onMark(question.id, reviewed);
    } catch { setError("Couldn’t save your review. Try again."); }
    finally { setBusy(false); }
  }
  return <div className="prep-round">
    <small>Question {index + 1} of {questions.length} · {question.reviewed ? "Reviewed" : "Not reviewed"}</small>
    <h2>{question.prompt}</h2>
    <p>Answer aloud in one or two minutes, then compare your reasoning.</p>
    <details key={question.id} className="prep-guide">
      <summary>Show answer guide</summary>
      <p>{question.guide}</p>
      <strong>Follow-up</strong>
      <p>{question.followUp}</p>
    </details>
    <div className="library-tabs">
      <button type="button" disabled={busy || !index} onClick={() => setIndex(index - 1)}>Previous</button>
      <button type="button" className="prep-primary" disabled={busy} onClick={mark}>
        {busy ? "Saving…" : question.reviewed ? "Review again later" : "Mark reviewed"}</button>
      <button type="button" disabled={busy || index === questions.length - 1} onClick={() => setIndex(index + 1)}>Next</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </div>;
}

export default function InterviewPrep({ data, onMark, onRefresh }) {
  const [track, setTrack] = useState("Coding");
  const { items, questions } = data;
  const tracks = ["Coding", ...new Set(questions.map(q => q.topic))];
  return <section className="library-tools interview-prep" aria-label="Interview practice">
    <div className="library-tabs">
      {tracks.map(name => <button type="button" key={name} aria-pressed={track === name}
        onClick={() => setTrack(name)}>{name}</button>)}
    </div>
    <div className="prep-progress" role="status">
      <span>{items.filter(q => q.solved).length} of {items.length} exercises solved</span>
      <span>{questions.filter(q => q.reviewed).length} of {questions.length} questions self-reviewed</span>
    </div>
    {track === "Coding" ? <CodingRound items={items} account={data.account} />
      : <SpokenPractice key={track} questions={questions.filter(q => q.topic === track)} onMark={onMark} onRefresh={onRefresh} />}
  </section>;
}
