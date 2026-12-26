import { FiZap } from "react-icons/fi";
import { useLearningData } from "../useLearningData";
import "./ProfileExperience.css";

const labels = {
  coding: "Global problems solved",
  practice: "Practice exercises solved",
  quizzes: "Quiz questions answered correctly",
  finals: "Final assessments passed",
};

export default function ProfileExperience({ account }) {
  const [{ data, error, sessionError }, retry] = useLearningData("/api/learning/experience", account);
  if (sessionError) return <p role="alert">{sessionError}</p>;
  return (
    <section className="profile-overview-card profile-xp" aria-label="Experience and level">
      {error ? <p role="status">
        {data ? "Showing your last saved XP." : "Could not load XP."}{" "}
        <button type="button" onClick={retry}>Retry</button>
      </p> : !data && <p role="status">Loading XP...</p>}
      {data && <>
        <div className="xp-summary">
          <strong><FiZap aria-hidden="true" />Level {data.level}</strong>
          <div className="xp-progress">
            <div>
              <b>{data.total.toLocaleString("en-IN")} XP total</b>
              <span>{data.levelSize - data.progress} XP to level {data.level + 1}</span>
            </div>
            <progress aria-label="Current level progress" value={data.progress} max={data.levelSize}
              aria-valuetext={data.progress + " of " + data.levelSize + " XP"} />
          </div>
        </div>
        <details>
          <summary>How you earned XP</summary>
          <ul>
            {data.sources.map(({ key, count, rate, xp }) => (
              <li key={key}>
                <span>{labels[key]}</span>
                <small>{count} × {rate} XP</small>
                <b>{xp.toLocaleString("en-IN")} XP</b>
              </li>
            ))}
          </ul>
          <p>Each item earns points once, even after retries or language changes. Contest solves count as global problems. Each level takes {data.levelSize} XP.</p>
        </details>
      </>}
    </section>
  );
}
