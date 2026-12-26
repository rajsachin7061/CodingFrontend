// Match the judge's newline and outer whitespace rules. Compiler diagnostics
// and runtime labels are not part of the program's standard output.
const normalize = value => String(value ?? "").replace(/\r\n/g, "\n").trim();

const errorLabels = {
  "compile-time": "Compilation error",
  "run-time": "Runtime error",
  "output-limit": "Output limit exceeded",
  timeout: "Time limit exceeded",
};

export function sampleResult(sample, result) {
  if (result.errorType || result.code !== 0 || result.signal || typeof result.stdout !== "string") {
    return { status: "error", errorType: result.errorType, label: errorLabels[result.errorType] || "Execution failed",
      diagnostic: result.output || "The runner returned no usable output." };
  }
  const expected = normalize(sample.output);
  const actual = normalize(result.stdout);
  if (actual === expected) return { status: "passed", label: "Passed", actual: result.stdout };
  const lines = actual.split("\n");
  const target = expected.split("\n");
  let index = 0;
  while (lines[index] === target[index]) index++;
  return { status: "failed", label: "Wrong answer", actual: result.stdout, line: index + 1 };
}

export function verificationMessage(passed, total, allPassed) {
  if (allPassed) return "All " + total + " hidden tests passed. You can submit.";
  if (!total) return "No hidden tests are configured.";
  if (passed >= total) return "Verification incomplete. Run your code again.";
  const skipped = total - passed - 1;
  return "Hidden test " + (passed + 1) + " of " + total + " failed." +
    (skipped ? " " + skipped + " skipped." : "") + " Check edge cases and output formatting.";
}
