import Dexie from 'dexie';

export class FitBuddyDatabase extends Dexie {
  constructor(name = 'fitbuddy') {
    super(name);
    this.version(1).stores({
      exercises: '&id,&normalizedName,lastPerformanceAt,updatedAt',
      routines: '&id,&normalizedName,updatedAt',
      routineItems: '&id,routineId,exerciseId,&[routineId+position]',
      workouts: '&id,status,startedAt,completedAt,sourceRoutineId',
      workoutExercises: '&id,workoutId,exerciseId,&[workoutId+position]',
      settings: '&id'
    });
    this.version(2).stores({
      exercises: '&id,&normalizedName,lastPerformanceAt,updatedAt',
      routines: '&id,&normalizedName,updatedAt',
      routineItems: '&id,routineId,exerciseId,&[routineId+position]',
      workouts: '&id,status,startedAt,completedAt,sourceRoutineId',
      workoutExercises: '&id,workoutId,exerciseId,&[workoutId+position]',
      settings: '&id',
      seeds: '&key'
    });
  }
}
export const db = new FitBuddyDatabase();
