export function premiumPath(data, module) {
  const lessons = data.lessons.filter(item => item.module === module);
  const rank = { Easy: 1, Medium: 2, Hard: 3 };
  const items = data.items.filter(item => item.module === module)
    .sort((a, b) => (rank[a.difficulty] || 4) - (rank[b.difficulty] || 4) || a.title.localeCompare(b.title));
  const steps = lessons.map(lesson => ({
    ...lesson, exercises: items.filter(item => item.lessonId === lesson.id),
  }));
  const mixed = items.filter(item => !item.lessonId);
  if (mixed.length) steps.push({
    id: "mixed", title: "Mixed practice", goal: "Combine the ideas from earlier lessons.", exercises: mixed,
  });
  for (const step of steps) {
    step.nextExercise = step.exercises.find(item => !item.solved);
    step.completed = (!step.question || step.passed) && !step.nextExercise;
  }
  const checks = lessons.filter(item => item.passed).length;
  const solved = items.filter(item => item.solved).length;
  const total = lessons.length + items.length;
  const percent = total ? Math.floor(100 * (checks + solved) / total) : 0;
  return { steps, checks, solved, lessons: lessons.length, exercises: items.length, percent,
    next: steps.find(step => !step.completed) };
}
