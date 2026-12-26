import { Link } from "react-router-dom";
import { useLearningData } from "../useLearningData";
import { TopicPerformance } from "./StudentDashboard";
import quizCategories, { getQuizCategoryPath } from "./QuizCategories";

const names = { java: "Java", python: "Python", cpp: "C++" };

export default function ProfileAnalytics({ account }) {
  const [state, retry] = useLearningData("/api/learning/analytics", account);
  const { data, error, sessionError } = state;
  if (sessionError) return <p role="alert">{sessionError}</p>;
  return (
    <div className="student-dashboard profile-analytics">
      {error ? <p role="status">
        {data ? "Showing the last saved analytics." : "Could not load analytics."}{" "}
        <button type="button" onClick={retry}>Retry</button>
      </p> : !data && <p role="status">Loading analytics...</p>}
      {data && <>
        <section className="sd-card" aria-labelledby="profile-skills-title">
          <h2 id="profile-skills-title">Coding skills by language</h2>
          <p>Distinct problems solved out of those attempted in each language. Global and practice problems count separately. Retries count once.</p>
          {!data.skills.length ? <p>Submit a solution to see your language breakdown.</p> :
            <ul className="profile-skills">
              {data.skills.map(({ language, solved, attempted }) => {
                const name = Object.hasOwn(names, language) ? names[language] : language;
                const remaining = attempted - solved;
                return <li key={language}>
                  <strong>{name}</strong>
                  <span>{solved} of {attempted} solved</span>
                  <progress aria-label={name + " problems solved"} value={solved} max={attempted} />
                  <small>{remaining ? remaining + " still unsolved" : "All attempted problems solved"}</small>
                </li>;
              })}
            </ul>}
          {data.focus && <p className="profile-focus">
            <strong>Review {data.focus.category}</strong> · {data.focus.correct} of {data.focus.total} correct on distinct questions in your last 10 quizzes.{" "}
            {quizCategories.includes(data.focus.category) &&
              <Link to={getQuizCategoryPath(data.focus.category)}>Take a quiz</Link>}
          </p>}
        </section>
        <TopicPerformance topics={data.topics} />
      </>}
    </div>
  );
}
