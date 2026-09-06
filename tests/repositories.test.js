import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { FitBuddyDatabase } from '../src/data/database.js';
import { migrateRenamedExercises } from '../src/data/migrations.js';
import { createRepositories } from '../src/data/repositories.js';

async function openDatabase(t, suffix='') {
  const database = new FitBuddyDatabase(`fitbuddy-node-test-${crypto.randomUUID()}${suffix}`);
  await database.open();
  t.after(async () => { database.close(); await database.delete(); });
  return { database,repositories:createRepositories(database) };
}

async function createRoutine(repositories) {
  const exercise=await repositories.exercises.save({name:'Squat',description:'',trackingMode:'reps',defaultSets:[{position:0,weightKg:50,reps:8,durationSeconds:null}],imageDataUrl:null});
  assert.equal(exercise.valid,true);
  const routine=await repositories.routines.save({name:'Leg day'},[exercise.value.id]);
  assert.equal(routine.valid,true);
  return { exercise:exercise.value,routine:routine.value };
}

test('active workout mutations enforce status and clear skipped completion flags',async(t)=>{
  const { database,repositories }=await openDatabase(t);
  const { exercise,routine }=await createRoutine(repositories);
  const workout=await repositories.workouts.start(routine.id);
  const entry={...workout.entries[0],sets:workout.entries[0].sets.map((set)=>({...set,completed:true}))};
  assert.equal((await repositories.workouts.saveEntry(entry)).status,'performed');

  const skipped=await repositories.workouts.saveEntry({...entry,status:'skipped'});
  assert.equal(skipped.status,'skipped');
  assert.equal(skipped.sets.every((set)=>!set.completed),true);
  await repositories.workouts.updateComment(workout.id,'Checkpointed');
  assert.equal((await repositories.workouts.active()).comment,'Checkpointed');

  await repositories.workouts.complete(workout.id,'Complete');
  assert.equal((await database.workouts.get(workout.id)).status,'completed');
  await assert.rejects(repositories.workouts.addExercise(workout.id,exercise,1),/no longer active/i);
  await assert.rejects(repositories.workouts.updateComment(workout.id,'Late'),/no longer active/i);
  await assert.rejects(repositories.workouts.discard(workout.id),/no longer active/i);
});

test('concurrent tabs cannot create two active workouts',async(t)=>{
  const name=`fitbuddy-node-concurrency-${crypto.randomUUID()}`;
  const databaseA=new FitBuddyDatabase(name),databaseB=new FitBuddyDatabase(name);
  await Promise.all([databaseA.open(),databaseB.open()]);
  t.after(async()=>{databaseA.close();databaseB.close();await databaseA.delete()});
  const repositoriesA=createRepositories(databaseA),repositoriesB=createRepositories(databaseB);
  const { routine }=await createRoutine(repositoriesA);
  const results=await Promise.allSettled([repositoriesA.workouts.start(routine.id),repositoriesB.workouts.start(routine.id)]);
  assert.equal(results.filter((result)=>result.status==='fulfilled').length,1);
  assert.equal(results.filter((result)=>result.status==='rejected').length,1);
  assert.equal(await databaseA.workouts.where('status').equals('active').count(),1);
});

test('backup round-trips completed data and restore refuses an active target',async(t)=>{
  const source=await openDatabase(t,'-source');
  const { routine }=await createRoutine(source.repositories);
  const workout=await source.repositories.workouts.start(routine.id);
  const entry={...workout.entries[0],sets:workout.entries[0].sets.map((set)=>({...set,completed:true}))};
  await source.repositories.workouts.saveEntry(entry);
  await source.repositories.workouts.complete(workout.id,'Good session');
  const backup=await source.repositories.backup.read();
  assert.equal(source.repositories.backup.validate(backup),backup);

  const target=await openDatabase(t,'-target');
  await target.repositories.backup.restore(backup);
  assert.equal((await target.repositories.workouts.list()).length,1);
  assert.equal((await target.repositories.exercises.list()).length,1);

  const blocked=await openDatabase(t,'-blocked');
  const blockedRoutine=await createRoutine(blocked.repositories);
  await blocked.repositories.workouts.start(blockedRoutine.routine.id);
  await assert.rejects(blocked.repositories.backup.restore(backup),/finish or discard/i);
  assert.ok(await blocked.repositories.workouts.active());
});

test('exercise rename migration preserves conflicting user records',async(t)=>{
  const { database,repositories }=await openDatabase(t);
  const legacy=await repositories.exercises.save({name:'Rear Delt / Pec Fly',description:'Legacy',trackingMode:'reps',defaultSets:[{position:0,weightKg:null,reps:10,durationSeconds:null}],imageDataUrl:null});
  const replacement=await repositories.exercises.save({name:'Pec Fly',description:'User record',trackingMode:'reps',defaultSets:[{position:0,weightKg:null,reps:12,durationSeconds:null}],imageDataUrl:null});
  await migrateRenamedExercises(database);
  assert.equal((await database.exercises.get(legacy.value.id)).name,'Rear Delt / Pec Fly');
  assert.equal((await database.exercises.get(replacement.value.id)).name,'Pec Fly');
});

test('exercise pack merge rolls back additions when an update fails',async(t)=>{
  const { database,repositories }=await openDatabase(t);
  await repositories.exercises.save({name:'Plank',description:'Custom',trackingMode:'duration',defaultSets:[{position:0,weightKg:null,reps:null,durationSeconds:60}],imageDataUrl:null});
  const exercise=(name,imageDataUrl=null)=>({name,description:'Controlled movement',trackingMode:'reps',defaultSets:[{position:0,weightKg:null,reps:10,durationSeconds:null}],imageDataUrl});
  const pack={format:'fitbuddy-exercise-pack',schemaVersion:1,name:'Atomic pack',exercises:[exercise('Goblet Squat'),exercise('Plank','data:image/png;base64,iVBORw0KGgo=')]};
  const bulkPut=database.exercises.bulkPut;
  database.exercises.bulkPut=async()=>{throw new Error('induced update failure')};
  try { await assert.rejects(repositories.exercisePacks.merge(pack),/induced update failure/); }
  finally { database.exercises.bulkPut=bulkPut; }
  assert.equal(await database.exercises.where('normalizedName').equals('goblet squat').count(),0);
  assert.equal((await database.exercises.where('normalizedName').equals('plank').first()).imageDataUrl,null);
});
