import { problemHints } from "../hints";
import WorkspaceSplit, { useDisplaySetting } from "./WorkspaceSplit";
import "./WorkspaceEditor.css";
import { notifyProgress } from "../progressSync";
import SubmissionHistory from "./SubmissionHistory";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { pageRoutes } from "../pageRoutes";
import { apiFetch } from "../api";
import UpgradeModal from "../features/premium/UpgradeModal";
import "./Questiondetail.css";

const CodeCompiler = lazy(() => import("./CodeCompiler.jsx"));

const tabs = ["Statement", "Submissions", "Solution", "Hints", "AI Mentor"];
const mentorModes = {
  chat: { title: "Standard chat", prompt: "" },
  review: { title: "Focused code review", prompt: "Review my code and prioritize the most important fixes.",
    hint: "Share your code below for a review with specific findings, corrections and checks." },
  optimize: { title: "Optimization coach", prompt: "Compare my approach with a more efficient alternative. What trade-offs should I consider?",
    hint: "Describe your approach or attach your code to compare time, memory and trade-offs." },
  interview: { title: "Mock interview", prompt: "Interview me on this exercise, one question at a time.",
    hint: "Answer each question in chat for feedback and a follow-up. Clear chat to restart." },
};
const starterLanguages = [
  ["java", "Java"],
  ["cpp", "C++"],
  ["python", "Python"],
  ["javascript", "JavaScript"],
];

const getSolutionEntries = (solution) => {
  if (!solution) return [];

  if (typeof solution === "string") {
    return solution.trim() ? [["official", "Official", solution.trim()]] : [];
  }

  if (typeof solution === "object") {
    return Object.entries(solution)
      .map(([key, value]) => [
        key,
        key.charAt(0).toUpperCase() + key.slice(1),
        String(value || "").trim(),
      ])
      .filter(([, , value]) => value);
  }

  return [];
};

const getFirstSampleInput = (problem) => {
  const sampleInput = problem?.sampleTestCases?.[0]?.input;

  return sampleInput == null ? "" : String(sampleInput);
};

const renderInlineMarkdown = (text, keyPrefix) =>
  text
    .split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g)
    .filter(Boolean)
    .map((part, index) => {
      const key = `${keyPrefix}-${index}`;

      if (part.startsWith("`") && part.endsWith("`")) {
        return <code key={key}>{part.slice(1, -1)}</code>;
      }

      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={key}>{part.slice(2, -2)}</strong>;
      }

      if (part.startsWith("*") && part.endsWith("*")) {
        return <em key={key}>{part.slice(1, -1)}</em>;
      }

      return part;
    });

const splitMarkdownTableRow = (line) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

const isMarkdownTableSeparator = (line) =>
  splitMarkdownTableRow(line).every((cell) => /^:?-{3,}:?$/.test(cell));

const isMarkdownListItem = (line) => /^\s*(?:[-*+]|\d+\.)\s+/.test(line);

const renderAssistantMarkdown = (content) => {
  const lines = String(content || "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();

    if (!line) {
      index += 1;
      continue;
    }

    if (line.startsWith("```")) {
      const language = line.slice(3).trim();
      const codeLines = [];
      index += 1;

      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        codeLines.push(lines[index]);
        index += 1;
      }

      index += 1;
      blocks.push(
        <pre key={`code-${blocks.length}`}>
          <code className={language ? `language-${language}` : undefined}>
            {codeLines.join("\n")}
          </code>
        </pre>,
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const Heading = `h${Math.min(3, heading[1].length)}`;
      blocks.push(
        <Heading key={`heading-${blocks.length}`}>
          {renderInlineMarkdown(heading[2], `heading-${blocks.length}`)}
        </Heading>,
      );
      index += 1;
      continue;
    }

    if (
      line.includes("|") &&
      index + 1 < lines.length &&
      isMarkdownTableSeparator(lines[index + 1].trim())
    ) {
      const headers = splitMarkdownTableRow(line);
      const rows = [];
      index += 2;

      while (index < lines.length && lines[index].trim().includes("|")) {
        rows.push(splitMarkdownTableRow(lines[index].trim()));
        index += 1;
      }

      blocks.push(
        <div className="ai-markdown-table-wrap" key={`table-${blocks.length}`}>
          <table>
            <thead>
              <tr>
                {headers.map((cell, cellIndex) => (
                  <th key={`header-${cellIndex}`}>
                    {renderInlineMarkdown(cell, `table-head-${cellIndex}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={`row-${rowIndex}`}>
                  {headers.map((_, cellIndex) => (
                    <td key={`cell-${cellIndex}`}>
                      {renderInlineMarkdown(
                        row[cellIndex] || "",
                        `table-${rowIndex}-${cellIndex}`,
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (isMarkdownListItem(line)) {
      const ordered = /^\d+\./.test(line);
      const items = [];

      while (
        index < lines.length &&
        isMarkdownListItem(lines[index].trim()) &&
        /^\d+\./.test(lines[index].trim()) === ordered
      ) {
        items.push(lines[index].trim().replace(/^(?:[-*+]|\d+\.)\s+/, ""));
        index += 1;
      }

      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={`list-${blocks.length}`}>
          {items.map((item, itemIndex) => (
            <li key={`item-${itemIndex}`}>
              {renderInlineMarkdown(item, `list-${blocks.length}-${itemIndex}`)}
            </li>
          ))}
        </List>,
      );
      continue;
    }

    const paragraph = [line];
    index += 1;
    while (index < lines.length && lines[index].trim()) {
      const next = lines[index].trim();
      if (
        next.startsWith("```") ||
        /^(#{1,6})\s+/.test(next) ||
        isMarkdownListItem(next) ||
        (next.includes("|") &&
          index + 1 < lines.length &&
          isMarkdownTableSeparator(lines[index + 1].trim()))
      ) {
        break;
      }
      paragraph.push(next);
      index += 1;
    }

    blocks.push(
      <p key={`paragraph-${blocks.length}`}>
        {renderInlineMarkdown(
          paragraph.join(" "),
          `paragraph-${blocks.length}`,
        )}
      </p>,
    );
  }

  return blocks;
};

const DetailSection = ({ title, children }) => {
  if (!children) return null;

  return (
    <section className="statement-section">
      <h2>{title}</h2>
      {typeof children === "string" ? <p>{children}</p> : children}
    </section>
  );
};

const TabStateMessage = ({ type = "empty", children }) => (
  <div className={`tab-state-card ${type}`}>{children}</div>
);

function RoundTimer({ end }) {
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((end - Date.now()) / 1000)));
  useEffect(() => {
    if (end <= Date.now()) { setSeconds(0); return; }
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSeconds(left);
      if (!left) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [end]);
  return seconds ? <span className="round-clock" role="timer" aria-label="Interview time remaining">
    {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
  </span> : <span className="round-clock" role="status">Time up</span>;
}

function Questiondetail(props) {
  const { id } = useParams();
  const problemId = props.problemId || id;
  const round = useLocation().state?.interview;
  const timed = round && props.user?.id && round.account === props.user.id && round.id === problemId &&
    [15, 30, 45, 60].includes(round.minutes) && Number.isSafeInteger(round.start) && round.start <= Date.now();
  const end = timed ? round.start + round.minutes * 60000 : null;
  // Discard chat, pending responses and sharing choices on account or exercise changes.
  return <ProblemWorkspace key={JSON.stringify([props.user?.id, props.questionSource, problemId, end])}
    {...props} problemId={problemId} roundEnd={end} />;
}

const ProblemWorkspace = ({
  roundEnd,
  theme,
  user,
  problemId,
  questionSource = "problem",
}) => {
  const [problem, setProblem] = useState(null);
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [lockedModule, setLockedModule] = useState("");
  const [reloadAttempt, setReloadAttempt] = useState(0);
  const [activeTab, setActiveTab] = useState("Statement");
  const [focusMode, setFocusMode] = useState(false);
  const [split, setSplit] = useDisplaySetting("statement", 43, 30, 60);
  const restoreRef = useRef(null);
  const [submissionsRefreshKey, setSubmissionsRefreshKey] = useState(0);
  const [unlockedHints, setUnlockedHints] = useState(0);
  const [guidance, setGuidance] = useState("");
  const [solutionUnlockState, setSolutionUnlockState] = useState({
    key: "",
    status: "idle",
    message: "",
  });
  const [selectedSolutionKey, setSelectedSolutionKey] = useState("");
  const [aiMessages, setAiMessages] = useState([]);
  const [aiInput, setAiInput] = useState("");
  const [aiState, setAiState] = useState({ status: "idle", message: "" });
  const [mentorPlan, setMentorPlan] = useState(null);
  const [mode, setMode] = useState("chat");
  const [planCheck, setPlanCheck] = useState(0);
  const prepareInterview = useRef(Boolean(roundEnd));
  useEffect(() => {
    if (activeTab !== "AI Mentor" || aiState.status === "loading") return;
    const controller = new AbortController();
    let timer;
    async function checkPlan() {
      try {
        const response = await apiFetch("/api/ai/mentor-access", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const plan = await response.json();
        if (controller.signal.aborted) return;
        setMentorPlan(Number.isInteger(plan.limit) ? plan : null);
        if (!plan.premium) setMode("chat");
        if (prepareInterview.current && plan.premium) {
          prepareInterview.current = false;
          setMode("interview");
          setAiInput(current => current || mentorModes.interview.prompt);
        }
        const delay = Number.isFinite(plan.recheckAfterMs) ? Math.min(60000, plan.recheckAfterMs + 250) : 60000;
        timer = setTimeout(() => setPlanCheck(n => n + 1), delay);
      } catch {
        if (!controller.signal.aborted) {
          setMentorPlan(null);
          setMode("chat");
        }
      }
    }
    checkPlan();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [activeTab, aiState.status, planCheck, user?.id]);
  const mentorRef = useRef(null);
  const [mentorLanguage, setMentorLanguage] = useState("");
  const [attachCode, setAttachCode] = useState(false);
  useEffect(() => { setAttachCode(false); }, [mentorLanguage]);
  const aiMessagesEndRef = useRef(null);

  const focusTabByIndex = (index) => {
    const tab = tabs[index];
    if (!tab) return;

    setActiveTab(tab);
    window.requestAnimationFrame(() => {
      document
        .getElementById(`problem-tab-${tab.toLowerCase().replace(/\s+/g, "-")}`)
        ?.focus();
    });
  };

  const handleTabKeyDown = (event, index) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      focusTabByIndex((index + 1) % tabs.length);
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusTabByIndex((index - 1 + tabs.length) % tabs.length);
    }

    if (event.key === "Home") {
      event.preventDefault();
      focusTabByIndex(0);
    }

    if (event.key === "End") {
      event.preventDefault();
      focusTabByIndex(tabs.length - 1);
    }
  };

  const goBack = () => {
    window.history.back();
  };

  useEffect(() => {
    let isCancelled = false;

    const loadProblem = async () => {
      if (!problemId) {
        setProblem(null);
        setStatus("error");
        setMessage("Select a problem from the problem list.");
        return;
      }

      setStatus("loading");
      setMessage("");

      try {
        const endpoint =
          questionSource === "practice"
            ? "/api/practice-question-data"
            : "/api/problems";
        const response = await apiFetch(`${endpoint}/${problemId}`);
        const payload = await response.json().catch(() => ({}));

        if (!response.ok) {
          if (payload.code === "PREMIUM_REQUIRED") {
            setLockedModule(payload.module || "Premium");
          }
          throw new Error(payload.message || "Could not load this problem.");
        }
        if (!payload || typeof payload !== "object" || !payload.id) {
          throw new Error("The server returned an unexpected problem response.");
        }

        if (!isCancelled) {
          setProblem(payload);
          setLockedModule("");
          setStatus("ready");
        }
      } catch (error) {
        if (!isCancelled) {
          setProblem(null);
          setStatus("error");
          setMessage(error?.message || "Could not load this problem.");
        }
      }
    };

    loadProblem();

    return () => {
      isCancelled = true;
    };
  }, [problemId, questionSource, reloadAttempt]);

  useEffect(() => {
    if (!focusMode) return;
    const exit = event => {
      if (event.key === "Escape" && !event.defaultPrevented) setFocusMode(false);
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [focusMode]);

  useEffect(() => {
    const solutionEntries = getSolutionEntries(problem?.solution);
    const preferredKey =
      solutionEntries.find(
        ([key]) =>
          key.toLowerCase() ===
          String(problem?.programmingLanguage || "").toLowerCase(),
      )?.[0] ||
      solutionEntries[0]?.[0] ||
      "";

    setSelectedSolutionKey(preferredKey);
    setUnlockedHints(0);
    setGuidance("");
  }, [problem]);

  useEffect(() => {
    if (activeTab === "AI Mentor") {
      const list = aiMessagesEndRef.current;
      if (list) list.scrollTop = list.scrollHeight;
    }
  }, [activeTab, aiMessages, aiState.status]);

  const starterEntries = starterLanguages.filter(
    ([key]) => problem?.starterCode?.[key],
  );
  const solutionUnlockKey = `${user?.id || user?.email}:${questionSource}:${problemId}`;
  const isUnlockingSolution =
    solutionUnlockState.key === solutionUnlockKey &&
    solutionUnlockState.status === "loading";
  const unlockedSolution =
    solutionUnlockState.key === solutionUnlockKey &&
    solutionUnlockState.status === "ready"
      ? solutionUnlockState
      : null;
  const solutionEntries = getSolutionEntries(unlockedSolution?.solution);
  const selectedSolution =
    solutionEntries.find(([key]) => key === selectedSolutionKey) ||
    solutionEntries[0];
  const earnedCredits = Math.floor(
    Math.max(0, Number(user?.stats?.totalSolved) || 0) / 3,
  );
  const usedCredits = Math.max(
    0,
    Number(user?.stats?.solutionCreditsUsed) || 0,
  );
  const profileAvailableCredits = Number(
    user?.stats?.availableSolutionCredits,
  );
  const availableCredits =
    typeof unlockedSolution?.availableCredits === "number"
      ? unlockedSolution.availableCredits
      : Number.isFinite(profileAvailableCredits)
        ? Math.max(0, profileAvailableCredits)
        : Math.max(0, earnedCredits - usedCredits);
  const hiddenTestCaseCount =
    typeof problem?.hiddenTestCaseCount === "number"
      ? problem.hiddenTestCaseCount
      : Array.isArray(problem?.hiddenTestCases)
        ? problem.hiddenTestCases.length
        : 0;

  const sendAiMessage = async (event) => {
    event.preventDefault();

    const prompt = aiInput.trim();
    if (!prompt || aiState.status === "loading") return;

    const editor = mentorRef.current;
    if (mode === "review" && !attachCode) {
      setAiState({ status: "error", message: "Check the sharing box to include your editor code for this review." });
      return;
    }
    if (attachCode && (!editor?.code.trim() || editor.code.length > 8000)) {
      setAiState({ status: "error", message: "Attach non-empty code up to 8,000 characters, or uncheck sharing and paste a short excerpt." });
      return;
    }
    const workspace = attachCode ? editor : { language: editor?.language };
    const nextMessages = [...aiMessages, {
      role: "user", content: prompt, attachment: attachCode ? mentorLanguage : "", mode,
    }];
    setAttachCode(false);
    setAiMessages(nextMessages);
    setAiInput("");
    setAiState({ status: "loading", message: "" });

    try {
      const response = await apiFetch("/api/ai/problem-help", {
        method: "POST",
        timeoutMs: 65000,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problemId,
          questionSource,
          mode,
          workspace,
          messages: nextMessages.slice(-11).map(({ role, content }) => ({ role, content })),
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (payload.code === "MENTOR_PREMIUM_REQUIRED") setMode("chat");
        throw new Error(payload.message || "AI Mentor is currently unavailable.");
      }

      const aiContent = String(
        payload.message || payload.response || payload.answer || "",
      ).trim();

      if (!aiContent) throw new Error("AI Mentor is currently unavailable.");

      setAiMessages((current) => [
        ...current,
        { role: "assistant", content: aiContent },
      ]);
      setAiState({ status: "idle", message: "" });
    } catch (error) {
      setAiMessages(aiMessages);
      setAiInput(prompt);
      setAiState({
        status: "error",
        message: error?.message || "Mentor unavailable. Try again shortly.",
      });
    }
  };

  const unlockSolution = async () => {
    if (!user?.email || isUnlockingSolution) return;

    setSolutionUnlockState({
      key: solutionUnlockKey,
      status: "loading",
      message: "",
    });

    try {
      const endpoint =
        questionSource === "practice"
          ? `/api/practice-question-data/${encodeURIComponent(
              problemId,
            )}/unlock-solution`
          : `/api/problems/${encodeURIComponent(problemId)}/unlock-solution`;
      const response = await apiFetch(endpoint, {
        method: "POST",
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setSolutionUnlockState({
          key: solutionUnlockKey,
          status: "error",
          message: payload.message || "Could not unlock the solution.",
          availableCredits:
            typeof payload.availableCredits === "number"
              ? payload.availableCredits
              : undefined,
        });
        return;
      }

      const entries = getSolutionEntries(payload.solution);
      const preferredKey =
        entries.find(
          ([key]) =>
            key.toLowerCase() ===
            String(problem?.programmingLanguage || "").toLowerCase(),
        )?.[0] ||
        entries[0]?.[0] ||
        "";
      setSelectedSolutionKey(preferredKey);
      setSolutionUnlockState({
        key: solutionUnlockKey,
        status: "ready",
        message: "",
        ...payload,
      });
    } catch (error) {
      setSolutionUnlockState({
        key: solutionUnlockKey,
        status: "error",
        message: error?.message || "Could not unlock the solution.",
      });
    }
  };

  const renderStatementPanel = () => (
    <>
      <div className="problem-title-row">
        <div>
          <p className="problem-kicker">{problem.programmingLanguage}</p>
          <h1>{problem.title}</h1>
        </div>
        <span className="difficulty-badge">{problem.difficulty}</span>
      </div>

      {problem.tags?.length > 0 && (
        <div className="detail-tags">
          {problem.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      )}

      {message && <p className="problem-inline-message">{message}</p>}

      <DetailSection title="Description">{problem.description}</DetailSection>
      <DetailSection title="Notes">{problem.notes}</DetailSection>
      <DetailSection title="Input Format">{problem.inputFormat}</DetailSection>
      <DetailSection title="Output Format">
        {problem.outputFormat}
      </DetailSection>
      <DetailSection title="Constraints">{problem.constraints}</DetailSection>

      {problem.sampleTestCases?.length > 0 && (
        <section className="statement-section">
          <h2>Sample Test Cases</h2>
          <div className="sample-case-list">
            {problem.sampleTestCases.map((sample, index) => (
              <article
                className="sample-case-card"
                key={`${sample.input}-${index}`}
              >
                <strong>Sample {index + 1}</strong>
                <div className="sample-grid">
                  <div className="sample-card">
                    <span>Input</span>
                    <pre>{sample.input}</pre>
                  </div>
                  <div className="sample-card">
                    <span>Output</span>
                    <pre>{sample.output}</pre>
                  </div>
                </div>
                {sample.explanation && <p>{sample.explanation}</p>}
              </article>
            ))}
          </div>
        </section>
      )}

      <DetailSection title="Explanation">{problem.explanation}</DetailSection>

      <section className="statement-section limit-grid">
        <div>
          <h2>Time Limit</h2>
          <p>{problem.timeLimit || "Not specified"}</p>
        </div>
        <div>
          <h2>Memory Limit</h2>
          <p>{problem.memoryLimit || "Not specified"}</p>
        </div>
        <div>
          <h2>Hidden Test Cases</h2>
          <p>{hiddenTestCaseCount} configured</p>
        </div>
      </section>

      {hiddenTestCaseCount > 0 && (
        <section className="statement-section">
          <h2>Hidden Verification</h2>
          <p>
            Hidden verification tests are used to evaluate your solution. Their
            inputs and expected outputs are not shown.
          </p>
        </section>
      )}

      {starterEntries.length > 0 && (
        <section className="statement-section">
          <h2>Starter Code</h2>
          <div className="starter-code-list">
            {starterEntries.map(([key, label]) => (
              <details key={key}>
                <summary>{label}</summary>
                <pre>{problem.starterCode[key]}</pre>
              </details>
            ))}
          </div>
        </section>
      )}
    </>
  );

  const renderSubmissionsPanel = () => {
    if (!user?.id) return <TabStateMessage>Sign in to view your submissions.</TabStateMessage>;
    const bank = questionSource === "practice" ? "practice-question-data" : "problems";
    return <SubmissionHistory key={user.id + ":" + submissionsRefreshKey}
      account={user.id} endpoint={"/api/" + bank + "/" + encodeURIComponent(problemId) + "/submissions"}
      restoreRef={restoreRef} />;
  };

  const renderSolutionPanel = () => {
    if (status === "loading") {
      return <TabStateMessage>Loading solution...</TabStateMessage>;
    }

    if (problem?.hasSolution === false) {
      return (
        <TabStateMessage>
          No solution is available for this problem.
        </TabStateMessage>
      );
    }

    return (
      <section className="tab-content-section">
        <div className="tab-section-heading">
          <h2>SOLUTION</h2>
          <p>Official explanation and reference solution.</p>
        </div>

        {!unlockedSolution ? (
          <div className="solution-credit-gate">
            <p>
              Unlock this solution for 1 credit. Your solution credits are
              earned by solving 3 problems, and each solution only costs a
              credit the first time you unlock it.
            </p>
            <p className="solution-credit-balance">
              Available solution credits:{" "}
              {solutionUnlockState.key === solutionUnlockKey &&
              typeof solutionUnlockState.availableCredits === "number"
                ? solutionUnlockState.availableCredits
                : availableCredits}
            </p>
            {solutionUnlockState.key === solutionUnlockKey &&
              solutionUnlockState.status === "error" && (
                <p className="solution-credit-error" role="alert">
                  {solutionUnlockState.message}
                </p>
              )}
            {!user?.email && (
              <p className="solution-credit-error" role="alert">
                Sign in to use solution credits.
              </p>
            )}
            <button
              className="next-button"
              disabled={!user?.email || isUnlockingSolution}
              onClick={unlockSolution}
              type="button"
            >
              {isUnlockingSolution ? "Unlocking..." : "Unlock Solution (1 Credit)"}
            </button>
          </div>
        ) : (
          <>
            {unlockedSolution.explanation && (
              <div className="solution-explanation">
                <h3>Explanation</h3>
                <p>{unlockedSolution.explanation}</p>
              </div>
            )}

            {solutionEntries.length > 0 && (
              <div className="solution-code-panel">
                {solutionEntries.length > 1 && (
                  <label>
                    Language
                    <select
                      onChange={(event) =>
                        setSelectedSolutionKey(event.target.value)
                      }
                      value={selectedSolutionKey}
                    >
                      {solutionEntries.map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <pre>
                  <code>{selectedSolution?.[2]}</code>
                </pre>
              </div>
            )}
          </>
        )}
      </section>
    );
  };

  const renderHintsPanel = () => {
    const hints = problemHints(problem);
    return (
      <section className="tab-content-section">
        <div className="tab-section-heading">
          <h2>Hints</h2>
          <p>Reveal one step at a time. Hints do not use solution credits.</p>
        </div>
        {guidance && <article className="hint-card hint-feedback" aria-live="polite">
          <span>Try this after your last run</span>
          <p>{guidance}</p>
        </article>}
        <div className="hint-list" aria-live="polite">
          {hints.slice(0, unlockedHints).map(({ label, text }, index) => (
            <article className="hint-card" key={label}>
              <span>{index + 1} / {hints.length} &middot; {label}</span>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <div className="hint-controls">
          {unlockedHints < hints.length && <button className="next-button" type="button"
            onClick={() => setUnlockedHints(n => Math.min(n + 1, hints.length))}>
            Show hint {unlockedHints + 1}
          </button>}
          {unlockedHints > 0 && <button className="ghost-button" type="button"
            onClick={() => setUnlockedHints(0)}>Hide hints</button>}
        </div>
      </section>
    );
  };

  const renderAiPanel = () => (
    <section className="tab-content-section ai-help-panel">
      <div className="tab-section-heading">
        <h2>AI Coding Mentor</h2>
        <p>Get guidance for this exercise. Check suggestions by running your code.</p>
        {aiMessages.length > 0 && <button type="button" className="mentor-clear"
          disabled={aiState.status === "loading"}
          onClick={() => {
            setAiMessages([]);
            setAiInput("");
            setMode("chat");
            setAttachCode(false);
            setAiState({ status: "idle", message: "" });
          }}>Clear chat</button>}
      </div>

      {mentorPlan && <div className="mentor-plan">
        <div>
          <strong>{mentorPlan.premium ? "Premium mentor" : "Standard mentor"}</strong>
          <small>{mentorPlan.remaining} of {mentorPlan.limit} replies left · Rolling 24 hours</small>
        </div>
        {mentorPlan.premium ? <>
          <label>Coaching mode
            <select value={mode} disabled={aiState.status === "loading"} onChange={event => {
              const next = event.target.value;
              if (!aiInput.trim() || aiInput === mentorModes[mode].prompt) setAiInput(mentorModes[next].prompt);
              setMode(next);
              setAttachCode(false);
              setAiState({ status: "idle", message: "" });
            }}>
              {Object.entries(mentorModes).map(([key, item]) => <option key={key} value={key}>{item.title}</option>)}
            </select>
          </label>
          {mentorModes[mode].hint && <small>{mentorModes[mode].hint}</small>}
        </> : <small>Premium includes focused reviews, optimization coaching and mock interviews with {mentorPlan.premiumLimit} replies per 24 hours.{" "}
          <Link to={pageRoutes.premium}>View plans</Link></small>}
      </div>}
      {aiState.status === "error" && (
        <TabStateMessage type="error">
          {aiState.message || "AI Mentor is currently unavailable."}{" "}
          <button type="button" className="mentor-clear" onClick={() => setActiveTab("Hints")}>Use hints</button>
        </TabStateMessage>
      )}

      <div className="ai-message-list" aria-live="polite" ref={aiMessagesEndRef} hidden={!aiMessages.length && mode !== "chat"}>
        {!aiMessages.length && mode === "chat" && (
          <div className="ai-empty-state">
            <strong>What would you like to work on?</strong>
            <div className="ai-prompt-grid">
              {[
                ["Find an approach", "Help me choose an approach. Ask me one guiding question before giving a hint."],
                ["Trace a sample", "Walk me through the first sample and explain why it gives that output."],
                ["Debug my code", "Trace my code and help me isolate the first mistake. What should I test next?"],
                ["Review my code", "Review my code for correctness and readability. Suggest one change and explain why."],
                ["Analyze complexity", "Explain the time and space complexity of my approach and where the bottleneck is."],
                ["Check edge cases", "Which boundary cases should I try, and what would each one check?"],
              ].map(([title, prompt]) => (
                <button key={title} onClick={() => setAiInput(prompt)} type="button">
                  {title}
                </button>
              ))}
            </div>
          </div>
        )}

        {aiMessages.map((chatMessage, index) => (
          <article
            className={`ai-message ${chatMessage.role}`}
            key={`${chatMessage.role}-${index}`}
          >
            <span>{chatMessage.role === "user" ? "You" : "Mentor"}{chatMessage.attachment && " + " + chatMessage.attachment + " code"}
              {chatMessage.mode && chatMessage.mode !== "chat" && " · " + mentorModes[chatMessage.mode].title}</span>
            {chatMessage.role === "assistant" ? (
              <div className="ai-markdown">
                {renderAssistantMarkdown(chatMessage.content)}
              </div>
            ) : (
              <p>{chatMessage.content}</p>
            )}
          </article>
        ))}

        {aiState.status === "loading" && (
          <article className="ai-message assistant">
            <span>Mentor</span>
            <p>Reviewing your question...</p>
          </article>
        )}

      </div>

      <div className="mentor-sharing">
        <label>
          <input type="checkbox" checked={attachCode} disabled={!mentorLanguage || aiState.status === "loading"}
            onChange={event => setAttachCode(event.target.checked)} />
          Include my {mentorLanguage} code and latest run summary for this message
        </label>
        <small>Gemini receives the exercise, language and recent chat. Sharing adds up to 8,000 code characters and may include public sample output. Remove secrets first.</small>
      </div>
      <form className="ai-input-form" onSubmit={sendAiMessage}>
        <textarea
          aria-label="Ask AI Mentor" maxLength={2000} disabled={aiState.status === "loading"}
          onChange={(event) => setAiInput(event.target.value)}
          placeholder="Ask about this problem..."
          rows={3}
          value={aiInput}
        />
        <button
          className="next-button"
          disabled={!aiInput.trim() || aiState.status === "loading"}
          type="submit"
        >
          Send
        </button>
      </form>
    </section>
  );

  const renderActiveTabPanel = () => {
    if (status === "loading" && activeTab === "Statement") {
      return <p className="problem-detail-state">Loading problem...</p>;
    }

    if (status === "error") {
      const errorCopy =
        activeTab === "Statement"
          ? message
          : activeTab === "Submissions"
            ? "Could not load submissions."
            : activeTab === "Solution"
              ? "Could not load the solution."
              : activeTab === "Hints"
                ? "Could not load hints."
                : "AI Mentor is currently unavailable.";

      return (
        <div className="problem-detail-state error" role="alert">
          <p>{errorCopy}</p>
          {activeTab === "Statement" && (
            <button
              className="next-button"
              onClick={() => setReloadAttempt((attempt) => attempt + 1)}
              type="button"
            >
              Try again
            </button>
          )}
        </div>
      );
    }

    if (!problem) return null;

    if (activeTab === "Submissions") return renderSubmissionsPanel();
    if (activeTab === "Solution") return renderSolutionPanel();
    if (activeTab === "Hints") return renderHintsPanel();
    if (activeTab === "AI Mentor") return renderAiPanel();
    return renderStatementPanel();
  };

  return (
    <main className={"problem-workspace ws-page" + (focusMode ? " ws-focus" : "")}>
      <header className="problem-header">
        <div className="problem-header-left">
          <button
            className="ghost-button back-button"
            onClick={goBack}
            type="button"
          >
            <span aria-hidden="true">&lt;</span>
            {roundEnd ? "End round" : "Back"}
          </button>
          {roundEnd ? <RoundTimer end={roundEnd} /> : problem?.difficulty && (
            <span className="header-pill medium">{problem.difficulty}</span>
          )}
        </div>

        <strong className="ws-title">{problem?.title}</strong>
        <button className="ghost-button" type="button" aria-pressed={focusMode}
          onClick={() => setFocusMode(value => !value)}>
          {focusMode ? "Show problem" : "Focus editor"}
        </button>
      </header>

      <section className="problem-layout" style={{ "--statement": split + "%" }}>
        <article className="problem-panel problem-statement-panel">
          <nav
            className="problem-tabs"
            aria-label="Problem sections"
            role="tablist"
          >
            {tabs.map((tab, index) => {
              const tabId = `problem-tab-${tab
                .toLowerCase()
                .replace(/\s+/g, "-")}`;
              const panelId = `${tabId}-panel`;

              return (
                <button
                  aria-controls={panelId}
                  aria-selected={activeTab === tab}
                  className={`problem-tab ${activeTab === tab ? "active" : ""}`}
                  id={tabId}
                  key={tab}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  onClick={() => setActiveTab(tab)}
                  role="tab"
                  tabIndex={activeTab === tab ? 0 : -1}
                  type="button"
                >
                  {tab}
                </button>
              );
            })}
          </nav>

          <div
            aria-labelledby={`problem-tab-${activeTab
              .toLowerCase()
              .replace(/\s+/g, "-")}`}
            className="statement-content"
            id={`problem-tab-${activeTab.toLowerCase().replace(/\s+/g, "-")}-panel`}
            role="tabpanel"
          >
            {renderActiveTabPanel()}
          </div>
        </article>

        <WorkspaceSplit label="Problem width" value={split} change={setSplit} min={30} max={60} reset={43} />
        <aside
          className="problem-panel compiler-detail-panel"
          aria-label="Code editor"
        >
          <Suspense
            fallback={
              <div className="compiler-loading">Loading compiler...</div>
            }
          >
            {status === "ready" && problem ? <CodeCompiler
              workspace={questionSource + "/" + problem.id}
              onLogout={() => {}}
              onToggleTheme={() => {}}
              theme={theme || "light"}
              user={user}
              preferredLanguage={problem?.programmingLanguage}
              problemId={problemId}
              questionSource={questionSource}
              starterCode={problem?.starterCode}
              sampleInput={getFirstSampleInput(problem)}
              hiddenTestCaseCount={hiddenTestCaseCount}
              samples={problem.sampleTestCases}
              restoreRef={restoreRef}
              mentorRef={mentorRef}
              onMentorLanguage={setMentorLanguage}
              onHintChange={setGuidance}
              onOpenHint={() => {
                setFocusMode(false);
                focusTabByIndex(tabs.indexOf("Hints"));
                window.requestAnimationFrame(() => {
                  document.getElementById("problem-tab-hints-panel")?.scrollTo(0, 0);
                  document.getElementById("problem-tab-hints")?.scrollIntoView({ block: "center" });
                });
              }}
              onSolutionSubmitted={() => {
                notifyProgress();
                setSubmissionsRefreshKey(current => current + 1);
              }}
            /> : <div className="compiler-loading">{status === "loading" ? "Loading editor..." : "Editor unavailable."}</div>}
          </Suspense>

        </aside>
      </section>

      {lockedModule && (
        <UpgradeModal
          module={lockedModule}
          onClose={() => setLockedModule("")}
        />
      )}
    </main>
  );
};

export default Questiondetail;
