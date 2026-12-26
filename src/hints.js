// Use published exercise fields only. No solution, hidden test or editor text
// is needed to choose a hint.
const approaches = [
  [/\bbinary search\b/, "What condition switches from false to true only once? Before discarding half the range, explain why the answer cannot be in that half."],
  [/\b(two pointers|two pointer)\b/, "Draw two positions on the sample. What should remain true when either position moves? Check when the two should stop."],
  [/\bsliding window\b/, "When a range grows by one element, which values change? Decide what must be removed before the range is valid again."],
  [/\b(dynamic programming|dp|memoization)\b/, "Write the smallest version you can solve directly. Which smaller answers would you reuse to solve the next size?"],
  [/\b(hash maps?|hashing|dictionaries|frequency)\b/, "What information about earlier values will you need later? Sketch a table of keys and the smallest useful value to remember for each."],
  [/\b(recursion|backtracking)\b/, "Identify a stopping case, then write down what gets smaller on each call. Which changes must be undone when a call returns?"],
  [/\b(graphs?|bfs|dfs)\b/, "Draw a small graph. Decide what counts as a neighbour and when to mark a node as visited so a cycle cannot keep you moving forever."],
  [/\btrees?\b/, "Start with a leaf. What information should each child pass to its parent, and what should a missing child contribute?"],
  [/\bstacks?\b/, "Find a point where the most recent unfinished item matters. What event should remove it, and what happens if nothing is left?"],
  [/\bsorting\b/, "Sketch the sample in sorted order. Which comparisons become easier, and do you need the original positions later?"],
  [/\bstrings?\b/, "Trace the sample one character at a time. Which earlier characters or counts still matter after you read the next one?"],
  [/\b(arrays?|lists?|loops?)\b/, "Write a row for each iteration with the index, current value and running result. What must the result represent after each row?"],
  [/\b(math|arithmetic|numbers?)\b/, "Work through two small inputs by hand. Which operations are repeated, and where could rounding or the sign of a number matter?"],
];

const excerpt = text => String(text || "").trim().replace(/\s+/g, " ").slice(0, 160);

export function problemHints({ hints, sampleTestCases, inputFormat, outputFormat, tags, constraints }) {
  const sample = sampleTestCases?.[0];
  const input = excerpt(sample?.input);
  const output = excerpt(outputFormat);
  const topic = (tags || []).join(" ").toLowerCase().replace(/[-_]/g, " ");
  const approach = approaches.find(([pattern]) => pattern.test(topic))?.[1];
  const defaults = [
    input ? "Trace sample 1 by hand using “" + input + "”. What does each value represent, and how does it contribute to the expected output?"
      : inputFormat ? "Read the input format again. “" + excerpt(inputFormat) + "” Which values describe the size and which are data?"
      : "Choose a tiny valid input and predict the output by hand. Describe the change from input to output in one sentence.",
    approach || (output ? "Work backwards from the output requirement “" + output + "”. What intermediate values would let you produce that result?"
      : "Break your hand calculation into steps. Which values must you keep between steps, and which can you discard?"),
    constraints ? "Check the limits “" + excerpt(constraints) + "”. Try the smallest valid case, then estimate how many operations the largest case would need."
      : "Try the smallest valid input. Change one value at a time and predict the result before running. Compare spaces and line breaks too.",
  ];
  return defaults.map((fallback, i) => ({
    label: ["Understand the task", "Choose an approach", "Check edge cases"][i],
    text: hints?.[i]?.trim() || fallback,
  }));
}

export function debuggingHint(results, errorType, hiddenFailed, language) {
  const row = results.find(item => item.status === "failed" || item.errorType);
  if (row?.status === "failed") {
    const where = "Sample " + (row.index + 1) + " differs on line " + row.line + ". ";
    if (!row.actual.trim()) return where + "Check whether the program prints its result. Returning a value alone may leave standard output empty.";
    return where + "Trace the variables that produce that line. Check for extra prompts, spaces or a missing value before changing your algorithm.";
  }
  switch (row?.errorType || errorType) {
    case "compile-time": return language === "java"
      ? "Start with the first compiler error. Check the class name, method signature, braces and the line before the reported location."
      : "Read the first compiler error. Check the preceding line for an unclosed bracket, quote or missing separator.";
    case "run-time": return language === "python"
      ? "Read the exception type at the end of the traceback. Check input conversion, indentation, missing values and index bounds."
      : "Trace the last operation before the crash. Check array bounds, division by zero and whether every input read succeeded.";
    case "timeout": return "Check that each loop moves toward its stopping condition. Estimate the work for the largest permitted input, especially inside nested loops.";
    case "output-limit": return "Check for debug prints or a loop that keeps printing. How many output lines should one input produce?";
  }
  if (hiddenFailed) return "Try a boundary case outside the public samples. Check the first and last positions, repeated values where allowed, and whether your output matches the required format.";
  return "";
}
