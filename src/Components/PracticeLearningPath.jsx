import { AssessmentCard, StartAssessment } from "./AssessmentCard";
import { buildRoadmap, exercisePath, nextExercise } from "../roadmap";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { openWorkspace } from "../workspace";
import { readProgress, SessionChanged, watchProgress } from "../progressSync";
import PremiumLock from "../features/premium/PremiumLock";
import UpgradeModal from "../features/premium/UpgradeModal";
import "../features/premium/premium.css";
import "./PracticeLearningPath.css";
import Footer from "./LandingPage/Footer.jsx";

const isImageUrl = (value = "") => /^(https?:\/\/|\/|data:image\/)/i.test(value);

const getFallbackIcon = (languageName = "", slug = "") => {
  const key = (languageName || slug || "L").toLowerCase();

  if (key.includes("react")) return "⚛️";
  if (key.includes("python")) return "🐍";
  if (key.includes("java")) return "☕";
  if (key.includes("sql")) return "🗄️";
  if (key.includes("dsa") || key.includes("algorithm")) return "🧠";
  if (key.includes("javascript") || key.includes("js")) return "✨";
  if (key.includes("html") || key.includes("css")) return "🎨";
  if (key.includes("c++") || key.includes("cpp")) return "⚙️";
  if (key.includes("c#") || key.includes("csharp")) return "#";
  if (key.includes("node")) return "🚀";

  return (languageName || slug || "LP").slice(0, 2).toUpperCase();
};

const getLanguageDescription = (language = {}) => {
  const name = language.name || language.slug || "Learning path";
  const normalized = name.toLowerCase();

  if (normalized.includes("react")) {
    return "Build component-driven interfaces and strengthen your UI problem-solving workflow.";
  }
  if (normalized.includes("python")) {
    return "Practice clean logic, data handling, and execution patterns through guided problem solving.";
  }
  if (normalized.includes("java")) {
    return "Master core concepts, object-oriented thinking, and practical coding patterns step by step.";
  }
  if (normalized.includes("sql")) {
    return "Work with queries, joins, and relational thinking to unlock data-driven problem solving.";
  }
  if (normalized.includes("dsa") || normalized.includes("algorithm")) {
    return "Sharpen your strategy, efficiency, and interview-level reasoning with structured modules.";
  }
  if (normalized.includes("javascript") || normalized.includes("js")) {
    return "Practice modern syntax, web logic, and interactive problem solving with a progressive roadmap.";
  }
  if (normalized.includes("html") || normalized.includes("css")) {
    return "Develop layouts, styling systems, and front-end fundamentals in a clean, progressive path.";
  }
  if (normalized.includes("cpp") || normalized.includes("c++")) {
    return "Build a strong foundation in logic, memory, and performance-oriented programming.";
  }

  return `Follow a structured ${name} roadmap with guided modules and practical exercises designed to level up your skills.`;
};

const PATH_THEMES = {
  react: {
    hero: "linear-gradient(135deg, #dbeafe 0%, #e0e7ff 36%, #f5f3ff 100%)",
    accent: "#6366f1",
    accentSoft: "#eef2ff",
    iconSurface: "linear-gradient(135deg, #60a5fa 0%, #8b5cf6 100%)",
    shadow: "rgba(99, 102, 241, 0.24)",
  },
  python: {
    hero: "linear-gradient(135deg, #ecfeff 0%, #dbeafe 38%, #ede9fe 100%)",
    accent: "#0ea5e9",
    accentSoft: "#ecfeff",
    iconSurface: "linear-gradient(135deg, #22d3ee 0%, #3b82f6 100%)",
    shadow: "rgba(14, 165, 233, 0.22)",
  },
  java: {
    hero: "linear-gradient(135deg, #fef3c7 0%, #ede9fe 40%, #ddd6fe 100%)",
    accent: "#a855f7",
    accentSoft: "#f5f3ff",
    iconSurface: "linear-gradient(135deg, #f59e0b 0%, #8b5cf6 100%)",
    shadow: "rgba(168, 85, 247, 0.22)",
  },
  javascript: {
    hero: "linear-gradient(135deg, #fef9c3 0%, #dbeafe 36%, #fdf2f8 100%)",
    accent: "#f59e0b",
    accentSoft: "#fefce8",
    iconSurface: "linear-gradient(135deg, #facc15 0%, #f97316 100%)",
    shadow: "rgba(245, 158, 11, 0.2)",
  },
  dsa: {
    hero: "linear-gradient(135deg, #ecfccb 0%, #dbeafe 40%, #e0f2fe 100%)",
    accent: "#16a34a",
    accentSoft: "#f0fdf4",
    iconSurface: "linear-gradient(135deg, #10b981 0%, #0ea5e9 100%)",
    shadow: "rgba(22, 163, 74, 0.2)",
  },
  sql: {
    hero: "linear-gradient(135deg, #e0f2fe 0%, #dbeafe 35%, #ede9fe 100%)",
    accent: "#2563eb",
    accentSoft: "#eff6ff",
    iconSurface: "linear-gradient(135deg, #38bdf8 0%, #3b82f6 100%)",
    shadow: "rgba(37, 99, 235, 0.2)",
  },
  default: {
    hero: "linear-gradient(135deg, #eff6ff 0%, #e0e7ff 40%, #f5f3ff 100%)",
    accent: "#4f46e5",
    accentSoft: "#eef2ff",
    iconSurface: "linear-gradient(135deg, #60a5fa 0%, #a78bfa 100%)",
    shadow: "rgba(79, 70, 229, 0.2)",
  },
};

const getThemeForPath = (language = {}) => {
  const safeLanguage = language || {};
  const name = (safeLanguage.name || safeLanguage.slug || "").toLowerCase();
  if (name.includes("react")) return PATH_THEMES.react;
  if (name.includes("python")) return PATH_THEMES.python;
  if (name.includes("java")) return PATH_THEMES.java;
  if (name.includes("javascript") || name.includes("js")) return PATH_THEMES.javascript;
  if (name.includes("dsa") || name.includes("algorithm")) return PATH_THEMES.dsa;
  if (name.includes("sql")) return PATH_THEMES.sql;
  return PATH_THEMES.default;
};

const getModuleAccent = (index) => {
  const palette = [
    { soft: "#eef2ff", strong: "#6366f1" },
    { soft: "#ecfeff", strong: "#06b6d4" },
    { soft: "#f0fdf4", strong: "#22c55e" },
    { soft: "#fff7ed", strong: "#f59e0b" },
    { soft: "#fdf2f8", strong: "#ec4899" },
    { soft: "#f5f3ff", strong: "#8b5cf6" },
  ];

  return palette[index % palette.length];
};

const labels = { completed: "Completed", "in-progress": "In progress", available: "Available",
  locked: "Locked", empty: "Coming soon" };

function TopicGoal({ unit }) {
  if (!unit.questionCount) return <p>Exercises will appear here when published.</p>;
  return <>
    <p><strong>Goal</strong> {unit.objective || unit.description ||
      "Solve all " + unit.questionCount + (unit.questionCount === 1 ? " exercise" : " exercises") + " in " + unit.title + "."}</p>
    {unit.prerequisite ? <p className="topic-before">Open {unit.prerequisite} first.</p> :
      unit.previous && <p className="topic-before">Suggested preparation &middot; {unit.previous}</p>}
  </>;
}

export default function PracticeLearningPath({ account }) {
  const { languageSlug, moduleId } = useParams();
  const navigate = useNavigate();
  const [language, setLanguage] = useState(null);
  const [modules, setModules] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState({});
  const [reloadAttempt, setReloadAttempt] = useState(0);
  const [resumeError, setResumeError] = useState(false);
  const [upgradeModule, setUpgradeModule] = useState("");

  useEffect(() => {
    let loaded = false;
    setStatus("loading");
    setMessage("");
    setResumeError(false);
    const path = "/api/practice/languages/" + encodeURIComponent(languageSlug) + "/modules";

    return watchProgress(async signal => {
      try {
        const modulePayload = await readProgress(path, account, signal);
        if (!Array.isArray(modulePayload.items) || !modulePayload.language || !modulePayload.progress) {
          throw new Error("The server returned an unexpected modules response.");
        }
        const nextModules = (modulePayload.items || []).map((module, index) => ({
          ...module,
          order: module.order ?? index,
        }));

        let nextQuestions = [];
        if (moduleId) {
          if (!nextModules.some((item) => item.id === moduleId)) {
            throw new Error("Module not found in this learning path.");
          }

          const questionPayload = await readProgress(
            path + "/" + encodeURIComponent(moduleId) + "/questions", account, signal,
          );
          if (!Array.isArray(questionPayload.items)) {
            throw new Error("The server returned an unexpected questions response.");
          }
          nextQuestions = questionPayload.items || [];
        }

        if (!signal.aborted) {
          if (!loaded && moduleId && account) {
            openWorkspace("/api/learning/workspace/module/" + moduleId, account)
              .catch(() => { if (!signal.aborted) setResumeError(true); });
          }
          loaded = true;
          setMessage("");
          setLanguage(modulePayload.language);
          setSummary(modulePayload.progress);
          setModules(nextModules);
          setQuestions(nextQuestions);
          setStatus("ready");
        }
      } catch (error) {
        if (signal.aborted) return;
        if (!loaded || error instanceof SessionChanged) {
          setStatus("error");
          setMessage(error?.message || "Could not load this learning path.");
        } else {
          setMessage("Updates are delayed. Showing the last saved progress.");
        }
      }
    }, Boolean(account));
  }, [languageSlug, moduleId, reloadAttempt, account]);

  const { progress: pathProgress, questionCount: totalQuestions } = summary;
  const { steps, next, completed, total } = buildRoadmap(modules, Boolean(account));
  const activeModule = steps.find(item => item.id === moduleId);
  const theme = getThemeForPath(language);
  const exercise = nextExercise(questions);
  const hasFinal = steps.some(unit => unit.assessment);
  const pathDone = total > 0 && total === completed;
  const modulePath = unit => "/practice/" + encodeURIComponent(languageSlug) + "/modules/" + encodeURIComponent(unit.id);

  const handleStartModule = unit => navigate(modulePath(unit));

  if (status === "loading" || (status === "ready" && moduleId && !activeModule)) {
    return (
      <main className="learning-path-shell">
        <div className="learning-dashboard-shell">
          <div className="learning-skeleton learning-skeleton---hero" />
          <div className="learning-skeleton learning-skeleton---row" />
          <div className="learning-skeleton learning-skeleton---row" />
          <div className="learning-skeleton learning-skeleton---row" />
        </div>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="learning-path-shell">
        <div className="learning-empty-state learning-empty-state--error">
          <span className="learning-empty-state__icon">⚠️</span>
          <h1>Practice unavailable</h1>
          <p>{message}</p>
          <button
            className="learning-primary-button"
            onClick={() => setReloadAttempt((attempt) => attempt + 1)}
            type="button"
          >
            Try again
          </button>
          <Link className="learning-primary-button" to="/quiz">
            Back to learning paths
          </Link>
        </div>
      </main>
    );
  }

  const renderIcon = (iconValue, altText) => {
    if (isImageUrl(iconValue)) {
      return <img alt={altText} src={iconValue} />;
    }

    return <span>{iconValue || getFallbackIcon(language?.name, language?.slug)}</span>;
  };

  return (
    <main className="learning-path-shell">
      <div className="learning-dashboard-shell">
        {message && <p role="status">{message}</p>}
        <Link className="learning-back" to="/quiz">
          ← All learning paths
        </Link>

        {!moduleId ? (
          <>
            <header className="learning-hero" style={{ background: theme.hero, boxShadow: `0 24px 60px -28px ${theme.shadow}` }}>
              <div className="learning-hero__content">
                <p className="learning-hero__eyebrow">Learning path</p>
                <div className="learning-hero__title-wrap">
                  <span className="learning-language-icon" style={{ background: theme.iconSurface }}>
                    {renderIcon(language?.icon, language?.name)}
                  </span>
                  <h1>{language?.name}</h1>
                </div>
                <p className="learning-hero__description">{getLanguageDescription(language)}</p>

                {!account && <p>Sign in to track your progress.</p>}
                <div className="learning-stat-grid">
                  <div className="learning-stat-card" style={{ background: "rgba(255,255,255,0.35)" }}>
                    <span>Modules</span>
                    <strong>{modules.length}</strong>
                  </div>
                  <div className="learning-stat-card" style={{ background: "rgba(255,255,255,0.35)" }}>
                    <span>{hasFinal ? "Exercises and finals completed" : "Solved"}</span>
                    <strong>{summary.solvedCount} / {totalQuestions}</strong>
                  </div>
                  <div className="learning-stat-card" style={{ background: "rgba(255,255,255,0.35)" }}>
                    <span>Progress</span>
                    <strong>{pathProgress}%</strong>
                  </div>
                </div>
              </div>

              <div className="learning-path-visual" aria-hidden="true">
                <div className="learning-path-visual__panel">
                  <div className="learning-path-visual__pin learning-path-visual__pin--primary" />
                  <div className="learning-path-visual__pin learning-path-visual__pin--secondary" />
                  <div className="learning-path-visual__pin learning-path-visual__pin--tertiary" />
                  <div className="learning-path-visual__track" />

                  <div className="learning-path-visual__screen">
                    <div className="learning-path-visual__screen-header">
                      <span className="learning-path-visual__dot learning-path-visual__dot--red" />
                      <span className="learning-path-visual__dot learning-path-visual__dot--amber" />
                      <span className="learning-path-visual__dot learning-path-visual__dot--green" />
                    </div>

                    <div className="learning-path-visual__screen-body">
                      <div className="learning-path-visual__ring-wrap">
                        <div className="learning-path-visual__ring" style={{ "--progress": pathProgress + "%" }}>
                          <span>{pathProgress}%</span>
                        </div>
                      </div>

                      <div className="learning-path-visual__summary">
                        <strong>{language?.name || "Learning path"}</strong>
                        <small>
                          {modules.length} modules • {totalQuestions} {hasFinal ? "tasks" : "questions"}
                        </small>
                      </div>
                    </div>
                  </div>

                  {modules.slice(0, 4).map((module, index) => (
                    <div
                      className="learning-path-visual__badge"
                      key={module.id || `${module.title}-${index}`}
                      style={{
                        background: getModuleAccent(index).soft,
                        borderColor: `${getModuleAccent(index).strong}22`,
                        color: getModuleAccent(index).strong,
                      }}
                    >
                      <span>{module.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            </header>

            <section className="learning-modules-section">
              <div className="learning-section-heading">
                <div>
                  <p className="learning-section-heading__eyebrow">Modules</p>
                  <h2>Learning roadmap</h2>
                </div>
                <span className="learning-section-badge">
                  {completed} / {total} milestones earned
                </span>
              </div>

              {total > 0 && (
                <div className="roadmap-guide">
                  <div>
                    <span>{pathDone ? "Path complete" : next ? "Recommended next" : "Remaining exercises"}</span>
                    <h3>{pathDone ? "All milestones earned" : next?.title || "Check exercise availability"}</h3>
                    <p>{pathDone ? "Review any topic to practise again." : next
                      ? next.assessment ? "Pass the final assessment to earn its milestone." : "Solve every exercise in a module to earn its milestone."
                      : "Open a module to check access and verification requirements."}</p>
                  </div>
                  {next?.assessment && <StartAssessment unit={next} />}
                  {next && !next.assessment && <Link className="learning-primary-button" to={modulePath(next)}>
                    {next.status === "in-progress" ? "Continue module" : "Start module"}
                  </Link>}
                </div>
              )}
              {modules.length ? (
                <div className="learning-module-list">
                  {steps.map((module, index) => {
                    if (module.assessment) return <AssessmentCard key={module.id} unit={module} />;
                    const accent = getModuleAccent(index);
                    const moduleQuestions = Number(module.questionCount || 0);

                    return (
                      <article
                        className="learning-module-card"
                        data-status={module.status}
                        key={module.id}
                        style={{
                          borderColor: module.status === "completed" ? `${accent.strong}40` : "rgba(148, 163, 184, 0.25)",
                          background: module.status === "locked" ? "rgba(248, 250, 252, 0.8)" : "#ffffff",
                        }}
                      >
                        <div className="learning-module-card__icon" style={{ background: accent.soft, color: accent.strong }}>
                          {String(module.index).padStart(2, "0")}
                        </div>

                        <div className="learning-module-card__content">
                          <div className="learning-module-card__header">
                            <div>
                              {module.level && <span className="roadmap-level">{module.level}</span>}
                              <h3>{module.title}</h3>
                              <TopicGoal unit={module} />
                            </div>
                            <span className={`learning-module-chip learning-module-chip--${module.status}`}>
                              {labels[module.status]}
                            </span>
                          </div>

                          <div className="learning-module-card__meta">
                            <span>{module.solvedCount} / {moduleQuestions} solved</span>
                            <span>{module.progress}% complete</span>
                          </div>

                          <div className="learning-progress" role="progressbar" aria-valuenow={module.progress} aria-label={`${module.title} progress`}>
                            <span style={{ width: `${module.progress}%`, background: module.status === "locked" ? "#cbd5e1" : accent.strong }} />
                          </div>
                        </div>

                        <div className="learning-module-card__actions">
                          <button
                            className="learning-primary-button"
                            disabled={module.status === "locked" || !moduleQuestions}
                            onClick={() => handleStartModule(module)}
                            type="button"
                          >
                            {!moduleQuestions ? "Coming soon" : module.status === "completed" ? "Review module" : module.status === "in-progress" ? "Continue module" : "Start module"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="learning-empty-state">
                  <span className="learning-empty-state__icon">📚</span>
                  <h3>No modules available yet</h3>
                  <p>This learning path does not have any modules published yet.</p>
                </div>
              )}
            </section>
          </>
        ) : (
          <section className="learning-module-details">
            {resumeError && <p role="status">Could not save this module to your dashboard.</p>}
            <Link className="learning-back" to={`/practice/${language.slug}`}>
              ← {language.name} modules
            </Link>

            <article className="learning-module-detail-card">
              <div
                className="learning-module-detail-card__header"
                style={{ background: `linear-gradient(135deg, ${theme.accentSoft} 0%, #ffffff 100%)` }}
              >
                <div className="learning-module-detail-card__title-group">
                  <span className="learning-language-icon learning-language-icon--small" style={{ background: theme.iconSurface }}>
                    {renderIcon(activeModule?.icon || language?.icon, activeModule?.title || language?.name)}
                  </span>
                  <div>
                    <p className="learning-section-heading__eyebrow">Module {activeModule.index} {activeModule.level && " / " + activeModule.level}</p>
                    <h2>{activeModule?.title}</h2>
                  </div>
                </div>
                <span className="learning-section-badge">{questions.filter(item => item.completed).length} / {questions.length} solved</span>
              </div>

              <div className="learning-module-detail-card__description">
                {activeModule.objective && activeModule.description && <p>{activeModule.description}</p>}
                <TopicGoal unit={activeModule} />
              </div>
              {questions.length > 0 && <div className="roadmap-guide">
                <div>
                  <span>{activeModule.completed ? "Milestone earned" : "Next exercise"}</span>
                  <h3>{activeModule.completed ? (pathDone ? "Path complete" : next?.title || "Module complete")
                    : exercise?.question.title || "Check access or verification requirements below"}</h3>
                </div>
                {activeModule.completed && next?.assessment && <StartAssessment unit={next} />}
                {activeModule.completed && next && !next.assessment && <Link className="learning-primary-button" to={modulePath(next)}>Next module</Link>}
                {!activeModule.completed && exercise && <Link className="learning-primary-button" to={exercisePath(exercise)}>Solve exercise</Link>}
              </div>}

              {questions.length ? (
                <div className="learning-question-list">
                  {questions.map((item, index) => {
                    const question = item.question || {};
                    const target = exercisePath(item);

                    const content = (
                      <>
                        <span>{index + 1}</span>
                        <div>
                          <strong>{question.title || question.name || "Practice question"}</strong>
                          <small>
                            {question.difficulty || "Practice"}
                            {item.completed ? " - Solved" : question.hiddenTestCaseCount === 0 ? " - No verification tests" : ""}
                            {question.tags?.length ? ` • ${question.tags.join(", ")}` : ""}
                          </small>
                        </div>
                      </>
                    );

                    return question.locked ? (
                      <div className="learning-question" key={item.id}>
                        {content}
                        <PremiumLock
                          module={question.premiumModule}
                          onUpgrade={() => setUpgradeModule(question.premiumModule)}
                        />
                      </div>
                    ) : (
                      <Link className="learning-question" key={item.id} to={target}>
                        {content}
                        <b>Open →</b>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="learning-empty-state">
                  <span className="learning-empty-state__icon">🧩</span>
                  <h3>No questions in this module yet</h3>
                  <p>New questions will appear here when this module is published.</p>
                </div>
              )}
            </article>
          </section>
        )}

        <div className="learning-footer-wrap">
          <Footer />
        </div>
      </div>
      {upgradeModule && (
        <UpgradeModal
          module={upgradeModule}
          onClose={() => setUpgradeModule("")}
        />
      )}
    </main>
  );
}
