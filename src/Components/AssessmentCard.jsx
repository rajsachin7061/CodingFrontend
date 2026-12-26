import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { request } from "./assessmentApi";
import "./Assessment.css";

const labels = { locked: "Locked", unlocked: "Unlocked", "in-progress": "In progress",
  passed: "Passed", failed: "Failed", exhausted: "Attempts exhausted" };

export function StartAssessment({ unit, className = "learning-primary-button" }) {
  const navigate = useNavigate();
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  const { status, attemptId, minutes } = unit.assessment;
  const url = "/assessment/" + attemptId;
  async function start() {
    if (!window.confirm("Start " + unit.title + "? You have " + minutes +
        " minutes. The timer continues if you leave or close this page.")) return;
    setWaiting(true);
    try {
      const row = await request("/api/assessments/" + unit.id + "/start", { previousId: attemptId });
      navigate("/assessment/" + row.id);
    } catch (e) { setError(e.message); setWaiting(false); }
  }
  if (status === "in-progress") return <Link className={className} to={url}>Resume Assessment</Link>;
  if (!["unlocked","failed"].includes(status)) return null;
  return <div>
    <button type="button" className={className} disabled={waiting} onClick={start}>
      {waiting ? "Starting..." : status === "failed" ? "Retry Assessment" : "Start Assessment"}
    </button>
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function AssessmentCard({ unit }) {
  const a = unit.assessment;
  return <article className="learning-module-card exam-card" data-status={a.status}>
    <div className="learning-module-card__icon">{unit.index}</div>
    <div className="learning-module-card__content">
      <div className="learning-module-card__header">
        <div><span className="roadmap-level">Final assessment</span><h3>{unit.title}</h3></div>
        <strong>{labels[a.status]}</strong>
      </div>
      <p>{unit.description}</p>
      <p>{a.minutes} min · {a.count} questions · {a.marks} marks · Pass at {a.passing}%</p>
      <p>{a.remaining === null ? "Unlimited attempts" : a.remaining + " attempts remaining"}
        {a.certify && " · Certificate on passing"}</p>
      {a.recordActivity && <p>This assessment records tab hides and full-screen exits for review.</p>}
      {a.status === "locked" && <strong>{a.reason}</strong>}
    </div>
    <div className="exam-actions">
      <StartAssessment unit={unit}/>
      {a.attemptId && ["passed","failed","exhausted"].includes(a.status) &&
        <Link to={"/assessment/" + a.attemptId}>View Result</Link>}
      {a.certificateId && <Link to={"/certificate/" + a.certificateId}>View Certificate</Link>}
    </div>
  </article>;
}
