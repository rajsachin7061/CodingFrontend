export const difficulties = ["Easy", "Medium", "Hard"];

export const emptyTestCase = { input: "", output: "", explanation: "" };

export const emptyProblemForm = {
  title: "",
  slug: "",
  difficulty: "Easy",
  status: "published",
  premiumModule: "",
  description: "",
  constraints: "",
  inputFormat: "",
  outputFormat: "",
  sampleTestCases: [{ ...emptyTestCase }],
  hiddenTestCases: [{ ...emptyTestCase }],
  hints: ["", "", ""],
  explanation: "",
  starterCodeTemplate: "",
  solution: "",
  tags: "",
};

export const toSlug = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .replace(/-+$/, "");

export const normalizeProblemForm = (problem = {}) => ({
  ...emptyProblemForm,
  ...problem,
  hints: emptyProblemForm.hints.map((_, index) => problem.hints?.[index] || ""),
  description: problem.description || problem.statement || "",
  tags: Array.isArray(problem.tags) ? problem.tags.join(", ") : problem.tags || "",
  sampleTestCases: problem.sampleTestCases?.length
    ? problem.sampleTestCases
    : [{ ...emptyTestCase }],
  hiddenTestCases: problem.hiddenTestCases?.length
    ? problem.hiddenTestCases
    : [{ ...emptyTestCase }],
  starterCodeTemplate:
    problem.starterCodeTemplate ||
    (typeof problem.starterCode === "string" ? problem.starterCode : ""),
  solution: problem.solution || "",
});

export const buildProblemPayload = (form) => ({
  // Global edits replace these fields even though the form has no controls for them.
  ...(form.id && {
    programmingLanguage: form.programmingLanguage,
    starterCode: form.starterCode,
    notes: form.notes,
    timeLimit: form.timeLimit,
    memoryLimit: form.memoryLimit,
  }),
  title: form.title.trim(),
  slug: form.slug.trim() || toSlug(form.title),
  difficulty: form.difficulty,
  status: form.status || "published",
  premiumModule: form.premiumModule || "",
  description: form.description.trim(),
  constraints: form.constraints.trim(),
  inputFormat: form.inputFormat.trim(),
  outputFormat: form.outputFormat.trim(),
  sampleTestCases: form.sampleTestCases.filter(
    (item) => item.input.trim() || item.output.trim() || item.explanation.trim(),
  ),
  hiddenTestCases: form.hiddenTestCases.filter(
    (item) => item.input.trim() || item.output.trim() || item.explanation.trim(),
  ),
  hints: (form.hints || []).map(hint => hint.trim()),
  explanation: form.explanation.trim(),
  starterCodeTemplate: form.starterCodeTemplate.trim(),
  solution: form.solution.trim(),
  tags: form.tags
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean),
});
