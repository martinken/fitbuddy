import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepositories } from '../src/data/repositories.js';

const repositories = createRepositories({});
const timestamp = '2026-09-06T12:00:00.000Z';

function validBackup() {
  return {
    format:'fitbuddy-backup',schemaVersion:1,appVersion:'1.4.1',exportedAt:timestamp,
    data:{
      exercises:[{ id:'exercise-1',name:'Squat',normalizedName:'squat',description:'',trackingMode:'reps',defaultSets:[{position:0,weightKg:50,reps:8,durationSeconds:null}],imageDataUrl:null,lastPerformanceAt:timestamp,createdAt:timestamp,updatedAt:timestamp }],
      routines:[{ id:'routine-1',name:'Leg day',normalizedName:'leg day',createdAt:timestamp,updatedAt:timestamp }],
      routineItems:[{ id:'item-1',routineId:'routine-1',exerciseId:'exercise-1',position:0,createdAt:timestamp }],
      workouts:[{ id:'workout-1',sourceRoutineId:'routine-1',sourceRoutineName:'Leg day',status:'completed',comment:'Done',startedAt:timestamp,completedAt:'2026-09-06T13:00:00.000Z',elapsedMs:3600000,createdAt:timestamp,updatedAt:'2026-09-06T13:00:00.000Z' }],
      workoutExercises:[{ id:'entry-1',workoutId:'workout-1',exerciseId:'exercise-1',exerciseName:'Squat',trackingMode:'reps',position:0,origin:'routine',status:'performed',sets:[{id:'set-1',position:0,completed:true,weightKg:50,reps:8,durationSeconds:null}],createdAt:timestamp,updatedAt:timestamp }]
    }
  };
}

test('accepts a complete, internally consistent backup',()=>assert.equal(repositories.backup.validate(validBackup()).format,'fitbuddy-backup'));

test('rejects unsafe IDs and malformed workout entry enums',()=>{
  const backup=validBackup();
  backup.data.exercises[0].id='unsafe/id';
  backup.data.routineItems[0].exerciseId='unsafe/id';
  backup.data.workoutExercises[0].exerciseId='unsafe/id';
  backup.data.workoutExercises[0].trackingMode='distance';
  assert.throws(()=>repositories.backup.validate(backup),/invalid exercise ID[\s\S]*invalid workout exercise/i);
});

test('rejects skipped entries that retain completed sets',()=>{
  const backup=validBackup();
  backup.data.workoutExercises[0].status='skipped';
  assert.throws(()=>repositories.backup.validate(backup),/invalid workout exercise/i);
});

test('rejects inactive measurement values and corrupt PNG payloads',()=>{
  const backup=validBackup();
  backup.data.exercises[0].defaultSets[0].durationSeconds=60;
  backup.data.exercises[0].imageDataUrl='data:image/png;base64,not-a-png';
  assert.throws(()=>repositories.backup.validate(backup),/invalid exercise/i);
});
