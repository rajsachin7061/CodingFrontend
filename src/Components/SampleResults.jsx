import { useState } from "react";

function Value({ label, text }) {
  return <div>
    <strong>{label}</strong>
    <pre>{String(text ?? "") || <em>Empty</em>}</pre>
  </div>;
}

export default function SampleResults({ results, samples }) {
  const [selected, setSelected] = useState(null);
  const current = results.find(row => row.index === selected) ||
    results.find(row => ["failed", "error"].includes(row.status)) ||
    results.find(row => row.status === "running") || results[0];
  const sample = samples[current.index];
  const passed = results.filter(row => row.status === "passed").length;
  return <div className="ws-results" aria-label="Sample results">
    <div className="ws-case-list">
      {results.length > 1 && <strong role="status">{passed}/{results.length} passed</strong>}
      {results.map(row => <button key={row.index} type="button"
        aria-pressed={row.index === current.index} data-result={row.status}
        onClick={() => setSelected(row.index)}>
        Sample {row.index + 1} · {row.label}
      </button>)}
    </div>
    {current.line && <p>First difference on line {current.line} after trimming outer whitespace.</p>}
    {current.diagnostic && <pre className="ws-diagnostic">{current.diagnostic}</pre>}
    <div className="ws-comparison">
      <Value label="Input" text={sample.input} />
      <Value label="Expected" text={sample.output} />
      {current.actual !== undefined && <Value label="Actual" text={current.actual} />}
    </div>
    {sample.explanation && <p>{sample.explanation}</p>}
  </div>;
}
