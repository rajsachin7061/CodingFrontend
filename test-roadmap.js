import test from "node:test";
import assert from "node:assert/strict";
import { profileNavigation, buildRoadmap, nextExercise, exercisePath } from "./src/roadmap.js";

const basics = { title: "Basics", questionCount: 2, canPractice: true };
const loops = { ...basics, title: "Loops" };
const empty = { title: "Coming soon", questionCount: 0 };

test("authored order determines prerequisites and empty topics never block a student", () => {
  const plan = buildRoadmap([empty, basics, loops], true);
  assert.equal(plan.total, 2);
  assert.equal(plan.next.title, "Basics");
  assert.equal(plan.steps[2].prerequisite, "Basics");
  assert.equal(plan.steps[2].status, "locked");
  assert.equal(buildRoadmap([loops, basics], true).steps[1].prerequisite, "Loops");
  assert.equal(buildRoadmap([basics, loops], false).steps[1].status, "available");
});

test("opening enables navigation while only completed modules earn milestones", () => {
  const visited = buildRoadmap([{ ...basics, opened: true }, loops], true);
  assert.equal(visited.completed, 0);
  assert.equal(visited.steps[1].status, "available");
  assert.equal(visited.next.title, "Basics");
  const done = { ...basics, completed: true, canPractice: false };
  assert.equal(buildRoadmap([done, loops], true).next.title, "Loops");
  assert.equal(buildRoadmap([done, empty], true).completed, 1);
  assert.equal(buildRoadmap([done, empty], true).next, undefined);
  assert.equal(buildRoadmap([{ ...basics, canPractice: false }, loops], true).next, undefined);
});

test("next lesson skips locked, solved and ungraded work and uses the correct question bank", () => {
  const question = { slug: "add", hiddenTestCaseCount: 2 };
  const items = [{ completed: true, question }, { question: { ...question, locked: true } },
    { question: { hiddenTestCaseCount: 0 } }];
  assert.equal(nextExercise(items), undefined);
  items.push({ question, questionType: "practice", questionId: "abc" });
  assert.equal(exercisePath(nextExercise(items)), "/practice-question/abc");
  assert.equal(exercisePath({ question }), "/problem/add");
});

test("final milestones follow server eligibility independently from ordinary navigation", () => {
  const final = { id: "final", title: "Final", moduleType: "final_assessment", questionCount: 4 };
  const locked = { ...final, assessment: { status: "locked" } };
  const opened = { ...basics, opened: true, completed: false, canPractice: false };
  const plan = buildRoadmap([opened, locked], true);
  assert.equal(plan.steps[1].status, "locked");
  assert.equal(plan.next, undefined);
  for (const status of ["unlocked", "failed", "in-progress"]) {
    assert.equal(buildRoadmap([{ ...final, assessment: {status} }], true).next.id, "final");
  }
  const done = buildRoadmap([{ ...final, assessment: {status:"passed"}, completed:true }], true);
  assert.equal(done.completed, 1);
  assert.equal(done.total, 1);
  assert.equal(done.next, undefined);
});

test("profile targets actionable modules and keeps locked paths on the overview", () => {
  const path = { slug: "c++", moduleCount: 2, completedModules: 0 };
  const first = { ...basics, id: "one" };
  const second = { ...loops, id: "two" };
  const start = profileNavigation({ ...path, steps: [empty, first, second] });
  assert.equal(start.label, "Start Learning");
  assert.equal(start.href, "/practice/c%2B%2B/modules/one");
  const resume = profileNavigation({ ...path, steps: [{ ...first, completed: true }, second] });
  assert.equal(resume.label, "Continue Learning");
  assert.equal(resume.href, "/practice/c%2B%2B/modules/two");
  const blocked = profileNavigation({ ...path, steps: [{ ...first, canPractice: false }, second] });
  assert.equal(blocked.href, "/practice/c%2B%2B");
  assert.equal(blocked.label, "View Roadmap");
});

test("a running final takes priority and an exhausted final links to its result", () => {
  const final = { id: "exam", moduleType: "final_assessment",
    assessment: { status: "in-progress", attemptId: "active" } };
  const path = { slug: "java", moduleCount: 2, steps: [basics, final] };
  assert.equal(profileNavigation(path).target.id, "exam");
  final.assessment.status = "exhausted";
  assert.equal(profileNavigation({ ...path, steps: [final] }).resultId, "active");
});
