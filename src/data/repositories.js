import { createId } from '../domain/ids.js';
import { DEFAULT_SETTINGS } from '../domain/constants.js';
import { validateExercise, validateRoutine, validateSettings } from '../domain/validation.js';
import { aggregateProgress } from '../domain/progress.js';
import { validateExercisePack } from '../domain/exercise-packs.js';

const now = () => new Date().toISOString();
const positions = (items) => items.map((item, position) => ({ ...item, position }));
function assertValidWorkoutEntry(entry) {
  for (const [index,set] of (entry.sets ?? []).entries()) {
    if (set.position !== index) throw new Error(`Set ${index + 1} has an invalid position.`);
    if (set.weightKg != null && (!Number.isFinite(Number(set.weightKg)) || Number(set.weightKg) < 0 || Number(set.weightKg) > 2000)) throw new Error(`Set ${index + 1} has an invalid weight.`);
    if (!set.completed) continue;
    if (entry.trackingMode === 'reps' && (!Number.isInteger(Number(set.reps)) || Number(set.reps) < 0 || Number(set.reps) > 999)) throw new Error(`Set ${index + 1} needs 0–999 reps.`);
    if (entry.trackingMode === 'duration' && (!Number.isInteger(Number(set.durationSeconds)) || Number(set.durationSeconds) < 0 || Number(set.durationSeconds) > 35999)) throw new Error(`Set ${index + 1} has an invalid duration.`);
  }
}

export function createRepositories(database) {
  const exercises = {
    list: () => database.exercises.orderBy('normalizedName').toArray(),
    get: (id) => database.exercises.get(id),
    async save(input) {
      const result = validateExercise(input);
      if (!result.valid) return result;
      const conflict = await database.exercises.where('normalizedName').equals(result.value.normalizedName).first();
      if (conflict && conflict.id !== input.id) return { valid:false, errors:{ name:'An exercise with this name already exists.' } };
      const timestamp = now();
      const record = { ...result.value, id: input.id ?? createId(), createdAt: input.createdAt ?? timestamp, updatedAt: timestamp, lastPerformanceAt: input.lastPerformanceAt ?? null };
      await database.exercises.put(record);
      return { valid:true, value:record };
    },
    async usage(id) {
      const [routineItems, workoutCount] = await Promise.all([database.routineItems.where('exerciseId').equals(id).toArray(), database.workoutExercises.where('exerciseId').equals(id).count()]);
      const routineIds = [...new Set(routineItems.map((item) => item.routineId))];
      const routines = (await database.routines.bulkGet(routineIds)).filter(Boolean);
      return { routines, workoutCount };
    },
    async remove(id) {
      const usage = await exercises.usage(id);
      if (usage.routines.length || usage.workoutCount) return { ok:false, usage };
      await database.exercises.delete(id); return { ok:true };
    }
  };

  const routines = {
    async list() {
      const [records, items] = await Promise.all([database.routines.orderBy('normalizedName').toArray(), database.routineItems.toArray()]);
      return records.map((routine) => ({ ...routine, exerciseCount:items.filter((item) => item.routineId === routine.id).length }));
    },
    async get(id) {
      const routine = await database.routines.get(id); if (!routine) return null;
      const items = await database.routineItems.where('routineId').equals(id).sortBy('position');
      const exerciseRecords = await database.exercises.bulkGet(items.map((item) => item.exerciseId));
      return { ...routine, items:items.map((item,index) => ({ ...item, exercise:exerciseRecords[index] })) };
    },
    async save(input, exerciseIds = []) {
      const result = validateRoutine(input); if (!result.valid) return result;
      const conflict = await database.routines.where('normalizedName').equals(result.value.normalizedName).first();
      if (conflict && conflict.id !== input.id) return { valid:false, errors:{ name:'A routine with this name already exists.' } };
      const uniqueIds = [...new Set(exerciseIds)], found = await database.exercises.bulkGet(uniqueIds);
      if (found.some((record) => !record)) return { valid:false, errors:{ items:'One or more exercises no longer exist.' } };
      const timestamp = now(), id = input.id ?? createId();
      const record = { id, name:result.value.name, normalizedName:result.value.normalizedName, createdAt:input.createdAt ?? timestamp, updatedAt:timestamp };
      await database.transaction('rw', database.routines, database.routineItems, async () => {
        await database.routines.put(record);
        await database.routineItems.where('routineId').equals(id).delete();
        if (exerciseIds.length) await database.routineItems.bulkAdd(exerciseIds.map((exerciseId, position) => ({ id:createId(), routineId:id, exerciseId, position, createdAt:timestamp })));
      });
      return { valid:true, value:record };
    },
    async remove(id) {
      await database.transaction('rw', database.routines, database.routineItems, async () => { await database.routineItems.where('routineId').equals(id).delete(); await database.routines.delete(id); });
    }
  };

  const workouts = {
    async active() {
      const workout = await database.workouts.where('status').equals('active').first();
      if (!workout) return null;
      const entries = await database.workoutExercises.where('workoutId').equals(workout.id).sortBy('position');
      return { ...workout, entries };
    },
    async start(routineId) {
      if (await workouts.active()) throw new Error('A workout is already active.');
      const routine = await routines.get(routineId);
      if (!routine || !routine.items.length) throw new Error('Add at least one exercise before starting this routine.');
      if (routine.items.some((item) => !item.exercise)) throw new Error('This routine contains a missing exercise.');
      const timestamp = now(), workoutId = createId();
      const workout = { id:workoutId, sourceRoutineId:routine.id, sourceRoutineName:routine.name, status:'active', comment:'', startedAt:timestamp, completedAt:null, elapsedMs:0, createdAt:timestamp, updatedAt:timestamp };
      const entries = routine.items.map((item, position) => ({ id:createId(), workoutId, exerciseId:item.exercise.id, exerciseName:item.exercise.name, trackingMode:item.exercise.trackingMode, position, origin:'routine', status:'pending', sets:item.exercise.defaultSets.map((set,index) => ({ ...set, id:createId(), position:index, completed:false })), createdAt:timestamp, updatedAt:timestamp }));
      await database.transaction('rw', database.workouts, database.workoutExercises, async () => { await database.workouts.add(workout); await database.workoutExercises.bulkAdd(entries); });
      return { ...workout, entries };
    },
    async saveEntry(entry) {
      const active = await database.workouts.get(entry.workoutId);
      if (!active || active.status !== 'active') throw new Error('This workout is no longer active.');
      const sets = positions((entry.sets ?? []).map((set) => ({ ...set, id:set.id ?? createId() })));
      assertValidWorkoutEntry({ ...entry, sets });
      const status = entry.status === 'skipped' ? 'skipped' : sets.some((set) => set.completed) ? 'performed' : 'pending';
      await database.workoutExercises.put({ ...entry, sets, status, updatedAt:now() });
    },
    async addExercise(workoutId, exercise, position) {
      const entries = await database.workoutExercises.where('workoutId').equals(workoutId).sortBy('position');
      const timestamp = now();
      const entry = { id:createId(), workoutId, exerciseId:exercise.id, exerciseName:exercise.name, trackingMode:exercise.trackingMode, position:Math.min(position, entries.length), origin:'added', status:'pending', sets:exercise.defaultSets.map((set,index) => ({ ...set,id:createId(),position:index,completed:false })), createdAt:timestamp,updatedAt:timestamp };
      entries.splice(entry.position,0,entry);
      await database.transaction('rw', database.workoutExercises, async () => { await database.workoutExercises.where('workoutId').equals(workoutId).delete(); await database.workoutExercises.bulkAdd(positions(entries)); });
      return entry;
    },
    async updateComment(id, comment) { if(String(comment??'').length>4000)throw new Error('Use 4,000 characters or fewer.');await database.workouts.update(id, { comment:String(comment ?? ''), updatedAt:now() }); },
    async complete(id, comment = '') {
      if (String(comment ?? '').length > 4000) throw new Error('Use 4,000 characters or fewer for the workout comment.');
      const workout = await database.workouts.get(id); if (!workout || workout.status !== 'active') throw new Error('No active workout to save.');
      const entries = await database.workoutExercises.where('workoutId').equals(id).sortBy('position');
      entries.forEach(assertValidWorkoutEntry);
      const performed = entries.filter((entry) => entry.status === 'performed' && entry.sets.some((set) => set.completed));
      const timestamp = now(), elapsedMs = Math.max(0, new Date(timestamp) - new Date(workout.startedAt));
      await database.transaction('rw', database.workouts, database.workoutExercises, database.exercises, async () => {
        for (const entry of entries.filter((item) => item.status === 'pending')) await database.workoutExercises.update(entry.id, { status:'skipped', updatedAt:timestamp });
        for (const entry of performed) {
          const exercise = await database.exercises.get(entry.exerciseId); if (!exercise) continue;
          const defaults = entry.sets.filter((set) => set.completed).map(({ weightKg,reps,durationSeconds },position) => ({ position, weightKg:weightKg ?? null, reps:entry.trackingMode === 'reps' ? Number(reps) : null, durationSeconds:entry.trackingMode === 'duration' ? Number(durationSeconds) : null }));
          await database.exercises.update(exercise.id, { defaultSets:defaults, lastPerformanceAt:timestamp, updatedAt:timestamp });
        }
        await database.workouts.update(id, { status:'completed', comment:String(comment ?? ''), completedAt:timestamp, elapsedMs, updatedAt:timestamp });
      });
    },
    async discard(id) { await database.transaction('rw', database.workouts, database.workoutExercises, async () => { await database.workoutExercises.where('workoutId').equals(id).delete(); await database.workouts.delete(id); }); },
    async list() { return (await database.workouts.where('status').equals('completed').toArray()).sort((a,b) => new Date(b.completedAt) - new Date(a.completedAt)); },
    async get(id) { const workout = await database.workouts.get(id); if (!workout) return null; return { ...workout, entries:await database.workoutExercises.where('workoutId').equals(id).sortBy('position') }; },
    async progress(exerciseId) { return aggregateProgress(await database.workouts.toArray(), await database.workoutExercises.where('exerciseId').equals(exerciseId).toArray(), exerciseId); }
  };

  const settings = {
    async get() { return { ...DEFAULT_SETTINGS, ...(await database.settings.get('app')) }; },
    async save(value) { if (!validateSettings(value)) throw new Error('Invalid settings.'); const record = { ...value,id:'app',updatedAt:now() }; await database.settings.put(record); return record; }
  };

  const exercisePacks = {
    validate: validateExercisePack,
    async merge(input, { updateExistingImages=true } = {}) {
      const pack = validateExercisePack(input);
      const existing = new Map((await database.exercises.toArray()).map((exercise) => [exercise.normalizedName,exercise]));
      const timestamp = now();
      const records = pack.exercises
        .filter((exercise) => !existing.has(exercise.normalizedName))
        .map((exercise) => ({ ...exercise,id:createId(),createdAt:timestamp,updatedAt:timestamp,lastPerformanceAt:null }));
      const updates = updateExistingImages
        ? pack.exercises.flatMap((exercise) => {
            const current=existing.get(exercise.normalizedName);
            return current && exercise.imageDataUrl && exercise.imageDataUrl !== current.imageDataUrl ? [{ ...current,imageDataUrl:exercise.imageDataUrl,updatedAt:timestamp }] : [];
          })
        : [];
      if (records.length) await database.exercises.bulkAdd(records);
      if (updates.length) await database.exercises.bulkPut(updates);
      return { packName:pack.name,added:records.length,updated:updates.length,skipped:pack.exercises.length-records.length-updates.length,total:pack.exercises.length };
    }
  };

  const backup = {
    async read() {
      const [exerciseRecords,routineRecords,routineItems,completedWorkouts] = await Promise.all([database.exercises.toArray(),database.routines.toArray(),database.routineItems.toArray(),database.workouts.where('status').equals('completed').toArray()]);
      const ids = new Set(completedWorkouts.map((item) => item.id));
      const workoutExercises = (await database.workoutExercises.toArray()).filter((item) => ids.has(item.workoutId));
      return { format:'fitbuddy-backup',schemaVersion:1,appVersion:import.meta.env.APP_VERSION,exportedAt:now(),data:{ exercises:exerciseRecords,routines:routineRecords,routineItems,workouts:completedWorkouts,workoutExercises } };
    },
    validate(input) {
      if (!input || input.format !== 'fitbuddy-backup' || input.schemaVersion !== 1 || !input.data) throw new Error('This is not a supported FitBuddy backup.');
      for (const key of ['exercises','routines','routineItems','workouts','workoutExercises']) if (!Array.isArray(input.data[key])) throw new Error(`Backup is missing ${key}.`);
      if (input.data.workouts.some((item) => item.status !== 'completed')) throw new Error('Backups cannot contain active workouts.');
      const ensureUnique = (records,label) => { const ids=new Set();for(const record of records){if(!record?.id||ids.has(record.id))throw new Error(`Backup contains a duplicate or missing ${label} ID.`);ids.add(record.id)}return ids; };
      ensureUnique(input.data.exercises,'exercise');ensureUnique(input.data.routines,'routine');ensureUnique(input.data.routineItems,'routine item');ensureUnique(input.data.workouts,'workout');ensureUnique(input.data.workoutExercises,'workout exercise');
      const exerciseNames=new Set();for(const exercise of input.data.exercises){const result=validateExercise(exercise);if(!result.valid||exercise.normalizedName!==result.value.normalizedName)throw new Error(`Backup contains an invalid exercise: ${exercise.name||'unnamed'}.`);if(exerciseNames.has(result.value.normalizedName))throw new Error('Backup contains duplicate exercise names.');exerciseNames.add(result.value.normalizedName);if(exercise.imageDataUrl&&(!/^data:image\/png;base64,/i.test(exercise.imageDataUrl)||exercise.imageDataUrl.length>2000000))throw new Error(`${exercise.name} has an invalid or oversized PNG image.`)}
      const routineNames=new Set();for(const routine of input.data.routines){const result=validateRoutine(routine);if(!result.valid||routine.normalizedName!==result.value.normalizedName)throw new Error(`Backup contains an invalid routine: ${routine.name||'unnamed'}.`);if(routineNames.has(result.value.normalizedName))throw new Error('Backup contains duplicate routine names.');routineNames.add(result.value.normalizedName)}
      const exerciseIds = new Set(input.data.exercises.map((item) => item.id)), routineIds = new Set(input.data.routines.map((item) => item.id)), workoutIds = new Set(input.data.workouts.map((item) => item.id));
      if (input.data.routineItems.some((item) => !exerciseIds.has(item.exerciseId) || !routineIds.has(item.routineId))) throw new Error('Backup contains a broken routine reference.');
      if (input.data.workoutExercises.some((item) => !exerciseIds.has(item.exerciseId) || !workoutIds.has(item.workoutId))) throw new Error('Backup contains a broken workout reference.');
      for(const workout of input.data.workouts){if(!Number.isFinite(new Date(workout.startedAt).getTime())||!Number.isFinite(new Date(workout.completedAt).getTime())||Number(workout.elapsedMs)<0||String(workout.comment??'').length>4000)throw new Error('Backup contains an invalid completed workout.')}
      for(const entry of input.data.workoutExercises)assertValidWorkoutEntry(entry);
      const assertPositions=(records,parentKey,label)=>{const groups=new Map();for(const record of records){const group=groups.get(record[parentKey])??[];group.push(record.position);groups.set(record[parentKey],group)}for(const values of groups.values()){values.sort((a,b)=>a-b);if(values.some((value,index)=>value!==index))throw new Error(`Backup contains invalid ${label} ordering.`)}};
      assertPositions(input.data.routineItems,'routineId','routine item');assertPositions(input.data.workoutExercises,'workoutId','workout exercise');
      return input;
    },
    async restore(input) {
      const data = backup.validate(input).data;
      if (await workouts.active()) throw new Error('Finish or discard the active workout before restoring a backup.');
      await database.transaction('rw', database.exercises,database.routines,database.routineItems,database.workouts,database.workoutExercises, async () => {
        await Promise.all([database.workoutExercises.clear(),database.workouts.clear(),database.routineItems.clear(),database.routines.clear(),database.exercises.clear()]);
        if (data.exercises.length) await database.exercises.bulkAdd(data.exercises);
        if (data.routines.length) await database.routines.bulkAdd(data.routines);
        if (data.routineItems.length) await database.routineItems.bulkAdd(data.routineItems);
        if (data.workouts.length) await database.workouts.bulkAdd(data.workouts);
        if (data.workoutExercises.length) await database.workoutExercises.bulkAdd(data.workoutExercises);
      });
    }
  };
  return { exercises,routines,workouts,settings,exercisePacks,backup };
}
