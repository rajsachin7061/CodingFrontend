import test from "node:test";
import assert from "node:assert/strict";
import { problemHints, debuggingHint } from "./src/hints.js";
import { buildProblemPayload, normalizeProblemForm } from "./src/features/admin/problem-management/problemFormUtils.js";

test("the admin form preserves optional hint positions and commas", () => {
  const form = normalizeProblemForm({ hints: ["", " First, draw a table. "] });
  assert.deepEqual(buildProblemPayload(form).hints, ["", "First, draw a table.", ""]);
  assert.deepEqual(normalizeProblemForm().hints, ["", "", ""]);
});

test("fallback guidance uses public data and respects author overrides", () => {
  const problem = {
    sampleTestCases: [{ input: "5 3" }], tags: ["Arrays", "Binary-Search"],
    constraints: "1 <= N <= 1000", solution: "private", explanation: "private",
    hiddenTestCases: [{ input: "private", output: "private" }],
  };
  const hints = problemHints(problem);
  assert.match(hints[0].text, /5 3/);
  assert.match(hints[1].text, /half the range/);
  assert.match(hints[2].text, /1000/);
  assert.ok(!JSON.stringify(hints).includes("private"));
  assert.equal(problemHints({ ...problem, hints: ["", "Override"] })[1].text, "Override");
  assert.ok(problemHints({}).every(item => item.text));
});

test("debug hints respond only to evidence from the current run", () => {
  const failure = { index: 1, status: "failed", line: 2, actual: "" };
  assert.match(debuggingHint([failure], null, true), /Sample 2.*line 2.*prints/);
  assert.match(debuggingHint([], "timeout"), /loop/);
  assert.match(debuggingHint([], "run-time", false, "python"), /traceback/);
  assert.match(debuggingHint([], "compile-time", false, "java"), /class name/);
  assert.match(debuggingHint([], "output-limit"), /printing/);
  assert.match(debuggingHint([], null, true), /boundary case/);
  assert.equal(debuggingHint([{ status: "error", diagnostic: "unavailable" }], null, false), "");
  assert.equal(debuggingHint([], null, false), "");
});

test("editing a hint retains the problem fields used by the judge and editor", () => {
  const original = { id: "p", starterCode: { python: "print(0)" }, programmingLanguage: "python",
    hiddenTestCases: [{ input: "42", output: "0" }], solution: "original solution",
    notes: "note", timeLimit: "1 second", memoryLimit: "256 MB" };
  const form = normalizeProblemForm(original);
  form.hints[1] = "Trace each variable.";
  const payload = buildProblemPayload(form);
  for (const key of Object.keys(original).filter(key => key !== "id")) {
    assert.deepEqual(payload[key], original[key]);
  }
});
