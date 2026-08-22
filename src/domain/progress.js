export function aggregateProgress(workouts, entries, exerciseId) {
  const completed = new Map(workouts.filter((workout) => workout.status === 'completed').map((workout) => [workout.id, workout]));
  const grouped = new Map();
  for (const entry of entries) {
    const workout = completed.get(entry.workoutId);
    if (!workout || entry.exerciseId !== exerciseId || entry.status !== 'performed') continue;
    const sets = (entry.sets ?? []).filter((set) => set.completed);
    if (!sets.length) continue;
    const point = grouped.get(workout.id) ?? { workoutId: workout.id, date: workout.completedAt, weightKg: null, sets: 0, reps: 0, durationSeconds: 0 };
    for (const set of sets) {
      point.sets += 1;
      point.reps += Number(set.reps) || 0;
      point.durationSeconds += Number(set.durationSeconds) || 0;
      if (set.weightKg != null) point.weightKg = Math.max(point.weightKg ?? 0, Number(set.weightKg));
    }
    grouped.set(workout.id, point);
  }
  return [...grouped.values()].sort((a,b) => new Date(a.date) - new Date(b.date));
}
