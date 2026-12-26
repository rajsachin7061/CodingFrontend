import test from "node:test";
import assert from "node:assert/strict";
import { premiumPath } from "./src/features/premium/roadmapProgress.js";

test("roadmaps combine verified checks and solves while keeping both exercise banks distinct", () => {
  const lessons = ["scan", "lookup"].map(id => ({ id, module: "DSA", question: "Check", passed: false }));
  const first = { id: "1", source: "practice", module: "DSA", title: "First", lessonId: "scan", difficulty: "Hard", solved: true };
  const second = { ...first, source: "global", difficulty: "Easy", solved: false };
  const items = [first, second, { ...first, module: "PRACTICE" }];
  const path = () => premiumPath({ lessons, items }, "DSA");
  assert.equal(path().percent, 25);
  assert.equal(path().next.id, "scan");
  assert.equal(path().next.exercises[0].source, "global");
  lessons[0].passed = true;
  assert.equal(path().next.nextExercise, second);
  second.solved = true;
  assert.equal(path().next.id, "lookup");
  lessons[1].passed = true;
  assert.equal(path().percent, 100);
  assert.equal(path().next, undefined);
  items.push({ ...second, id: "2", solved: false, lessonId: null });
  assert.equal(path().next.id, "mixed");
  assert.equal(path().percent, 80);
});
