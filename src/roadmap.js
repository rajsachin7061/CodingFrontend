// The author controls topic order. Empty modules do not count as milestones.
export function buildRoadmap(modules, signedIn) {
  let previous;
  let prerequisite;
  let next;
  let completed = 0;
  let total = 0;
  const steps = modules.map((unit, index) => {
    if (unit.moduleType === "final_assessment") {
      const state = unit.assessment.status;
      const step = { ...unit, index: index + 1, status: unit.completed ? "completed" : state };
      total++;
      if (unit.completed) completed++;
      else if (!next && ["unlocked", "failed", "in-progress"].includes(state)) next = step;
      return step;
    }
    const empty = !unit.questionCount;
    const started = unit.solvedCount > 0 || unit.opened;
    const locked = signedIn && prerequisite && !started && !unit.completed;
    const status = empty ? "empty" : unit.completed ? "completed" :
      locked ? "locked" : started ? "in-progress" : "available";
    const step = { ...unit, index: index + 1, previous: previous?.title,
      prerequisite: locked ? prerequisite.title : "", status };
    if (!empty) {
      total++;
      if (unit.completed) completed++;
      else if (!locked && !next && unit.canPractice) next = step;
      if (!started && !unit.completed && !prerequisite) prerequisite = unit;
      previous = unit;
    }
    return step;
  });
  return { steps, next, completed, total };
}

export function nextExercise(questions) {
  return questions.find(item => !item.completed && item.question &&
    !item.question.locked && item.question.hiddenTestCaseCount > 0);
}

export function exercisePath(item) {
  return item.questionType === "practice"
    ? "/practice-question/" + encodeURIComponent(item.questionId)
    : "/problem/" + encodeURIComponent(item.question.slug || item.problemId);
}

// Timed attempts take priority even when an earlier practice module is unfinished.
export function profileNavigation(language) {
  const overview = "/practice/" + encodeURIComponent(language.slug);
  const { steps, next } = buildRoadmap(language.steps || [], true);
  const target = steps.find(step => step.assessment?.status === "in-progress") || next;
  const certificates = steps.filter(step => step.completed && step.assessment?.certificateId);
  const done = language.moduleCount > 0 && language.completedModules === language.moduleCount;
  const started = steps.some(step => step.completed || step.opened || step.solvedCount > 0);
  if (!target) {
    const exhausted = steps.find(step => step.assessment?.status === "exhausted");
    return { overview, certificates, href: overview, label: done ? "Review Course" : "View Roadmap",
      resultId: exhausted?.assessment.attemptId };
  }
  if (target.assessment) return { overview, certificates, target };
  return { overview, certificates, target,
    href: overview + "/modules/" + encodeURIComponent(target.id),
    label: started ? "Continue Learning" : "Start Learning" };
}
