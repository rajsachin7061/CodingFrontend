/* eslint-disable react/prop-types */
import { useId, useRef, useState } from "react";
import { FiPlayCircle, FiX } from "react-icons/fi";
import { moduleName } from "./planOffers";
import "./preview.css";

// Public examples only. No question, submission or progress APIs are used.
const values = [4, 2, 5, 1, 8, 3];
const sums = values.slice(2).map((_, i) => values[i] + values[i + 1] + values[i + 2]);

function WindowLesson() {
  const [step, setStep] = useState(0);
  const best = Math.max(...sums.slice(0, step + 1));
  const bestIndex = sums.indexOf(best);
  const last = step === sums.length - 1;
  return <>
    <h3>Maximum sum of three neighbors</h3>
    <p>Find the largest sum of three consecutive numbers. Slide the highlighted window one place at a time.</p>
    <div className="sample-array" aria-label="Input array">
      {values.map((value, i) => <span key={i} className={i >= step && i < step + 3 ? "in-window" : ""}>{value}</span>)}
    </div>
    <div className="sample-result" role="status">
      <strong>Window {step + 1} of {sums.length} · Best so far {best}</strong>
      <p>{values.slice(step, step + 3).join(" + ")} = {sums[step]}</p>
      {step === 0 ? "Start by adding the first three numbers." :
        `Drop ${values[step - 1]} and add ${values[step + 2]}. The sum changes from ${sums[step - 1]} to ${sums[step]}.`}
      {last && <p><b>Answer: {best}.</b> The best window is {values.slice(bestIndex, bestIndex + 3).join(", ")}.
        Each slide takes constant time. The full scan takes O(n) time and O(1) extra space.</p>}
    </div>
    <div className="sample-actions">
      <button type="button" disabled={!step} onClick={() => setStep(step - 1)}>Previous</button>
      <button type="button" onClick={() => setStep(last ? 0 : step + 1)}>{last ? "Start over" : "Next window"}</button>
    </div>
  </>;
}

const operators = {
  ">": score => score > 60,
  ">=": score => score >= 60,
  "==": score => score === 60,
};
const cases = [[59, false], [60, true], [85, true]];

function PracticeLesson() {
  const [operator, setOperator] = useState("");
  const [checked, setChecked] = useState(false);
  const passedCount = checked ? cases.filter(([score, expected]) => operators[operator](score) === expected).length : 0;
  return <>
    <h3>Fix the pass mark</h3>
    <p>A score of 60 or higher passes. Choose the missing Python operator and check all three cases.</p>
    <pre><code>{`def passed(score):\n    return score ${operator || "?"} 60`}</code></pre>
    <div className="sample-options" role="group" aria-label="Choose a comparison operator">
      {Object.keys(operators).map(op => <button type="button" key={op} aria-pressed={operator === op}
        onClick={() => { setOperator(op); setChecked(false); }}>{op}</button>)}
    </div>
    <button className="sample-check" type="button" disabled={!operator} onClick={() => setChecked(true)}>Check answer</button>
    {checked && <div className="sample-result" role="status">
      <strong>{passedCount} of {cases.length} passed</strong>
      {cases.map(([score, expected]) => {
        const actual = operators[operator](score);
        return <p key={score}>{score} → {actual ? "True" : "False"} · {actual === expected ? "Correct" : expected ? "Expected True" : "Expected False"}</p>;
      })}
      {passedCount === cases.length ? "Correct. Greater than or equal includes both the boundary and higher scores."
        : operator === ">" ? "Try again. A score of exactly 60 must pass too." : "Try again. Scores above 60 should also pass."}
    </div>}
  </>;
}

export default function PremiumPreview({ modules }) {
  const dialog = useRef(null);
  const heading = useId();
  const [selected, setSelected] = useState(null);
  const name = modules.length === 1 ? moduleName(modules[0]) : "both modules";
  return <>
    <button className="premium-preview-button" type="button" aria-haspopup="dialog" onClick={() => {
      setSelected(modules[0]);
      dialog.current.showModal();
    }}>
      <FiPlayCircle aria-hidden="true" /> Preview {name}
    </button>
    <dialog className="premium-sample" ref={dialog} aria-labelledby={heading}
      onClose={() => setSelected(null)} onClick={event => event.stopPropagation()}>
      <header>
        <h2 id={heading}>Free content preview</h2>
        <button type="button" aria-label="Close preview" onClick={() => dialog.current.close()}><FiX /></button>
      </header>
      {selected && <div className="sample-body">
        {modules.length > 1 && <div className="sample-options" role="group" aria-label="Preview module">
          {modules.map(code => <button type="button" key={code} aria-pressed={selected === code}
            onClick={() => setSelected(code)}>{moduleName(code)}</button>)}
        </div>}
        <span className="sample-topic">{selected === "DSA" ? "DSA · Sliding window" : "Practice · Python"}</span>
        {selected === "DSA" ? <WindowLesson /> : <PracticeLesson />}
        <small>This sample won’t change your progress or XP.</small>
      </div>}
    </dialog>
  </>;
}
