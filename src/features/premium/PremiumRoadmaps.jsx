/* eslint-disable react/prop-types */
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch } from "../../api";
import { pageRoutes } from "../../pageRoutes";
import { notifyProgress } from "../../progressSync";
import { moduleName } from "./planOffers";
import { premiumPath } from "./roadmapProgress";
import "./roadmaps.css";

function KnowledgeCheck({ step, onPass, onRefresh }) {
  const [choice, setChoice] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  async function check(event) {
    event.preventDefault();
    if (busy || choice === null) return;
    setBusy(true);
    try {
      const response = await apiFetch("/api/premium/roadmaps", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: step.id, choice }),
      });
      if ([401, 403].includes(response.status)) return onRefresh();
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (result.passed) {
        onPass(step.id);
        notifyProgress();
      } else setFeedback("Try again. " + result.hint);
    } catch { setFeedback("Couldn’t check your answer. Please try again."); }
    finally { setBusy(false); }
  }
  if (step.passed) return <p role="status" className="path-passed">✓ Knowledge check passed</p>;
  return <form onSubmit={check}>
    <fieldset disabled={busy}>
      <legend>{step.question}</legend>
      {step.choices.map((answer, i) => <label key={answer}>
        <input type="radio" name="choice" checked={choice === i}
          onChange={() => { setChoice(i); setFeedback(""); }} />{answer}
      </label>)}
    </fieldset>
    {feedback && <p role="status">{feedback}</p>}
    <button className="library-action" disabled={busy || choice === null}>{busy ? "Checking…" : "Check answer"}</button>
  </form>;
}

export default function PremiumRoadmaps({ data, onRefresh, onPass }) {
  const [params, setParams] = useSearchParams();
  const modules = ["DSA", "PRACTICE"].filter(code => data.modules.includes(code));
  const module = modules.includes(params.get("track")) ? params.get("track") : modules[0];
  const path = premiumPath(data, module);
  const step = path.steps.find(row => row.id === params.get("lesson")) || path.next || path.steps[0];
  function open(lesson) {
    setParams({ track: module, lesson }, { replace: true });
    requestAnimationFrame(() => document.getElementById("lesson-title")?.focus());
  }
  return <section className="premium-path" aria-label="Premium learning paths">
    <div className="library-tools">
      <div className="library-tabs">
        {modules.map(code => <button type="button" key={code} aria-pressed={code === module}
          onClick={() => setParams({ track: code }, { replace: true })}>{moduleName(code)} roadmap</button>)}
      </div>
      <div className="library-progress" role="status">
        <strong>{path.percent}% complete</strong>
        <progress value={path.percent} max="100" aria-label="Roadmap progress" />
        <span>{path.checks} of {path.lessons} checks passed</span>
        <span>{path.solved} of {path.exercises} exercises solved</span>
      </div>
      {path.next ? <button type="button" onClick={() => open(path.next.id)}>Continue · {path.next.title} →</button>
        : <p className="path-passed">Roadmap complete. <Link to={pageRoutes.premiumInterview}>Try an interview round →</Link></p>}
    </div>
    <div className="path-layout">
      <nav aria-label="Roadmap steps">
        {path.steps.map((item, i) => <button key={item.id} type="button" onClick={() => open(item.id)}
          aria-current={item === step ? "step" : undefined}>
          <span>{item.completed ? "✓" : i + 1}</span>
          <strong>{item.title}<small>{item.completed ? "Complete" : item === path.next ? "Up next" :
            item.passed || item.exercises.some(q => q.solved) ? "In progress" : "Not started"}</small></strong>
        </button>)}
      </nav>
      <article className="path-lesson" key={module + step.id}>
        <h2 id="lesson-title" tabIndex={-1}>{step.title}</h2>
        <strong>{step.goal}</strong>
        {step.lesson && <p>{step.lesson}</p>}
        {step.question && <KnowledgeCheck step={step} onRefresh={onRefresh} onPass={id => {
          if (!params.get("lesson")) setParams({ track: module, lesson: id }, { replace: true });
          onPass(id);
        }} />}
        {!!step.exercises.length && <>
          <h3>Coding practice</h3>
          <p>Only accepted submissions count as solved.</p>
          {step.exercises.map(item => <Link key={item.source + item.id} className="path-exercise"
            to={(item.source === "practice" ? "/practice-question/" : "/problem/") + item.id}>
            <strong>{item.title}<small>{item.difficulty} · {item.language || moduleName(item.module)}</small></strong>
            <span>{item.solved ? "✓ Review" : "Solve →"}</span>
          </Link>)}
        </>}
        {step.completed && path.next && <button type="button" className="library-action"
          onClick={() => open(path.next.id)}>Continue to {path.next.title} →</button>}
      </article>
    </div>
  </section>;
}
