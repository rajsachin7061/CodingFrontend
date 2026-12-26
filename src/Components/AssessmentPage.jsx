import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { request } from "./assessmentApi";
import { assessmentSaver, clearAttemptCopy } from "./assessmentSaver";
import { StartAssessment } from "./AssessmentCard";
import McqOptions from "./McqOptions";
import { notifyProgress } from "../progressSync";
import "./WorkspaceEditor.css";
import "./Assessment.css";

const CodeCompiler = lazy(() => import("./CodeCompiler"));
const formatTime = seconds => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
const pathFor = attempt => "/practice/" + encodeURIComponent(attempt.slug);

function Result({ attempt }) {
  const [unit, setUnit] = useState(null);
  const { student, title, path, result, passing, number, completedAt, certificateId } = attempt;
  useEffect(() => {
    if (result.passed) return;
    let live = true;
    request("/api/practice/languages/" + encodeURIComponent(attempt.slug) + "/modules")
      .then(data => {
        if (!live) return;
        const current = data.items.find(item => item.id === attempt.moduleId);
        if (current?.assessment?.attemptId === attempt.id) setUnit(current);
      }).catch(() => {});
    return () => { live = false; };
  }, [attempt, result.passed]);
  return <main className="exam-shell exam-center">
    <section className="exam-surface exam-result">
      <b>CodeSnipers · {path}</b>
      <h1>{title}</h1>
      <p>{student} · Attempt {number} · {new Date(completedAt).toLocaleString()}</p>
      <h2 className={result.passed ? "exam-success" : "exam-error"}>{result.passed ? "Passed" : "Failed"} · {result.percentage}%</h2>
      <dl>
        {[["Total marks",result.earned + " / " + result.total],["Passing score",passing + "%"],
          ["MCQ",result.mcq + " / " + result.mcqTotal],["Coding",result.coding + " / " + result.codingTotal]]
          .map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="exam-actions">
        {unit && <StartAssessment unit={unit} />}
        {unit?.assessment.status === "exhausted" && <strong>Attempts exhausted</strong>}
        {certificateId && <Link className="exam-primary" to={"/certificate/" + certificateId}>View Certificate</Link>}
        <Link to={pathFor(attempt)}>Back to learning path</Link>
      </div>
    </section>
  </main>;
}

function CodingItem({ item, path, index, response, edit, submitted, onSubmitted, busy, onRunning }) {
  // Initialize the editor once per question. Parent autosaves must not reset CodeMirror.
  const [initial] = useState(response);
  const preferred = (initial.language || item.programmingLanguage || "").toLowerCase();
  const language = ["cpp","c++","c","java","python"].includes(preferred) ? preferred : "python";
  const writer = {
    edit(name, draft) {
      edit(current => ({ language: name, ...(draft && {
        drafts: { ...current.drafts, [name]: draft },
      }) }));
    },
  };
  return <div className="exam-code">
    <section>
      <h2>{item.title}</h2>
      {[[null,item.description],["Input",item.inputFormat],["Output",item.outputFormat],["Constraints",item.constraints]]
        .map(([label,text]) => text && <div key={label || "description"}>
          {label && <h3>{label}</h3>}<p>{text}</p></div>)}
      {item.sampleTestCases.map((test,i) => <div key={i}>
        <h3>Sample {i+1}</h3><pre>Input{"\n"}{test.input}{"\n"}Output{"\n"}{test.output}</pre>
        {test.explanation && <p>{test.explanation}</p>}
      </div>)}
      <strong className={submitted ? "exam-success" : ""}>
        {submitted ? "Accepted solution recorded. Further edits do not remove earned marks." :
          "Run Code, then Submit Solution after all tests pass. Drafts earn no marks."}
      </strong>
    </section>
    <div className="exam-editor">
      <Suspense fallback={<p>Loading editor...</p>}>
        <CodeCompiler problemId={path + "/" + index} questionSource="assessment"
          assessment={{ path, index, busy, onRunning }} writer={writer} drafts={initial.drafts}
          preferredLanguage={language} starterCode={item.starterCode} sampleInput={item.sampleTestCases[0]?.input || ""}
          samples={item.sampleTestCases} hiddenTestCaseCount={item.hiddenTestCaseCount}
          onSolutionSubmitted={onSubmitted} />
      </Suspense>
    </div>
  </div>;
}

function TimedAssessment({ attempt, path, complete, account }) {
  const { items } = attempt;
  const [index, setIndex] = useState(0);
  const [submitted, setSubmitted] = useState(items.map(item => item.submitted));
  const [saving, setSaving] = useState("Saved");
  const [saver] = useState(() => assessmentSaver(path, attempt, setSaving, account));
  const [responses, setResponses] = useState(saver.initial);
  const current = useRef(responses);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [coding, setCoding] = useState(false);
  const [running, setRunning] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const dialog = useRef(null);
  const remaining = () => Math.max(0, Math.ceil((Date.parse(attempt.expiresAt) - attempt.serverTime) / 1000));
  const [seconds, setSeconds] = useState(remaining);
  const deadline = useRef(performance.now() + Date.parse(attempt.expiresAt) - attempt.serverTime);
  const blocked = coding || submitting || !seconds;
  const item = items[index];
  const response = responses[index];
  const answered = i => items[i].kind === "mcq" ? responses[i].choice != null : submitted[i];
  const count = items.filter((_,i) => answered(i)).length;
  const marked = responses.filter(r => r.review).length;
  const codingCount = items.filter(q => q.kind !== "mcq").length;
  const submittedCount = submitted.filter(Boolean).length;
  function edit(patch, position = index) {
    const values = current.current.slice();
    const before = values[position];
    values[position] = { ...before, ...(typeof patch === "function" ? patch(before) : patch) };
    current.current = values;
    setResponses(values);
    saver.change(values);
  }
  function go(position) {
    if (blocked) return;
    if (!current.current[position].visited) edit({ visited: true }, position);
    setIndex(position);
    saver.flush().catch(() => {});
  }
  useEffect(() => {
    saver.start();
    if (!current.current[0].visited) edit({ visited: true }, 0);
    const flush = () => saver.flush().catch(() => {});
    let live = true;
    async function syncClock() {
      if (document.hidden) return;
      try {
        const data = await request(path + "/clock");
        if (!live) return;
        if (!data.active) complete(data);
        else deadline.current = performance.now() + Date.parse(data.expiresAt) - data.serverTime;
      } catch { /* Local countdown keeps running until the next successful sync. */ }
    }
    const visibility = () => {
      if (document.hidden) { saver.record("hidden"); flush(); }
      else syncClock();
    };
    const syncTimer = setInterval(syncClock, 30000);
    const full = () => {
      if (!document.fullscreenElement) saver.record("exits");
      setFullscreen(!!document.fullscreenElement);
    };
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000))), 250);
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("fullscreenchange", full);
    return () => {
      live = false;
      clearInterval(timer);
      clearInterval(syncTimer);
      saver.stop();
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("fullscreenchange", full);
    };
  }, [saver, path, complete]);
  useEffect(() => {
    if (seconds) return;
    let live = true, timer;
    async function refresh() {
      try {
        const row = await request(path);
        if (!live) return;
        if (!row.active) return complete(row);
        deadline.current = performance.now() + Date.parse(row.expiresAt) - row.serverTime;
      } catch { /* Retry on reconnect. Expiry is enforced independently by the server. */ }
      if (live) timer = setTimeout(refresh, 2500);
    }
    refresh();
    return () => { live = false; clearTimeout(timer); };
  }, [seconds, path, complete]);
  async function finish() {
    dialog.current.close();
    setSubmitting(true);
    setError("");
    try {
      await saver.flush();
      complete(await request(path + "/finish", {}));
    } catch (e) {
      setSubmitting(false);
      setError(e.message);
    }
  }
  async function toggleScreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { setError("Full screen is unavailable in this browser."); }
  }
  if (!seconds) return <main className="exam-shell exam-center"><p role="status">
    Time is up. Reconnecting for your result...</p></main>;
  return <main className="exam-shell">
    <header className="exam-surface exam-bar">
      <div><b>CodeSnipers · {attempt.path}</b><h1>{attempt.title}</h1></div>
      <div>{count} answered · {items.length-count} unanswered
        <small role="status" className={saving === "Saved" ? "" : "exam-status"}>{saving}</small>
      </div>
      <strong className={seconds < 60 ? "exam-error exam-time" : "exam-time"}>{formatTime(seconds)}</strong>
      {document.fullscreenEnabled && <button onClick={toggleScreen}>{fullscreen ? "Exit full screen" : "Full screen"}</button>}
      <button className="exam-primary" disabled={blocked || running} onClick={() => dialog.current.showModal()}>
        {submitting ? "Submitting..." : "Submit Assessment"}</button>
    </header>
    {error && <p role="alert" className="exam-error">{error}</p>}
    <div className="exam-grid">
      <aside className="exam-surface">
        <strong>Questions</strong>
        {attempt.recordActivity && <p>Tab hides and full-screen exits are recorded for review.</p>}
        {["mcq","coding"].map(kind => {
          const belongs = q => kind === "mcq" ? q.kind === "mcq" : q.kind !== "mcq";
          const first = items.findIndex(belongs);
          if (first < 0) return null;
          return <div key={kind}>
            <button className="exam-section" disabled={blocked} onClick={() => go(first)}>
              {kind === "mcq" ? "A · MCQ Questions" : (codingCount === items.length ? "A" : "B") + " · Coding Problems"}
            </button>
            <nav className="exam-palette">
              {items.map((q,i) => {
                if (!belongs(q)) return null;
                const r = responses[i];
                const state = r.review ? "review" : answered(i) ? "answered" : r.visited ? "unanswered" : "unvisited";
                return <button key={i} data-state={state} aria-current={i === index ? "step" : undefined}
                  aria-label={"Question " + (i+1) + " " + state} disabled={blocked} onClick={() => go(i)}>{i+1}</button>;
              })}
            </nav>
          </div>;
        })}
        <div className="exam-legend">
          {["answered","unanswered","review","unvisited"].map(s => <span key={s}><i data-state={s}/>{s}</span>)}
        </div>
      </aside>
      <section className="exam-surface exam-question">
        <div className="exam-row"><b>Question {index+1} of {items.length}</b><strong>{item.marks} marks</strong></div>
        {item.kind === "mcq" ?
          <McqOptions item={item} selected={item.options[response.choice]} disabled={blocked}
            onSelect={(_,choice) => edit({choice})} /> :
          <CodingItem key={index} {...{ item, index, path, response, edit }} submitted={submitted[index]}
            onSubmitted={() => setSubmitted(old => old.map((v,i) => i === index || v))}
            busy={setCoding} onRunning={setRunning} />}
        <div className="exam-row">
          <button disabled={blocked || !index} onClick={() => go(index-1)}>Previous</button>
          {item.kind === "mcq" && <button disabled={blocked} onClick={() => edit({ choice: null })}>Clear Response</button>}
          <button aria-pressed={!!response.review} disabled={blocked} onClick={() => edit({review:!response.review})}>
            {response.review ? "Remove review mark" : "Mark for Review"}</button>
          <button className="exam-primary" disabled={blocked} onClick={() => go(Math.min(index+1, items.length-1))}>
            {index === items.length-1 ? "Save" : "Save & Next"}</button>
        </div>
      </section>
    </div>
    <dialog className="exam-surface" ref={dialog} aria-label="Confirm submission">
      <h2>Submit assessment?</h2>
      <p>{items.length} questions · {count} answered · {items.length-count} unanswered</p>
      <p>{marked} marked for review · {submittedCount} of {codingCount} coding solutions submitted</p>
      <p>{formatTime(seconds)} remaining. You cannot change answers after submission.</p>
      <div className="exam-row"><button onClick={() => dialog.current.close()}>Keep working</button>
        <button className="exam-primary" disabled={blocked || running} onClick={finish}>Confirm submission</button></div>
    </dialog>
  </main>;
}

function Attempt({ path, account }) {
  const [attempt, setAttempt] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    request(path).then(row => { if (live) setAttempt(row); }).catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [path]);
  useEffect(() => {
    if (attempt && !attempt.active) {
      clearAttemptCopy(account, path);
      notifyProgress();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }
  }, [attempt, account, path]);
  if (!attempt) return <main className="exam-shell exam-center">
    <p>{error || "Opening assessment..."}</p>{error && <button onClick={() => location.reload()}>Retry</button>}
  </main>;
  return attempt.active ? <TimedAssessment account={account} attempt={attempt} path={path} complete={setAttempt} /> :
    <Result attempt={attempt} />;
}

export default function AssessmentPage({ account }) {
  const { attemptId } = useParams();
  return <Attempt account={account} key={attemptId} path={"/api/assessments/" + attemptId} />;
}
