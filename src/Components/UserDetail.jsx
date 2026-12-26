import { CertificateShowcase, EarnedCertificates } from "./AssessmentCertificates";
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  FiArrowLeft, FiAward, FiCalendar, FiCheckCircle, FiClipboard, FiEdit2,
  FiGlobe, FiKey, FiMail, FiTarget, FiZap,
} from "react-icons/fi";
import { profileNavigation } from "../roadmap";
import { StartAssessment } from "./AssessmentCard";
import { pageRoutes } from "../pageRoutes";
import UserMenu from "./UserMenu";
import { useLeaderboard } from "../learning";
import { useLearningData } from "../useLearningData";
import ActivityCalendar from "./ActivityCalendar";
import ProfileAnalytics from "./ProfileAnalytics";
import ProfileExperience from "./ProfileExperience";
import ProfilePremiumBadge from "../features/premium/ProfilePremiumBadge";
import { BADGE_THRESHOLDS } from "../badges";


const getInitial = (name = "") => name.trim().charAt(0).toUpperCase() || "U";

function ProfileHeader({ user, streak, badge }) {
  const joined = user.createdAt && new Date(user.createdAt);
  const [failedPhoto, setFailedPhoto] = useState(null);
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(getInitial).join("");
  const days = streak.current ?? 0;
  return (
    <section className="profile-identity-card" aria-labelledby="profile-name">
      <div className="profile-portrait" aria-hidden="true">
        {user.photo && failedPhoto !== user.photo
          ? <img src={user.photo} alt="" onError={() => setFailedPhoto(user.photo)} />
          : initials}
      </div>
      <div className="profile-identity">
        <div className="profile-name-line">
          <h2 id="profile-name">{user.name}</h2>
          <ProfilePremiumBadge account={user.id} />
          {badge.threshold > 0 && <span><FiAward aria-hidden="true" /> {badge.label}</span>}
        </div>
        {user.username && <p className="profile-username">@{user.username}</p>}
        <div className="profile-identity-meta">
          <span><FiMail aria-hidden="true" />{user.email}</span>
          {joined && Number.isFinite(joined.getTime()) && (
            <span><FiCalendar aria-hidden="true" />Joined {joined.toLocaleDateString("en-GB", {
              month: "short", year: "numeric", timeZone: "Asia/Kolkata",
            })}</span>
          )}
          <span><FiZap aria-hidden="true" />{days}-day streak</span>
        </div>
      </div>
      <div className="profile-header-actions">
        <Link to={pageRoutes.editProfile}><FiEdit2 aria-hidden="true" />Edit Profile</Link>
        <Link className="profile-public-link" to={pageRoutes.publicSettings}><FiGlobe aria-hidden="true" />Public profile</Link>
        <Link className="profile-dashboard-link" to={pageRoutes.quiz}><FiArrowLeft aria-hidden="true" />Back to dashboard</Link>
      </div>
    </section>
  );
}

const resumeTemplates = [
  { id: "classic", label: "Classic" },
  { id: "modern", label: "Modern" },
  { id: "compact", label: "Compact" },
];

function ProfileMetrics({ stats, solvedCount }) {
  const questions = stats.totalAnswered ?? 0;
  const correct = stats.totalCorrect ?? 0;
  const earned = stats.earnedSolutionCredits ?? Math.floor(solvedCount / 3);
  const used = stats.usedSolutionCredits ?? stats.solutionCreditsUsed ?? 0;
  const available = stats.availableSolutionCredits ?? Math.max(0, earned - used);
  const metrics = [
    { label: "Correct answers", icon: FiCheckCircle, tone: "green", value: correct,
      detail: questions ? "Out of " + questions + " questions" : "No quiz answers yet" },
    { label: "Quiz accuracy", icon: FiTarget, tone: "blue",
      value: questions ? stats.accuracy + "%" : "—",
      detail: questions ? (questions - correct) + " incorrect" : "No score yet" },
    { label: "Quizzes completed", icon: FiClipboard, tone: "purple",
      value: stats.completedQuizzes ?? 0, detail: "Excludes contests" },
    { label: "Solution credits", icon: FiKey, tone: "amber", value: available,
      detail: earned + " earned · " + used + " used" },
  ];
  return (
    <dl className="profile-metrics" aria-label="Quiz results and available credits">
      {metrics.map(({ label, icon: Icon, tone, value, detail }) => (
        <div className="profile-overview-card" key={label}>
          <dt><Icon className={tone} aria-hidden="true" />{label}</dt>
          <dd>{value}<small>{detail}</small></dd>
        </div>
      ))}
    </dl>
  );
}

const profileViews = [
  { id: "overview", label: "Overview" },
  { id: "paths", label: "Learning paths" },
  { id: "analytics", label: "Analytics" },
  { id: "activity", label: "Activity" },
];

function UserDetail({
  section = "profile",
  user,
  contestSettings = {},
  theme,
  onBackToQuiz,
  onLogout,
  onSaveProfile,
  onToggleTheme,
}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const view = profileViews.find(item => item.id === params.get("view"))?.id ?? "overview";
  const showActivity = section === "profile" && view === "activity";
  const [draft, setDraft] = useState({
    name: user.name,
    username: user.username || "",
    photo: user.photo || "",
    resume: user.resume || {},
  });
  const [message, setMessage] = useState("");
  const [saveLoading, setSaveLoading] = useState(false);
  const [activity, retryActivity] = useLearningData(showActivity ? "/api/learning/activity" : null, user.id);
  const saveInFlight = useRef(false);
  const stats = user.stats || {};
  const contestName = (contestSettings?.contestName || "Weekly Contest").trim();
  const showPublishedLeaderboard = Boolean(contestSettings?.showLeaderboardToUsers);
  const streak = activity.data?.streak || user.streak || {};
  const totalActiveDays = streak.activeDays ?? stats.totalActiveDays ?? 0;
  const recentQuestions = useMemo(() => {
    const maybeRecent = Array.isArray(user?.recentSolved)
      ? user.recentSolved
      : Array.isArray(user?.recentQuestions)
        ? user.recentQuestions
        : Array.isArray(stats?.recentSolved)
          ? stats.recentSolved
          : [];

    return maybeRecent.slice(0, 5);
  }, [stats, user]);

  const solvedCount = Math.max(0, Number(stats.totalSolved || 0));
  const nextBadgeIndex = BADGE_THRESHOLDS.findIndex(
    (badge) => solvedCount < badge.threshold,
  );
  const currentBadge =
    BADGE_THRESHOLDS.filter((badge) => solvedCount >= badge.threshold).at(-1) ||
    { label: "No badge yet", threshold: 0, color: "#94a3b8" };
  const nextBadge =
    nextBadgeIndex >= 0 ? BADGE_THRESHOLDS[nextBadgeIndex] : null;
  const badgeProgressRemaining = nextBadge
    ? Math.max(0, nextBadge.threshold - solvedCount)
    : 0;
  const unlockedBadges = BADGE_THRESHOLDS.filter(
    (badge) => solvedCount >= badge.threshold,
  );
  const difficultyCounts = stats.difficultyCounts;
  const easy = difficultyCounts?.easy ?? 0;
  const medium = difficultyCounts?.medium ?? 0;
  const hard = difficultyCounts?.hard ?? 0;
  const share = count => solvedCount ? count / solvedCount * 100 + "%" : "0%";
  const [paths, retryPaths] = useLearningData(section === "profile" && view === "paths" ? "/api/learning/paths" : null, user.id);
  const contestLeaderboard = useLeaderboard(showActivity && showPublishedLeaderboard, contestName);

  useEffect(() => {
    setDraft({
      name: user.name,
      username: user.username || "",
      photo: user.photo || "",
      resume: user.resume || {},
    });
    setMessage("");
  }, [user]);

  useEffect(() => {
    if (section !== "logout") {
      return undefined;
    }

    const timerId = window.setTimeout(onLogout, 700);

    return () => window.clearTimeout(timerId);
  }, [onLogout, section]);

  const updatePhoto = (event) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      setDraft((current) => ({ ...current, photo: reader.result }));
      setMessage("Photo selected. Save profile to keep it.");
    };

    reader.readAsDataURL(file);
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    if (saveInFlight.current) return;

    const name = draft.name.trim();
    const username = draft.username.trim();

    if (!name || !username) {
      setMessage("Name and username cannot be empty.");
      return;
    }

    saveInFlight.current = true;
    setSaveLoading(true);
    try {
      await onSaveProfile(user.email, {
        name,
        username,
        photo: draft.photo,
      });
      setMessage("Profile updated successfully.");
    } catch (error) {
      setMessage(error?.message || "Could not save profile. Please try again.");
    } finally {
      saveInFlight.current = false;
      setSaveLoading(false);
    }
  };

  const updateDailyEmailPreference = async (event) => {
    if (saveInFlight.current) {
      return;
    }

    const optedIn = event.target.checked;
    saveInFlight.current = true;
    setSaveLoading(true);
    try {
      await onSaveProfile(user.email, {
        dailyChallengeEmailOptIn: optedIn,
      });
      setMessage(
        optedIn
          ? "Daily challenge emails enabled."
          : "Daily challenge emails disabled.",
      );
    } catch (error) {
      setMessage(error?.message || "Could not update email preferences.");
    } finally {
      saveInFlight.current = false;
      setSaveLoading(false);
    }
  };

  const updateResume = (field, value) => {
    setDraft((current) => ({
      ...current,
      resume: {
        ...current.resume,
        [field]: value,
      },
    }));
  };

  const saveResume = async (event) => {
    event.preventDefault();
    if (saveInFlight.current) return;

    saveInFlight.current = true;
    setSaveLoading(true);
    try {
      await onSaveProfile(user.email, {
        resume: {
          ...draft.resume,
          name: draft.resume.name || user.name,
          email: draft.resume.email || user.email,
        },
      });
      setMessage("Resume saved successfully.");
    } catch (error) {
      setMessage(error?.message || "Could not save resume. Please try again.");
    } finally {
      saveInFlight.current = false;
      setSaveLoading(false);
    }
  };

  const renderAvatar = (className = "profile-photo-large") =>
    draft.photo || user.photo ? (
      <img alt={`${user.name} profile`} className={className} src={draft.photo || user.photo} />
    ) : (
      <span className={className}>{getInitial(user.name)}</span>
    );

  const pageTitle = {
    profile: "My Profile",
    editProfile: "Edit Profile",
    certificate: "My Certificate",
    resume: "My Resume",
    logout: "Logout",
  }[section];

  return (
    <main className={`quiz-shell auth-shell ${section === "profile" ? "profile-shell" : ""} ${theme}-theme`}>
      <header className="user-bar" aria-label="Signed in user">
        {section === "profile" ? <h1 className="profile-page-title">My Profile</h1> : <span>Hi, {user.name}</span>}
        <div className="user-actions">
          <button className="secondary-action" onClick={onToggleTheme} type="button">
            {theme === "dark" ? "Light Mode" : "Dark Mode"}
          </button>
          {section !== "logout" && (
            <UserMenu user={user} onLogout={onLogout} />
          )}
        </div>
      </header>

      <section className={`result-panel user-detail-panel ${section === "profile" ? "profile-result-panel" : ""}`}>
        {section !== "profile" && (
          <>
            <p className="eyebrow">Account</p>
            <h1>{pageTitle}</h1>
          </>
        )}

        {section === "profile" && (
          <div className="profile-dashboard">
            <ProfileHeader user={user} streak={streak} badge={currentBadge} />
            <nav className="profile-views" aria-label="Profile sections">
              {profileViews.map(({ id, label }) => (
                <Link key={id} aria-current={view === id ? "page" : undefined}
                  to={id === "overview" ? pageRoutes.profile : pageRoutes.profile + "?view=" + id}>
                  {label}
                </Link>
              ))}
            </nav>

            {view === "overview" && <>
              <ProfileExperience key={user.id} account={user.id} />
              <div className="profile-overview-grid">
                <section className="profile-overview-card profile-solved-card">
                  <div
                    className="profile-solved-ring"
                    style={{
                      "--easy-end": share(easy),
                      "--medium-end": share(easy + medium),
                      "--hard-end": share(easy + medium + hard),
                    }}
                    role="img"
                    aria-label={`${solvedCount} coding problems solved`}
                  >
                    <div className="profile-solved-ring-center">
                      <strong>{solvedCount}</strong>
                      <span>Solved</span>
                    </div>
                  </div>
                  <div className="profile-difficulty-summary">
                    <p>Solved by difficulty</p>
                    {difficultyCounts ? ["Easy", "Medium", "Hard", "Unrated"].map(label => {
                      const level = label.toLowerCase();
                      const count = difficultyCounts[level];
                      if (level === "unrated" && !count) return null;
                      return (
                        <div className="profile-difficulty-row" key={level}>
                          <span className={level}>{label}</span>
                          <strong>{count}</strong>
                        </div>
                      );
                    }) : <small>Difficulty breakdown unavailable.</small>}
                    {difficultyCounts && <small>All time · Each problem counts once</small>}
                  </div>
                </section>

                <section className="profile-overview-card profile-achievements">
                  <h2>Badges <span>{unlockedBadges.length} / {BADGE_THRESHOLDS.length} earned</span></h2>
                  <ul>
                    {BADGE_THRESHOLDS.map(({ label, threshold, color }) => {
                      const earned = solvedCount >= threshold;
                      return <li key={label} className={earned ? "earned" : ""}>
                        <FiAward aria-hidden="true" style={{ color }} />
                        <strong>{label}</strong>
                        <small>{earned ? "Earned" : threshold + " solves"}</small>
                      </li>;
                    })}
                  </ul>
                  {nextBadge ? <div className="profile-badge-progress">
                    <progress value={solvedCount} max={nextBadge.threshold}
                      aria-label={"Progress toward " + nextBadge.label}
                      aria-valuetext={solvedCount + " of " + nextBadge.threshold + " problems"} />
                    <p>{badgeProgressRemaining} more {badgeProgressRemaining === 1 ? "problem" : "problems"} to unlock {nextBadge.label}</p>
                  </div> : <p>All badges earned</p>}
                </section>
              </div>
              <ProfileMetrics stats={stats} solvedCount={solvedCount} />
              <CertificateShowcase key={"certificates-" + user.id} />
              <label className="daily-email-preference">
                <input checked={user.dailyChallengeEmailOptIn === true} disabled={saveLoading}
                  onChange={updateDailyEmailPreference} type="checkbox" />
                <span>Send me the daily coding challenge email.</span>
              </label>
              {message && <p className="form-message" role="status">{message}</p>}
            </>}

            {view === "analytics" && <ProfileAnalytics key={user.id} account={user.id} />}

            {view === "paths" && (
              <section className="profile-panel language-panel">
                <div className="panel-header">
                  <h3>Programming Language Progress</h3>
                  <span>Verified progress</span>
                </div>
                {paths.sessionError ? <p role="alert">{paths.sessionError}</p> :
                  paths.error ? <p role="status">
                    {paths.data ? "Showing the last saved progress." : "Could not load language progress."}{" "}
                    <button type="button" className="secondary-action" onClick={retryPaths}>Retry</button>
                  </p> : !paths.data && <p role="status">Loading language progress...</p>}
                {paths.data?.items.length === 0 && <p>No learning paths available yet.</p>}
                {paths.data?.items.length > 0 && <>
                  <small>Each distinct exercise and final assessment counts once toward path progress.</small>
                  <div className="language-card-list">
                    {paths.data.items.map(language => {
                    const action = profileNavigation(language);
                    return (
                      <div className="language-card" key={language.id}>
                        <div className="language-icon-box" aria-hidden="true">
                          {language.icon && /^(https?:\/\/|\/|data:image\/)/i.test(language.icon)
                            ? <img src={language.icon} alt="" width="40" height="40" />
                            : language.icon || language.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="language-card-content">
                          <div className="language-card-head">
                            <strong><Link to={action.overview}>{language.name}</Link></strong>
                            <span>{language.moduleCount ? language.progress + "% complete" : "Coming soon"}</span>
                          </div>
                          {language.moduleCount > 0 && <>
                            <div className="progress-track language-progress-track" role="progressbar"
                              aria-label={language.name + " path progress"} aria-valuenow={language.progress}>
                              <span style={{ width: language.progress + "%" }} />
                            </div>
                            <small>{language.completedModules} / {language.moduleCount} modules completed
                              {language.exerciseCount > 0 && <> &middot; {language.solvedExercises} / {language.exerciseCount} exercises solved</>}
                              {language.assessmentCount > 0 && <> &middot; {language.passedAssessments} / {language.assessmentCount} finals passed</>}
                            </small>
                            {action.target && <small>Up next &middot; {action.target.title}</small>}
                          </>}
                        </div>
                        {language.moduleCount > 0 && <div className="profile-path-actions">
                          {action.target?.assessment ?
                            <StartAssessment unit={action.target} className="secondary-action" /> :
                            <button className="secondary-action" type="button" onClick={() => navigate(action.href)}>
                              {action.label}
                            </button>}
                          {action.resultId && <Link to={"/assessment/" + action.resultId}>View Result</Link>}
                          {action.certificates.map(unit => <Link key={unit.id}
                            to={"/certificate/" + unit.assessment.certificateId}>
                            View Certificate{action.certificates.length > 1 && " - " + unit.title}
                          </Link>)}
                        </div>}
                      </div>
                    );
                  })}
                </div>
                </>}
              </section>
            )}

            {showActivity && <>
              <section className="profile-overview-card profile-week">
                <h2>Last seven coding days</h2>
                <div className="week-activity" aria-label="Last seven coding days in India time">
                  {activity.data?.week.map(({ date, count }) => (
                    <span key={date} className={count ? "week-dot active" : "week-dot"}
                      title={date + " - " + count + " solved"} aria-label={date + ", " + count + " solved"}>
                      {new Date(date).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" })}
                    </span>
                  ))}
                </div>
                <p>{streak.todayActive ? "Solved today" : "No coding solves today"}</p>
                <p>Longest coding streak <strong>{streak.longest ?? 0} days</strong></p>
                <p>Active coding days <strong>{totalActiveDays}</strong></p>
              </section>
              {activity.data && <ActivityCalendar calendar={activity.data.calendar} />}
              {activity.sessionError ? <p role="alert">{activity.sessionError}</p> :
                activity.error ? <p role="status">Could not refresh your activity.{" "}
                  <button type="button" onClick={retryActivity}>Retry</button></p> :
                !activity.data && <p role="status">Loading learning activity...</p>}

              <div className="profile-history">
                <section className="profile-panel recent-panel">
                  <div className="panel-header">
                    <h3>Recently Solved Questions</h3>
                    <span>{recentQuestions.length} records</span>
                  </div>
                  {recentQuestions.length ? (
                    <div className="recent-question-list">
                      {recentQuestions.map((question, index) => (
                        <div className="recent-question-row" key={`${question.title || "question"}-${index}`}>
                          <div>
                            <strong>{question.title || `Question ${index + 1}`}</strong>
                            <small>{question.topic || "General"}</small>
                          </div>
                          <span>{question.difficulty || "N/A"}</span>
                          <small>{question.date || question.solvedAt || "Recently"}</small>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state">No recent accepted solutions yet.</div>
                  )}
                </section>

                {showPublishedLeaderboard && <section className="profile-panel leaderboard-panel">
                  <div className="panel-header">
                    <h3>{contestName} Leaderboard</h3>
                    <span>Current result</span>
                  </div>
                  {contestLeaderboard.length ? (
                    <div className="leaderboard-list">
                      {contestLeaderboard.map((row, index) => (
                        <div key={`${row.name}-${index}`} className="leaderboard-row">
                          <span>#{index + 1}</span>
                          <strong>{row.name}</strong>
                          <small>{row.totalCorrect} correct</small>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state">No contest data available yet.</div>
                  )}
                </section>}
              </div>
            </>}
          </div>
        )}

        {section === "editProfile" && (
          <form className="profile-edit-form" onSubmit={saveProfile}>
            <Link className="profile-public-link" to={pageRoutes.publicSettings}>
              <FiGlobe aria-hidden="true" />Public profile
            </Link>
            <label className="photo-upload">
              {renderAvatar("profile-photo-upload")}
              <span>Change photo</span>
              <input accept="image/*" onChange={updatePhoto} type="file" />
            </label>

            <label>
              Username
              <input
                onChange={(event) =>
                  setDraft((current) => ({ ...current, username: event.target.value }))
                }
                type="text"
                value={draft.username}
              />
            </label>

            <label>
              Full name
              <input
                onChange={(event) =>
                  setDraft((current) => ({ ...current, name: event.target.value }))
                }
                type="text"
                value={draft.name}
              />
            </label>

            {message && (
              <p className="form-message" role="status">
                {message}
              </p>
            )}

            <button
              className="primary-action"
              disabled={saveLoading}
              type="submit"
            >
              {saveLoading ? "Saving profile..." : "Save Profile"}
            </button>
          </form>
        )}

        {section === "certificate" && (
          <div className="certificate-grid java-certificate-grid">
            <EarnedCertificates key={user.id} />
          </div>
        )}

        {section === "resume" && (
          <div className="resume-builder">
            <form className="profile-edit-form" onSubmit={saveResume}>
              <label>
                Template
                <select
                  onChange={(event) => updateResume("template", event.target.value)}
                  value={draft.resume.template || "classic"}
                >
                  {resumeTemplates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.label}
                    </option>
                  ))}
                </select>
              </label>

              {[
                ["name", "Name"],
                ["email", "Email"],
                ["headline", "Headline"],
                ["summary", "Summary"],
                ["skills", "Skills"],
                ["education", "Education"],
                ["experience", "Experience"],
                ["projects", "Projects"],
              ].map(([field, label]) => (
                <label key={field}>
                  {label}
                  <textarea
                    onChange={(event) => updateResume(field, event.target.value)}
                    rows={field === "summary" ? 4 : 2}
                    value={draft.resume[field] || ""}
                  />
                </label>
              ))}

              {message && (
                <p className="form-message" role="status">
                  {message}
                </p>
              )}

              <button
                className="primary-action"
                disabled={saveLoading}
                type="submit"
              >
                {saveLoading ? "Saving resume..." : "Save Resume"}
              </button>
            </form>

            <article className={`resume-preview ${draft.resume.template || "classic"}`}>
              <span>{draft.resume.headline || "Frontend learner"}</span>
              <h2>{draft.resume.name || user.name}</h2>
              <p>{draft.resume.email || user.email}</p>
              <strong>Summary</strong>
              <p>{draft.resume.summary || "Add a summary for your resume."}</p>
              <strong>Skills</strong>
              <p>{draft.resume.skills || "Add your skills."}</p>
              <strong>Projects</strong>
              <p>{draft.resume.projects || "Add your projects."}</p>
            </article>
          </div>
        )}

        {section === "logout" && (
          <div className="account-card">
            <span>Signing out</span>
            <strong>Please wait...</strong>
            <p>You are being logged out of your quiz account.</p>
          </div>
        )}

        {section !== "logout" && section !== "profile" && (
          <button className="primary-action" onClick={onBackToQuiz} type="button">
            Back to Quiz
          </button>
        )}
      </section>
    </main>
  );
}

export default UserDetail;
